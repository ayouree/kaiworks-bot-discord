import {SlashCommandBuilder, PermissionFlagsBits} from "discord.js";

import {unregisterSelfRole} from "../../services/selfRoleService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("role-remove")
    .setDescription("Menghapus role dari daftar Self Role.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addRoleOption((option) =>
      option
        .setName("role")
        .setDescription("Role yang ingin dihapus dari daftar.")
        .setRequired(true)
    ),

  async execute(interaction) {
    const role = interaction.options.getRole("role");

    const removed = unregisterSelfRole(interaction.guild.id, role.id);

    if (!removed) {
      return interaction.reply({
        content: `❌ ${role} tidak ditemukan dalam daftar Self Role.`,
        ephemeral: true,
      });
    }

    return interaction.reply({
      content:
        `✅ ${role} berhasil dihapus dari daftar Self Role.\n` +
        "Role yang sudah dimiliki member tidak akan otomatis dihapus.",
      ephemeral: true,
    });
  },
};
