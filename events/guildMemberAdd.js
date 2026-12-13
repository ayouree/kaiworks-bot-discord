import {EmbedBuilder, PermissionFlagsBits} from "discord.js";

import { getGuildLogSettings } from "../services/guildLogService.js";
const LOG_GIF =
  "https://res.cloudinary.com/dvngon2cn/image/upload/v1796847578/standard_knb0ko.gif";

export default {
  name: "guildMemberAdd",
  once: false,

  async execute(member) {
    try {
      const settings = getGuildLogSettings(member.guild.id);

      if (!settings?.join_channel_id) return;

      const channel = await member.guild.channels
        .fetch(settings.join_channel_id)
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
        .setColor(0x57f287)
        .setAuthor({
          name: "Member Joined",
          iconURL: member.user.displayAvatarURL(),
        })
        .setThumbnail(member.user.displayAvatarURL({size: 256}))
        .setDescription(`Welcome ${member} to **${member.guild.name}**!`)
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
            name: "Account Created",
            value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`,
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
        allowedMentions: {
          users: [member.id],
        },
      });
    } catch (error) {
      console.error("[Join Log Error]", error);
    }
  },
};
