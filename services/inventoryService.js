import db from "../database/database.js";
import {FISHING_CONFIG} from "../config/fishing.js";

const getInventoryQuery = db.prepare(`
  SELECT item_id, quantity
  FROM economy_inventory
  WHERE user_id = ?
    AND quantity > 0
`);

const getBalanceQuery = db.prepare(`
  SELECT balance
  FROM economy_users
  WHERE user_id = ?
`);

const ensureUser = db.prepare(`
  INSERT OR IGNORE INTO economy_users (user_id)
  VALUES (?)
`);

const addBalance = db.prepare(`
  UPDATE economy_users
  SET balance = balance + ?,
      updated_at = unixepoch()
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

const removeItem = db.prepare(`
  DELETE FROM economy_inventory
  WHERE user_id = ? AND item_id = ?
`);

const itemMap = new Map(FISHING_CONFIG.ITEMS.map((item) => [item.id, item]));

export function getInventory(userId) {
  if (!userId) {
    throw new Error("INVALID_USER");
  }

  const rows = getInventoryQuery.all(userId);

  const items = rows
    .map((row) => {
      const item = itemMap.get(row.item_id);

      if (!item) return null;

      return {
        ...item,
        quantity: row.quantity,
        totalValue: item.price * row.quantity,
      };
    })
    .filter(Boolean);

  const totalItems = items.reduce((total, item) => total + item.quantity, 0);

  const estimatedValue = items.reduce(
    (total, item) => total + item.totalValue,
    0
  );

  const balance = getBalanceQuery.get(userId)?.balance ?? 0;

  return {
    items,
    totalItems,
    estimatedValue,
    balance,
  };
}

export function sellInventory(userId) {
  if (!userId) {
    throw new Error("INVALID_USER");
  }

  return db.transaction(() => {
    ensureUser.run(userId);

    const rows = getInventoryQuery.all(userId);

    const items = rows
      .map((row) => {
        const item = itemMap.get(row.item_id);

        if (!item) return null;

        return {
          ...item,
          quantity: row.quantity,
          totalValue: item.price * row.quantity,
        };
      })
      .filter(Boolean);

    if (items.length === 0) {
      throw new Error("INVENTORY_EMPTY");
    }

    const totalEarned = items.reduce(
      (total, item) => total + item.totalValue,
      0
    );

    if (!Number.isSafeInteger(totalEarned) || totalEarned <= 0) {
      throw new Error("INVALID_SELL_AMOUNT");
    }

    const description = items
      .map((item) => `${item.name} x${item.quantity}`)
      .join(", ");

    // Tambahkan saldo pemain.
    addBalance.run(totalEarned, userId);

    // Catat transaksi penjualan.
    insertTransaction.run(
      userId,
      "fishing_sell",
      totalEarned,
      `Fishing inventory sold: ${description}`
    );

    // Hapus hanya item yang berhasil dikenali dan dijual.
    for (const item of items) {
      removeItem.run(userId, item.id);
    }

    const balance = getBalanceQuery.get(userId).balance;

    return {
      items,
      totalEarned,
      balance,
      totalItems: items.reduce((total, item) => total + item.quantity, 0),
    };
  })();
}
