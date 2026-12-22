import db from "../database/database.js";

const ensureUser = db.prepare(`
  INSERT OR IGNORE INTO economy_users (user_id)
  VALUES (?)
`);

const getBalance = db.prepare(`
  SELECT balance FROM economy_users
  WHERE user_id = ?
`);

const addTransaction = db.prepare(`
  INSERT INTO economy_transactions (
    user_id, type, amount, description
  )
  VALUES (?, ?, ?, ?)
`);

function refund(userId, amount, description) {
  db.prepare(
    `
    UPDATE economy_users
    SET balance = balance + ?,
        updated_at = unixepoch()
    WHERE user_id = ?
  `
  ).run(amount, userId);

  addTransaction.run(userId, "game_refund", amount, description);
}


function activeGameExists(userId, excludeGameId = null) {
  return Boolean(
    db
      .prepare(
        `
    SELECT id FROM multiplayer_games
    WHERE status IN ('pending', 'active')
    AND (challenger_id = ? OR opponent_id = ?)
    AND (? IS NULL OR id != ?)
    LIMIT 1
  `
      )
      .get(userId, userId, excludeGameId, excludeGameId)
  );
}


export function createChallenge(challengerId, opponentId, gameType, stake) {
  if (challengerId === opponentId) {
    throw new Error("SELF_CHALLENGE");
  }

  if (!["bgk", "dice", "coinflip"].includes(gameType)) {
    throw new Error("INVALID_GAME_TYPE");
  }

  if (!Number.isSafeInteger(stake) || stake <= 0) {
    throw new Error("INVALID_STAKE");
  }

  return db.transaction(() => {
    ensureUser.run(challengerId);
    ensureUser.run(opponentId);

    if (activeGameExists(challengerId)) {
      throw new Error("CHALLENGER_BUSY");
    }

    if (activeGameExists(opponentId)) {
      throw new Error("OPPONENT_BUSY");
    }

    const balance = getBalance.get(challengerId).balance;

    if (balance < stake) {
      throw new Error("INSUFFICIENT_BALANCE");
    }

    db.prepare(
      `
      UPDATE economy_users
      SET balance = balance - ?,
          updated_at = unixepoch()
      WHERE user_id = ?
        AND balance >= ?
    `
    ).run(stake, challengerId, stake);

    const expiresAt = Math.floor(Date.now() / 1000) + 60;

    const result = db
      .prepare(
        `
      INSERT INTO multiplayer_games (
        game_type,
        challenger_id,
        opponent_id,
        stake,
        expires_at
      )
      VALUES (?, ?, ?, ?, ?)
    `
      )
      .run(gameType, challengerId, opponentId, stake, expiresAt);

    addTransaction.run(
      challengerId,
      "game_bet",
      -stake,
      `${gameType} challenge #${result.lastInsertRowid}`
    );

    return {
      gameId: Number(result.lastInsertRowid),
      stake,
      expiresAt,
      balance: getBalance.get(challengerId).balance,
    };
  })();
}

export function getMultiplayerGame(gameId) {
  return db
    .prepare(
      `
    SELECT *
    FROM multiplayer_games
    WHERE id = ?
  `
    )
    .get(gameId);
}

export function acceptChallenge(gameId, userId) {
  return db.transaction(() => {
    const game = getMultiplayerGame(gameId);

    if (!game) throw new Error("GAME_NOT_FOUND");

    if (game.opponent_id !== userId) {
      throw new Error("NOT_OPPONENT");
    }

    if (game.status !== "pending") {
      throw new Error("GAME_NOT_PENDING");
    }

    if (game.expires_at <= Math.floor(Date.now() / 1000)) {
      refund(game.challenger_id, game.stake, `Challenge expired #${gameId}`);

      db.prepare(
        `
        UPDATE multiplayer_games
        SET status = 'settled',
            outcome = 'expired',
            settled_at = unixepoch()
        WHERE id = ? AND status = 'pending'
      `
      ).run(gameId);

      return {expired: true};
    }

    if (activeGameExists(userId, gameId)) {
      throw new Error("OPPONENT_BUSY");
    }

    const result = db
      .prepare(
        `
      UPDATE economy_users
      SET balance = balance - ?,
          updated_at = unixepoch()
      WHERE user_id = ?
        AND balance >= ?
    `
      )
      .run(game.stake, userId, game.stake);

    if (result.changes !== 1) {
      throw new Error("INSUFFICIENT_BALANCE");
    }

    addTransaction.run(
      userId,
      "game_bet",
      -game.stake,
      `${game.game_type} challenge #${gameId}`
    );

    db.prepare(
      `
      UPDATE multiplayer_games
      SET status = 'active',
          expires_at = ?
      WHERE id = ? AND status = 'pending'
    `
    ).run(Math.floor(Date.now() / 1000) + 60, gameId);

    return {
      accepted: true,
      game: getMultiplayerGame(gameId),
    };
  })();
}

