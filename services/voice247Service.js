import {
  VoiceConnectionStatus,
  entersState,
  joinVoiceChannel,
} from "@discordjs/voice";

import {PermissionFlagsBits} from "discord.js";

import db from "../database/database.js";

// Pastikan tabel ada meski migrasi di environment belum diperbarui.
db.exec(`
  CREATE TABLE IF NOT EXISTS voice_247_channels (
    guild_id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL,
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
`);

// ======================================================
// DATABASE
// ======================================================

const get247Row = db.prepare(`
  SELECT guild_id, channel_id
  FROM voice_247_channels
  WHERE guild_id = ?
`);

const getAll247Rows = db.prepare(`
  SELECT guild_id, channel_id
  FROM voice_247_channels
`);

const upsert247Row = db.prepare(`
  INSERT INTO voice_247_channels (guild_id, channel_id, updated_at)
  VALUES (?, ?, unixepoch())
  ON CONFLICT(guild_id)
  DO UPDATE SET
    channel_id = excluded.channel_id,
    updated_at = unixepoch()
`);

const update247Channel = db.prepare(`
  UPDATE voice_247_channels
  SET channel_id = ?, updated_at = unixepoch()
  WHERE guild_id = ?
`);

const delete247Row = db.prepare(`
  DELETE FROM voice_247_channels
  WHERE guild_id = ?
`);

// ======================================================
// STATE
// ======================================================

const RECONNECT_DELAY_MS = 5000;

let discordClient = null;

// guildId -> {channelId, connection}
const connections = new Map();

// guildId -> timeout
const reconnectTimers = new Map();

export function is247Enabled(guildId) {
  return Boolean(get247Row.get(guildId));
}

// ======================================================
// CONNECTION
// ======================================================

function clearReconnectTimer(guildId) {
  const timer = reconnectTimers.get(guildId);

  if (timer) {
    clearTimeout(timer);
    reconnectTimers.delete(guildId);
  }
}

function attachConnectionListeners(guildId, connection) {
  connection.on("error", (error) => {
    console.error("[KaiWorks 247] Voice connection error:", error);
  });

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    // Tidak perlu reconnect jika mode sudah dimatikan.
    if (connections.get(guildId)?.connection !== connection) return;

    try {
      // Kadang hanya pindah channel / sedang reconnect otomatis.
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
    } catch {
      // Putus sungguhan: hancurkan lalu jadwalkan join ulang.
      connection.destroy();
    }
  });

  connection.on(VoiceConnectionStatus.Destroyed, () => {
    if (connections.get(guildId)?.connection !== connection) return;

    connections.delete(guildId);

    scheduleReconnect(guildId);
  });
}

async function join247(guild, channelId) {
  const existing = connections.get(guild.id);

  if (
    existing &&
    existing.channelId === channelId &&
    existing.connection.state.status !== VoiceConnectionStatus.Destroyed
  ) {
    return existing.connection;
  }

  if (existing) {
    connections.delete(guild.id);
    existing.connection.destroy();
  }

  const connection = joinVoiceChannel({
    channelId,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: true,
    selfMute: false,
  });

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 20000);
  } catch (error) {
    connection.destroy();
    throw error;
  }

  connections.set(guild.id, {channelId, connection});
  attachConnectionListeners(guild.id, connection);

  return connection;
}

function scheduleReconnect(guildId) {
  if (reconnectTimers.has(guildId)) return;

  const row = get247Row.get(guildId);

  if (!row) return;

  const timer = setTimeout(async () => {
    reconnectTimers.delete(guildId);

    // Mungkin sudah dimatikan lewat /247 off saat menunggu.
    if (!get247Row.get(guildId)) return;

    try {
      const guild = discordClient?.guilds.cache.get(guildId);

      if (!guild) return;

      const channel =
        guild.channels.cache.get(row.channel_id) ??
        (await guild.channels.fetch(row.channel_id).catch(() => null));

      if (!channel?.isVoiceBased()) {
        delete247Row.run(guildId);
        return;
      }

      await join247(guild, channel.id);
    } catch (error) {
      console.error("[KaiWorks 247] Reconnect failed:", error);
      scheduleReconnect(guildId);
    }
  }, RECONNECT_DELAY_MS);

  reconnectTimers.set(guildId, timer);
}

// ======================================================
// COMMAND ACTIONS
// ======================================================

export async function enable247(guild, voiceChannel) {
  const botMember =
    guild.members.me ?? (await guild.members.fetchMe());

  if (!botMember) {
    return {
      success: false,
      message: "Data member bot tidak ditemukan.",
    };
  }

  const permissions = voiceChannel.permissionsFor(botMember);

  if (
    !permissions?.has(PermissionFlagsBits.ViewChannel) ||
    !permissions?.has(PermissionFlagsBits.Connect)
  ) {
    return {
      success: false,
      message: "Bot membutuhkan izin View Channel dan Connect di voice channel tersebut.",
    };
  }

  try {
    await join247(guild, voiceChannel.id);
  } catch (error) {
    console.error("[KaiWorks 247] Join failed:", error);

    return {
      success: false,
      message: "Bot gagal terhubung ke voice channel.",
    };
  }

  upsert247Row.run(guild.id, voiceChannel.id);

  return {
    success: true,
    message: `🕛 Mode 24/7 aktif di **${voiceChannel.name}**. Bot akan tetap berada di sana sampai \`/247 off\`.`,
  };
}

export function disable247(guildId) {
  const row = get247Row.get(guildId);

  if (!row) {
    return {
      success: false,
      message: "Mode 24/7 sedang tidak aktif.",
    };
  }

  delete247Row.run(guildId);
  clearReconnectTimer(guildId);

  const entry = connections.get(guildId);

  if (entry) {
    connections.delete(guildId);
    entry.connection.destroy();
  }

  return {
    success: true,
    message: "🛑 Mode 24/7 dimatikan. Bot keluar dari voice channel.",
  };
}

// ======================================================
// VOICE STATE
// ======================================================

export function handle247VoiceState(oldState, newState) {
  if (!discordClient?.user) return;
  if (newState.id !== discordClient.user.id) return;

  const guildId = newState.guild.id;
  const row = get247Row.get(guildId);

  if (!row) return;

  // Bot dipindahkan ke voice channel lain: ikuti channel baru.
  if (newState.channelId && newState.channelId !== row.channel_id) {
    update247Channel.run(newState.channelId, guildId);

    const entry = connections.get(guildId);

    if (entry) {
      entry.channelId = newState.channelId;
    }
  }
}

// ======================================================
// RESTORE SETELAH RESTART
// ======================================================

export async function init247Service(client) {
  discordClient = client;

  for (const row of getAll247Rows.all()) {
    try {
      const guild = client.guilds.cache.get(row.guild_id);

      if (!guild) continue;

      const channel =
        guild.channels.cache.get(row.channel_id) ??
        (await guild.channels.fetch(row.channel_id).catch(() => null));

      if (!channel?.isVoiceBased()) {
        delete247Row.run(row.guild_id);
        continue;
      }

      await join247(guild, channel.id);

      console.log(
        `[KaiWorks 247] Rejoined ${channel.name} in ${guild.name}.`
      );
    } catch (error) {
      console.error("[KaiWorks 247] Restore failed:", error);
      scheduleReconnect(row.guild_id);
    }
  }
}
