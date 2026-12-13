import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
} from "discord.js";

import {setLeaveLogChannel} from "../../services/guildLogService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("leave-log")
    .setDescription("Mengatur channel untuk leave log.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Channel untuk mengirim leave log.")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel("channel");

    const permissions = channel.permissionsFor(interaction.guild.members.me);

    if (
      !permissions?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
      ])
    ) {
      return interaction.reply({
        content:
          "❌ Bot membutuhkan permission View Channel, Send Messages, dan Embed Links.",
        ephemeral: true,
      });
    }

    setLeaveLogChannel(interaction.guild.id, channel.id);

    return interaction.reply({
      content: `✅ Leave log berhasil diatur ke ${channel}.`,
      ephemeral: true,
    });
  },
};
