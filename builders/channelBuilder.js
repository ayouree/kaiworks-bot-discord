import {ChannelType} from "discord.js";

// =============================================================
// CREATE CHANNEL
// =============================================================

export async function createChannel(guild, channelData, parentCategory) {
  const channelName = channelData.name.trim();

  if (!channelName) {
    throw new Error("Nama channel tidak boleh kosong.");
  }

  // =========================================================
  // CHANNEL TYPE
  // =========================================================

  let channelType;

  switch (channelData.type) {
    case "text":
      channelType = ChannelType.GuildText;

      break;

    case "voice":
      channelType = ChannelType.GuildVoice;

      break;

    default:
      throw new Error(`Channel type "${channelData.type}" tidak didukung.`);
  }

  // =========================================================
  // CEK EXISTING CHANNEL
  // =========================================================

  const existingChannel = guild.channels.cache.find(
    (channel) =>
      channel.parentId === parentCategory.id &&
      channel.type === channelType &&
      channel.name.toLowerCase() === channelName.toLowerCase()
  );

  if (existingChannel) {
    return {
      channel: existingChannel,

      created: false,
    };
  }

  // =========================================================
  // CREATE
  // =========================================================

  const channel = await guild.channels.create({
    name: channelName,

    type: channelType,

    parent: parentCategory.id,
  });

  return {
    channel,

    created: true,
  };
}
