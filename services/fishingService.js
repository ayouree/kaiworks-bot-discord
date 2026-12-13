import db from "../database/database.js";
import {FISHING_CONFIG} from "../config/fishing.js";

const ensureUser = db.prepare(`
  INSERT OR IGNORE INTO economy_users (user_id)
  VALUES (?)
`);

const getCooldown = db.prepare(`
  SELECT last_fished_at
  FROM economy_fishing_cooldowns
  WHERE user_id = ?
`);

const updateCooldown = db.prepare(`
  INSERT INTO economy_fishing_cooldowns (
    user_id,
    last_fished_at
  )
  VALUES (?, ?)
  ON CONFLICT(user_id)
  DO UPDATE SET last_fished_at = excluded.last_fished_at
`);

const addInventory = db.prepare(`
  INSERT INTO economy_inventory (
    user_id,
    item_id,
    quantity
  )
  VALUES (?, ?, 1)
  ON CONFLICT(user_id, item_id)
  DO UPDATE SET quantity = quantity + 1
`);

const getItemQuantity = db.prepare(`
  SELECT quantity
  FROM economy_inventory
  WHERE user_id = ? AND item_id = ?
`);

function getRandomItem() {
  const items = FISHING_CONFIG.ITEMS;

  const totalWeight = items.reduce((total, item) => total + item.weight, 0);

  let random = Math.random() * totalWeight;

  for (const item of items) {
    random -= item.weight;

    if (random < 0) {
      return item;
    }
  }

  return items[0];
}

// Memeriksa cooldown dan memulai sesi memancing.
export function startFishing(userId) {
  if (!userId) {
    throw new Error("INVALID_USER");
  }

  return db.transaction(() => {
    const now = Math.floor(Date.now() / 1000);

    ensureUser.run(userId);

    const cooldown = getCooldown.get(userId);

    if (cooldown) {
      const nextAvailable =
        cooldown.last_fished_at + FISHING_CONFIG.COOLDOWN_SECONDS;

      if (now < nextAvailable) {
        throw Object.assign(new Error("FISHING_COOLDOWN"), {
          remainingSeconds: nextAvailable - now,
        });
      }
    }

    // Cooldown dimulai saat pemain mulai memancing.
    updateCooldown.run(userId, now);

    return {
      startedAt: now,
    };
  })();
}

// Memberikan hasil tangkapan setelah proses 3 detik.
export function completeFishing(userId) {
  if (!userId) {
    throw new Error("INVALID_USER");
  }

  return db.transaction(() => {
    const item = getRandomItem();

    addInventory.run(userId, item.id);

    const inventory = getItemQuantity.get(userId, item.id);

    return {
      item,
      quantity: inventory.quantity,
    };
  })();
}
