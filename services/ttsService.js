
import {
  AudioPlayerStatus,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
} from "@discordjs/voice";

import {
  MsEdgeTTS,
  OUTPUT_FORMAT,
} from "msedge-tts";

import { PermissionFlagsBits } from "discord.js";

const sessions = new Map();

const TTS_VOICE = "id-ID-GadisNeural";
const MAX_MESSAGE_LENGTH = 350;
const MAX_QUEUE_SIZE = 15;
const USER_COOLDOWN = 1500;

function cleanText(text) {
  return text
    .replace(/https?:\/\/\S+/gi, " link ")
    .replace(/<@!?\d+>/g, " seseorang ")
    .replace(/<@&\d+>/g, " sebuah role ")
    .replace(/<#\d+>/g, " sebuah channel ")
    .replace(/<a?:\w+:\d+>/g, " ")
    .replace(/[*_~`|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeXML(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function waitForPlayback(player) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      player.stop(true);
      reject(new Error("TTS playback timeout."));
    }, 60000);

    function cleanup() {
      clearTimeout(timeout);
      player.off(AudioPlayerStatus.Idle, onIdle);
      player.off("error", onError);
    }

    function onIdle() {
      cleanup();
      resolve();
    }

    function onError(error) {
      cleanup();
      reject(error);
    }

    player.once(AudioPlayerStatus.Idle, onIdle);
    player.once("error", onError);
  });
}

async function playText(session, text) {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 10000,
    synthesisTimeoutMs: 60000,
  });

  try {
    await tts.setMetadata(
      TTS_VOICE,
      OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS
    );

    const {audioStream} = tts.toStream(escapeXML(text), {
      rate: 1.25,
    });

    const resource = createAudioResource(audioStream, {
      inputType: StreamType.WebmOpus,
    });

    const playback = waitForPlayback(session.player);

    session.player.play(resource);

    await playback;
  } finally {
    tts.close();
  }
}

async function processQueue(session) {
  if (session.processing) return;

  session.processing = true;

  try {
    while (
      sessions.get(session.guildId) === session &&
      session.queue.length > 0
    ) {
      const text = session.queue.shift();

      try {
        await playText(session, text);
      } catch (error) {
        console.error("[KaiWorks TTS] Playback error:", error);
      }
    }
  } finally {
    session.processing = false;

    if (
      sessions.get(session.guildId) === session &&
      session.queue.length > 0
    ) {
      processQueue(session);
    }
  }
}

export async function startTTS(guild, voiceChannel, userId) {
  if (sessions.has(guild.id)) {
    return {
      success: false,
      message: "TTS sudah aktif di server ini.",
    };
  }

  const botMember = guild.members.me;

  if (!botMember) {
    return {
      success: false,
      message: "Data member bot tidak ditemukan.",
    };
  }

  const permissions = voiceChannel.permissionsFor(botMember);

  if (
    !permissions?.has(PermissionFlagsBits.Connect) ||
    !permissions?.has(PermissionFlagsBits.Speak)
  ) {
    return {
      success: false,
      message: "Bot membutuhkan izin Connect dan Speak.",
    };
  }

  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: true,
  });

  try {
    await entersState(
      connection,
      VoiceConnectionStatus.Ready,
      20000
    );
  } catch (error) {
    connection.destroy();

    console.error("[KaiWorks TTS] Connection error:", error);

    return {
      success: false,
      message: "Bot gagal terhubung ke voice channel.",
    };
  }

  const player = createAudioPlayer();

  connection.subscribe(player);

  const session = {
    guildId: guild.id,
    voiceChannelId: voiceChannel.id,
    textChannelId: voiceChannel.id,
    ownerId: userId,
    connection,
    player,
    queue: [],
    processing: false,
    lastMessageByUser: new Map(),
  };

  sessions.set(guild.id, session);

  player.on("error", (error) => {
    console.error("[KaiWorks TTS] Audio player error:", error);
  });

  return {
    success: true,
    message: `KaiWorks TTS berhasil aktif di **${voiceChannel.name}**!`,
  };
}

export function enqueueTTSMessage(message) {
  if (!message.inGuild()) return;
  if (message.author.bot || message.webhookId) return;
  if (message.system) return;

  const session = sessions.get(message.guildId);

  if (!session) {
    console.log("[KaiWorks TTS] No active session.");
    return;
  }

  // Hanya bacakan pesan dari text chat voice channel
  // tempat KaiWorks bergabung.
  if (message.channelId !== session.voiceChannelId) {
    return;
  }

  const now = Date.now();

  const lastMessage = session.lastMessageByUser.get(message.author.id) ?? 0;

  if (now - lastMessage < USER_COOLDOWN) {
    console.log("[KaiWorks TTS] Message ignored: cooldown.");
    return;
  }

  const content = cleanText(message.cleanContent || message.content || "");

  if (!content) {
    console.log("[KaiWorks TTS] Message ignored: empty content.");
    return;
  }

  if (content.length > MAX_MESSAGE_LENGTH) {
    console.log("[KaiWorks TTS] Message ignored: too long.");
    return;
  }

  if (session.queue.length >= MAX_QUEUE_SIZE) {
    console.log("[KaiWorks TTS] Message ignored: queue full.");
    return;
  }

  session.lastMessageByUser.set(message.author.id, now);

  const displayName = message.member?.displayName || message.author.username;

  const ttsText = `${displayName}, ${content}`;

  session.queue.push(ttsText);

  console.log("[KaiWorks TTS] Message added to queue:", ttsText);

  processQueue(session);
}

export function getTTSStatus(guildId) {
  const session = sessions.get(guildId);

  if (!session) return null;

  return {
    voiceChannelId: session.voiceChannelId,
    ownerId: session.ownerId,
    queueSize: session.queue.length,
    processing: session.processing,
  };
}

export function stopTTS(guildId, userId, force = false) {
  const session = sessions.get(guildId);

  if (!session) {
    return {
      success: false,
      message: "TTS belum aktif.",
    };
  }

  if (!force && session.ownerId !== userId) {
    return {
      success: false,
      message: "Hanya pengguna yang memulai TTS yang dapat menghentikannya.",
    };
  }

  sessions.delete(guildId);

  session.queue.length = 0;

  session.player.stop(true);
  session.connection.destroy();

  return {
    success: true,
    message: "KaiWorks TTS berhasil dihentikan.",
  };
}

export function handleTTSOwnerVoiceState(oldState, newState) {
  const session = sessions.get(oldState.guild.id);

  if (!session) return;

  if (oldState.id !== session.ownerId) return;

  if (oldState.channelId !== session.voiceChannelId) return;

  if (newState.channelId === session.voiceChannelId) return;

  stopTTS(session.guildId, session.ownerId, true);
}
