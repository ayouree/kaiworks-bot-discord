import db from "../database/database.js";

const ensureUser = db.prepare(`
  INSERT OR IGNORE INTO economy_users (user_id)
  VALUES (?)
`);

const getUser = db.prepare(`
  SELECT user_id, balance, last_daily_period
  FROM economy_users
  WHERE user_id = ?
`);

const addTransaction = db.prepare(`
  INSERT INTO economy_transactions (
    user_id,
    type,
    amount,
    description
  )
  VALUES (?, ?, ?, ?)
`);

export function getBalance(userId) {
  return db.transaction(() => {
    ensureUser.run(userId);

    const user = getUser.get(userId);

    return user.balance;
  })();
}

export function getEconomyUser(userId) {
  return db.transaction(() => {
    ensureUser.run(userId);

    return getUser.get(userId);
  })();
}

export function addCoins(userId, amount, type, description = "") {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Jumlah coin harus berupa integer positif.");
  }

  return db.transaction(() => {
    ensureUser.run(userId);

    db.prepare(
      `
      UPDATE economy_users
      SET balance = balance + ?,
          updated_at = unixepoch()
      WHERE user_id = ?
    `
    ).run(amount, userId);

    addTransaction.run(userId, type, amount, description);

    return getUser.get(userId).balance;
  })();
}

export function removeCoins(userId, amount, type, description = "") {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Jumlah coin harus berupa integer positif.");
  }

  return db.transaction(() => {
    ensureUser.run(userId);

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
      .run(amount, userId, amount);

    if (result.changes === 0) {
      throw new Error("Saldo tidak mencukupi.");
    }

    addTransaction.run(userId, type, -amount, description);

    return getUser.get(userId).balance;
  })();
}

export function getTopBalances(limit = 10) {
  const safeLimit =
    Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 25) : 10;

  return db
    .prepare(
      `
      SELECT user_id, balance
      FROM economy_users
      WHERE balance > 0
      ORDER BY balance DESC, created_at ASC
      LIMIT ?
    `
    )
    .all(safeLimit);
}

export function transferCoins(fromUserId, toUserId, amount) {
  if (!fromUserId || !toUserId) {
    throw new Error("INVALID_USER");
  }

  if (fromUserId === toUserId) {
    throw new Error("SELF_TRANSFER");
  }

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("INVALID_AMOUNT");
  }

  return db.transaction(() => {
    ensureUser.run(fromUserId);
    ensureUser.run(toUserId);

    const deduct = db
      .prepare(
        `
      UPDATE economy_users
      SET balance = balance - ?,
          updated_at = unixepoch()
      WHERE user_id = ?
        AND balance >= ?
    `
      )
      .run(amount, fromUserId, amount);

    if (deduct.changes === 0) {
      throw new Error("INSUFFICIENT_BALANCE");
    }

    db.prepare(
      `
      UPDATE economy_users
      SET balance = balance + ?,
          updated_at = unixepoch()
      WHERE user_id = ?
    `
    ).run(amount, toUserId);

    addTransaction.run(
      fromUserId,
      "transfer_out",
      -amount,
      `Transfer to ${toUserId}`
    );

    addTransaction.run(
      toUserId,
      "transfer_in",
      amount,
      `Transfer from ${fromUserId}`
    );

    return {
      fromBalance: getUser.get(fromUserId).balance,
      toBalance: getUser.get(toUserId).balance,
      amount,
    };
  })();
}
