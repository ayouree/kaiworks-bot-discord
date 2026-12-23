import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
} from "discord.js";

import {removeFishingPanel} from "../../services/fishingPanelService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("fishing-panel-remove")
    .setDescription("Menghapus panel fishing sticky dari sebuah channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Channel tempat panel berada (default: channel ini).")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel("channel") ?? interaction.channel;

    if (!channel?.isTextBased()) {
      return interaction.reply({
        content: "❌ Channel tidak valid.",
        ephemeral: true,
      });
    }

    await interaction.deferReply({ephemeral: true});

    try {
      const removed = await removeFishingPanel(channel);

      return interaction.editReply({
        content: removed
          ? `✅ Panel fishing di ${channel} berhasil dihapus.`
          : `ℹ️ Tidak ada panel fishing yang terdaftar di ${channel}.`,
      });
    } catch (error) {
      console.error("[Fishing Panel Remove Error]", error);

      return interaction.editReply({
        content: "❌ Gagal menghapus panel fishing.",
      });
    }
  },
};
