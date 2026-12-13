import {EmbedBuilder, PermissionFlagsBits} from "discord.js";

import { getGuildLogSettings } from "../services/guildLogService.js";
const LOG_GIF =
  "https://res.cloudinary.com/dvngon2cn/image/upload/v1796847578/standard_knb0ko.gif";

export default {
  name: "guildMemberRemove",
  once: false,

  async execute(member) {
    try {
      const settings = getGuildLogSettings(member.guild.id);

      if (!settings?.leave_channel_id) return;

      const channel = await member.guild.channels
        .fetch(settings.leave_channel_id)
        .catch(() => null);

      if (!channel?.isTextBased() || !channel.guild) return;

      const permissions = channel.permissionsFor(member.guild.members.me);

      if (
        !permissions?.has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.EmbedLinks,
        ])
      ) {
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(0xed4245)
        .setAuthor({
          name: "Member Left",
          iconURL: member.user.displayAvatarURL(),
        })
        .setThumbnail(member.user.displayAvatarURL({size: 256}))
        .setDescription(
          `**${member.user.tag}** has left **${member.guild.name}**.`
        )
        .addFields(
          {
            name: "Username",
            value: `${member.user.tag}`,
            inline: true,
          },
          {
            name: "Member ID",
            value: member.id,
            inline: true,
          },
          {
            name: "Joined Server",
            value: member.joinedTimestamp
              ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`
              : "Unknown",
            inline: true,
          },
          {
            name: "Total Members",
            value: `${member.guild.memberCount}`,
            inline: true,
          }
        )
        .setFooter({
          text: `Member ID: ${member.id}`,
        })
        .setTimestamp();

      await channel.send({
        embeds: [embed.setImage("attachment://join-leave.gif")],
        files: [
          {
            attachment: LOG_GIF,
            name: "join-leave.gif",
          },
        ],
      });
    } catch (error) {
      console.error("[Leave Log Error]", error);
    }
  },
};
