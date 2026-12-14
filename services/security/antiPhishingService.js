import db from "../../database/database.js";

// ======================================================
// DATABASE
// ======================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS anti_phishing_guilds (
    guild_id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL,
    message_id TEXT NOT NULL,
    total_bans INTEGER NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS anti_phishing_bans (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    reason TEXT,
    banned_at INTEGER NOT NULL,
    PRIMARY KEY (guild_id, user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_anti_phishing_bans_guild
  ON anti_phishing_bans(guild_id);
`);

// ======================================================
// STATEMENTS
// ======================================================

const getConfigStatement = db.prepare(`
  SELECT *
  FROM anti_phishing_guilds
  WHERE guild_id = ?
`);

const saveConfigStatement = db.prepare(`
  INSERT INTO anti_phishing_guilds (
    guild_id,
    channel_id,
    message_id,
    total_bans,
    enabled,
    created_at,
    updated_at
  )
  VALUES (?, ?, ?, 0, 1, ?, ?)
  ON CONFLICT(guild_id) DO UPDATE SET
    channel_id = excluded.channel_id,
    message_id = excluded.message_id,
    enabled = 1,
    updated_at = excluded.updated_at
`);

const insertBanStatement = db.prepare(`
  INSERT OR IGNORE INTO anti_phishing_bans (
    guild_id,
    user_id,
    reason,
    banned_at
  )
  VALUES (?, ?, ?, ?)
`);

const incrementBanStatement = db.prepare(`
  UPDATE anti_phishing_guilds
  SET
    total_bans = total_bans + 1,
    updated_at = ?
  WHERE guild_id = ?
`);

const getBanStatement = db.prepare(`
  SELECT user_id
  FROM anti_phishing_bans
  WHERE guild_id = ? AND user_id = ?
`);

// ======================================================
// SERVICE FUNCTIONS
// ======================================================

export function getAntiPhishingConfig(guildId) {
  return getConfigStatement.get(guildId) ?? null;
}

export function saveAntiPhishingConfig(guildId, channelId, messageId) {
  const now = Date.now();

  saveConfigStatement.run(guildId, channelId, messageId, now, now);

  return getAntiPhishingConfig(guildId);
}

export function isAlreadyBannedByTrap(guildId, userId) {
  return Boolean(getBanStatement.get(guildId, userId));
}

// ======================================================
// RECORD SUCCESSFUL BAN
// ======================================================

const recordBanTransaction = db.transaction((guildId, userId, reason) => {
  const now = Date.now();

  const result = insertBanStatement.run(guildId, userId, reason, now);

  // Akun yang sama tidak dihitung dua kali.
  if (result.changes === 0) {
    return {
      recorded: false,
      config: getAntiPhishingConfig(guildId),
    };
  }

  incrementBanStatement.run(now, guildId);

  return {
    recorded: true,
    config: getAntiPhishingConfig(guildId),
  };
});

export function recordAntiPhishingBan(guildId, userId, reason) {
  return recordBanTransaction(guildId, userId, reason);
}
