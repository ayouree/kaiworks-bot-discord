import db from "../database/database.js";
import {ECONOMY_CONFIG} from "../config/economy.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const RESET_OFFSET_MS =
  ECONOMY_CONFIG.DAILY_RESET_HOUR * 60 * 60 * 1000 +
  ECONOMY_CONFIG.DAILY_RESET_MINUTE * 60 * 1000 -
  WIB_OFFSET_MS;

// Menghasilkan ID periode daily berdasarkan jam 12:00 WIB.
export function getDailyPeriod(timestamp = Date.now()) {
  return Math.floor((timestamp - RESET_OFFSET_MS) / DAY_MS);
}

// Menghasilkan waktu reset berikutnya.
export function getNextDailyReset(timestamp = Date.now()) {
  const period = getDailyPeriod(timestamp);

  return new Date((period + 1) * DAY_MS + RESET_OFFSET_MS);
}

// Mengklaim daily reward.
export function claimDaily(userId) {
  const now = Date.now();
  const currentPeriod = getDailyPeriod(now);

  const reward = ECONOMY_CONFIG.DAILY_REWARD;

  const claimTransaction = db.transaction(() => {
    db.prepare(
      `
      INSERT OR IGNORE INTO economy_users (user_id)
      VALUES (?)
    `
    ).run(userId);

    const user = db
      .prepare(
        `
      SELECT balance, last_daily_period
      FROM economy_users
      WHERE user_id = ?
    `
      )
      .get(userId);

    if (
      user.last_daily_period !== null &&
      user.last_daily_period >= currentPeriod
    ) {
      return {
        success: false,
        balance: user.balance,
        nextReset: getNextDailyReset(now),
      };
    }

    db.prepare(
      `
      UPDATE economy_users
      SET balance = balance + ?,
          last_daily_period = ?,
          updated_at = unixepoch()
      WHERE user_id = ?
    `
    ).run(reward, currentPeriod, userId);

    db.prepare(
      `
      INSERT INTO economy_transactions (
        user_id,
        type,
        amount,
        description
      )
      VALUES (?, ?, ?, ?)
    `
    ).run(userId, "daily", reward, "Daily reward");

    const updatedUser = db
      .prepare(
        `
      SELECT balance
      FROM economy_users
      WHERE user_id = ?
    `
      )
      .get(userId);

    return {
      success: true,
      reward,
      balance: updatedUser.balance,
      nextReset: getNextDailyReset(now),
    };
  });

  return claimTransaction();
}
