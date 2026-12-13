import db from "../database/database.js";

const getSettings = db.prepare(`
  SELECT *
  FROM guild_log_settings
  WHERE guild_id = ?
`);

const setJoin = db.prepare(`
  INSERT INTO guild_log_settings (guild_id, join_channel_id)
  VALUES (?, ?)
  ON CONFLICT(guild_id) DO UPDATE SET
    join_channel_id = excluded.join_channel_id,
    updated_at = unixepoch()
`);

const setLeave = db.prepare(`
  INSERT INTO guild_log_settings (guild_id, leave_channel_id)
  VALUES (?, ?)
  ON CONFLICT(guild_id) DO UPDATE SET
    leave_channel_id = excluded.leave_channel_id,
    updated_at = unixepoch()
`);

const removeJoin = db.prepare(`
  UPDATE guild_log_settings
  SET join_channel_id = NULL,
      updated_at = unixepoch()
  WHERE guild_id = ?
`);

const removeLeave = db.prepare(`
  UPDATE guild_log_settings
  SET leave_channel_id = NULL,
      updated_at = unixepoch()
  WHERE guild_id = ?
`);

export function getGuildLogSettings(guildId) {
  return getSettings.get(guildId) ?? null;
}

export function setJoinLogChannel(guildId, channelId) {
  setJoin.run(guildId, channelId);
}

export function setLeaveLogChannel(guildId, channelId) {
  setLeave.run(guildId, channelId);
}

export function removeJoinLogChannel(guildId) {
  removeJoin.run(guildId);
}

export function removeLeaveLogChannel(guildId) {
  removeLeave.run(guildId);
}
