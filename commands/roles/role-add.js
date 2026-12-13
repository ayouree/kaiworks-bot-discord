import {SlashCommandBuilder, PermissionFlagsBits} from "discord.js";

import {
  registerSelfRole,
  validateBotRolePermission,
} from "../../services/selfRoleService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("role-add")
    .setDescription("Mendaftarkan role sebagai Self Role.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addRoleOption((option) =>
      option
        .setName("role")
        .setDescription("Role yang ingin didaftarkan.")
        .setRequired(true)
    )

    .addStringOption((option) =>
      option
        .setName("type")
        .setDescription("Tipe Self Role.")
        .setRequired(true)
        .addChoices(
          {name: "Single Role", value: "single"},
          {name: "Multi Role", value: "multi"}
        )
    )

    .addStringOption((option) =>
      option
        .setName("group")
        .setDescription("Nama grup untuk Single Role. Wajib jika tipe Single.")
        .setRequired(false)
        .setMinLength(1)
        .setMaxLength(50)
    ),

  async execute(interaction) {
    const role = interaction.options.getRole("role");
    const type = interaction.options.getString("type");
    const group = interaction.options.getString("group");

    if (type === "single" && !group?.trim()) {
      return interaction.reply({
        content: "❌ Single Role wajib memiliki nama grup.",
        ephemeral: true,
      });
    }

    if (type === "multi" && group) {
      return interaction.reply({
        content:
          "❌ Multi Role tidak menggunakan grup. Kosongkan pilihan group.",
        ephemeral: true,
      });
    }

    const validation = await validateBotRolePermission(interaction.guild, role);

    if (!validation.valid) {
      return interaction.reply({
        content: `❌ ${validation.message}`,
        ephemeral: true,
      });
    }

    registerSelfRole(
      interaction.guild.id,
      role.id,
      type,
      type === "single" ? group.trim() : null
    );

    return interaction.reply({
      content:
        `✅ ${role} berhasil didaftarkan sebagai **${type.toUpperCase()}** Self Role.` +
        (type === "single" ? `\nGrup: **${group.trim()}**` : ""),
      ephemeral: true,
    });
  },
};
