import {SlashCommandBuilder, PermissionFlagsBits} from "discord.js";

import {setRoleEmoji} from "../../services/selfRoleReactionService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("role-emoji")
    .setDescription("Mengatur emoji untuk Single Role")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addRoleOption((option) =>
      option
        .setName("role")
        .setDescription("Role yang ingin diberi emoji")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("emoji")
        .setDescription("Emoji untuk mengambil role")
        .setRequired(true)
    ),

  async execute(interaction) {
    const role = interaction.options.getRole("role");
    const emoji = interaction.options.getString("emoji");

    try {
      setRoleEmoji(interaction.guildId, role.id, emoji);

      await interaction.reply({
        content: `Emoji ${emoji} berhasil dipasang untuk role ${role}.`,
        ephemeral: true,
      });
    } catch (error) {
      await interaction.reply({
        content: `Gagal mengatur emoji: ${error.message}`,
        ephemeral: true,
      });
    }
  },
};