export function declineChallenge(gameId, userId) {
  return db.transaction(() => {
    const game = getMultiplayerGame(gameId);

    if (!game) throw new Error("GAME_NOT_FOUND");

    if (game.opponent_id !== userId) {
      throw new Error("NOT_OPPONENT");
    }

    if (game.status !== "pending") {
      throw new Error("GAME_NOT_PENDING");
    }

    refund(game.challenger_id, game.stake, `Challenge declined #${gameId}`);

    db.prepare(
      `
      UPDATE multiplayer_games
      SET status = 'settled',
          outcome = 'declined',
          settled_at = unixepoch()
      WHERE id = ? AND status = 'pending'
    `
    ).run(gameId);

    return {declined: true};
  })();
}

export function submitChoice(gameId, userId, choice) {
  return db.transaction(() => {
    const game = getMultiplayerGame(gameId);

    if (!game || game.status !== "active") {
      throw new Error("GAME_NOT_ACTIVE");
    }

    const isChallenger = game.challenger_id === userId;
    const isOpponent = game.opponent_id === userId;

    if (!isChallenger && !isOpponent) {
      throw new Error("NOT_PLAYER");
    }

    const allowed =
      game.game_type === "bgk"
        ? ["rock", "paper", "scissors"]
        : game.game_type === "coinflip"
        ? ["angka", "gambar"]
        : ["roll"];

    if (!allowed.includes(choice)) {
      throw new Error("INVALID_CHOICE");
    }

    const column = isChallenger ? "challenger_choice" : "opponent_choice";

    if (game[column] !== null) {
      throw new Error("ALREADY_CHOSEN");
    }

    db.prepare(
      `
      UPDATE multiplayer_games
      SET ${column} = ?
      WHERE id = ? AND status = 'active'
    `
    ).run(choice, gameId);

    return getMultiplayerGame(gameId);
  })();
}

export function settleMultiplayerGame(gameId, outcome) {
  if (!["challenger", "opponent", "draw"].includes(outcome)) {
    throw new Error("INVALID_OUTCOME");
  }

  return db.transaction(() => {
    const game = getMultiplayerGame(gameId);

    if (!game || game.status !== "active") {
      throw new Error("GAME_NOT_ACTIVE");
    }

    let challengerPayout = 0;
    let opponentPayout = 0;

    if (outcome === "challenger") {
      challengerPayout = game.stake * 2;
    } else if (outcome === "opponent") {
      opponentPayout = game.stake * 2;
    } else {
      challengerPayout = game.stake;
      opponentPayout = game.stake;
    }

    if (
      !Number.isSafeInteger(challengerPayout) ||
      !Number.isSafeInteger(opponentPayout)
    ) {
      throw new Error("INVALID_PAYOUT");
    }

    if (challengerPayout > 0) {
      refund(
        game.challenger_id,
        challengerPayout,
        `Multiplayer ${outcome} #${gameId}`
      );
    }

    if (opponentPayout > 0) {
      refund(
        game.opponent_id,
        opponentPayout,
        `Multiplayer ${outcome} #${gameId}`
      );
    }

    db.prepare(
      `
      UPDATE multiplayer_games
      SET status = 'settled',
          outcome = ?,
          settled_at = unixepoch()
      WHERE id = ? AND status = 'active'
    `
    ).run(outcome, gameId);

    return {
      game,
      outcome,
      challengerPayout,
      opponentPayout,
    };
  })();
}

export function cancelMultiplayerGame(gameId, reason = "timeout") {
  return db.transaction(() => {
    const game = getMultiplayerGame(gameId);

    if (!game || !["pending", "active"].includes(game.status)) {
      return false;
    }

    refund(game.challenger_id, game.stake, `Multiplayer ${reason} #${gameId}`);

    if (game.status === "active") {
      refund(game.opponent_id, game.stake, `Multiplayer ${reason} #${gameId}`);
    }

    db.prepare(
      `
      UPDATE multiplayer_games
      SET status = 'settled',
          outcome = ?,
          settled_at = unixepoch()
      WHERE id = ? AND status IN ('pending', 'active')
    `
    ).run(reason, gameId);

    return true;
  })();
}
