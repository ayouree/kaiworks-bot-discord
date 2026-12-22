import db from "../database/database.js";

const ensureUser = db.prepare(`
  INSERT OR IGNORE INTO economy_users (user_id)
  VALUES (?)
`);

const getUser = db.prepare(`
  SELECT user_id, balance
  FROM economy_users
  WHERE user_id = ?
`);

const insertTransaction = db.prepare(`
  INSERT INTO economy_transactions (
    user_id,
    type,
    amount,
    description
  )
  VALUES (?, ?, ?, ?)
`);

export function createGame(userId, gameType, stake) {
  if (!Number.isSafeInteger(stake) || stake <= 0) {
    throw new Error("INVALID_STAKE");
  }

  return db.transaction(() => {
    ensureUser.run(userId);

    const user = getUser.get(userId);

    if (user.balance < stake) {
      throw new Error("INSUFFICIENT_BALANCE");
    }

    const deduction = db
      .prepare(
        `
      UPDATE economy_users
      SET balance = balance - ?,
          updated_at = unixepoch()
      WHERE user_id = ?
        AND balance >= ?
    `
      )
      .run(stake, userId, stake);

    if (deduction.changes !== 1) {
      throw new Error("INSUFFICIENT_BALANCE");
    }

    const game = db
      .prepare(
        `
      INSERT INTO economy_games (
        user_id,
        game_type,
        stake
      )
      VALUES (?, ?, ?)
    `
      )
      .run(userId, gameType, stake);

    insertTransaction.run(
      userId,
      "game_bet",
      -stake,
      `${gameType} bet #${game.lastInsertRowid}`
    );

    return {
      gameId: Number(game.lastInsertRowid),
      stake,
      balance: getUser.get(userId).balance,
    };
  })();
}

export function settleGame(gameId, outcome, customPayout = null) {
  if (!["win", "loss", "draw"].includes(outcome)) {
    throw new Error("INVALID_GAME_OUTCOME");
  }

  return db.transaction(() => {
    const game = db
      .prepare(
        `
      SELECT *
      FROM economy_games
      WHERE id = ?
    `
      )
      .get(gameId);

    if (!game) {
      throw new Error("GAME_NOT_FOUND");
    }

    if (game.status !== "pending") {
      throw new Error("GAME_ALREADY_SETTLED");
    }

    let payout = 0;

    if (customPayout !== null) {
      if (!Number.isSafeInteger(customPayout) || customPayout < 0) {
        throw new Error("INVALID_PAYOUT");
      }

      payout = customPayout;
    } else if (outcome === "win") {
      payout = game.stake * 2;
    } else if (outcome === "draw") {
      payout = game.stake;
    }

    if (!Number.isSafeInteger(payout)) {
      throw new Error("INVALID_PAYOUT");
    }

    if (payout > 0) {
      db.prepare(
        `
        UPDATE economy_users
        SET balance = balance + ?,
            updated_at = unixepoch()
        WHERE user_id = ?
      `
      ).run(payout, game.user_id);

      insertTransaction.run(
        game.user_id,
        outcome === "win" ? "game_win" : "game_refund",
        payout,
        `${game.game_type} ${outcome} #${game.id}`
      );
    }

    db.prepare(
      `
      UPDATE economy_games
      SET status = 'settled',
          outcome = ?,
          payout = ?,
          settled_at = unixepoch()
      WHERE id = ?
        AND status = 'pending'
    `
    ).run(outcome, payout, gameId);

    return {
      gameId,
      outcome,
      stake: game.stake,
      payout,
      balance: getUser.get(game.user_id).balance,
    };
  })();
}
