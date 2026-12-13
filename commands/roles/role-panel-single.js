import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
} from "discord.js";

import {
  getSingleRolesByGroup,
  saveSingleRolePanel,
} from "../../services/selfRoleReactionService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("role-panel-single")
    .setDescription("Membuat panel reaction untuk Single Role")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Channel tempat panel akan dikirim")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("group")
        .setDescription("Nama grup Single Role")
        .setRequired(true)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel("channel");
    const groupName = interaction.options.getString("group");

    const roles = getSingleRolesByGroup(interaction.guildId, groupName);

    if (roles.length === 0) {
      return interaction.reply({
        content: `Tidak ada Single Role yang terdaftar pada grup **${groupName}**.`,
        ephemeral: true,
      });
    }

    if (roles.length > 20) {
      return interaction.reply({
        content: "Maksimal 20 role untuk satu panel reaction.",
        ephemeral: true,
      });
    }

    const incompleteRoles = roles.filter((role) => !role.emoji);

    if (incompleteRoles.length > 0) {
      return interaction.reply({
        content:
          `Masih ada ${incompleteRoles.length} role yang belum memiliki emoji.\n` +
          "Atur terlebih dahulu menggunakan `/role-emoji`.",
        ephemeral: true,
      });
    }

    const embed = new EmbedBuilder()
      .setColor(0x660000)
      .setTitle(`🎭 Pilih Role — ${groupName}`)
      .setDescription(
        [
          "React emoji di bawah untuk mengambil role.",
          "Jika memilih role lain dalam grup ini, role sebelumnya akan otomatis diganti.",
          "Hapus reaction untuk melepaskan role yang dipilih.",
          "",
          ...roles.map((role) => `${role.emoji} <@&${role.role_id}>`),
        ].join("\n")
      )
      .setFooter({
        text: "Self Role System",
      })
      .setTimestamp();

    try {
      const panelMessage = await channel.send({
        embeds: [embed],
      });

      saveSingleRolePanel(interaction.guildId, groupName, panelMessage.id);

      for (const role of roles) {
        await panelMessage.react(role.emoji);
      }

      await interaction.reply({
        content: `Panel Single Role **${groupName}** berhasil dibuat di ${channel}.`,
        ephemeral: true,
      });
    } catch (error) {
      console.error("[Single Role Panel Error]", error);

      await interaction.reply({
        content:
          "Gagal membuat panel. Periksa izin bot di channel tersebut dan pastikan emoji valid.",
        ephemeral: true,
      });
    }
  },
};
