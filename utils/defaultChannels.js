import {ChannelType} from "discord.js";

const DEFAULT_TEXT_CHANNEL_NAMES = ["general"];

const DEFAULT_VOICE_CHANNEL_NAMES = ["general"];

export function getDefaultChannelCandidates(guild) {
  const candidates = [];

  for (const channel of guild.channels.cache.values()) {
    const normalizedName = channel.name.trim().toLowerCase();

    const isDefaultTextChannel =
      channel.type === ChannelType.GuildText &&
      DEFAULT_TEXT_CHANNEL_NAMES.includes(normalizedName);

    const isDefaultVoiceChannel =
      channel.type === ChannelType.GuildVoice &&
      DEFAULT_VOICE_CHANNEL_NAMES.includes(normalizedName);

    if (isDefaultTextChannel || isDefaultVoiceChannel) {
      candidates.push(channel);
    }
  }

  return candidates;
}
