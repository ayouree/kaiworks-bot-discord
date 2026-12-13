import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";

import {
  getSelfRolesByType,
  validateBotRolePermission,
} from "../../services/selfRoleService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("role-panel-multi")
    .setDescription("Membuat panel Multi Role.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Channel tempat panel dikirim.")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel("channel");
    const guild = interaction.guild;

    const registeredRoles = getSelfRolesByType(guild.id, "multi");

    if (registeredRoles.length === 0) {
      return interaction.reply({
        content: "❌ Belum ada Multi Role yang didaftarkan.",
        ephemeral: true,
      });
    }

    if (registeredRoles.length > 25) {
      return interaction.reply({
        content: "❌ Maksimal 25 role dalam satu panel Multi Role.",
        ephemeral: true,
      });
    }

    const botMember = guild.members.me ?? (await guild.members.fetchMe());

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.reply({
        content: "❌ Bot membutuhkan permission Manage Roles.",
        ephemeral: true,
      });
    }

    const channelPermissions = channel.permissionsFor(botMember);

    if (
      !channelPermissions?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
      ])
    ) {
      return interaction.reply({
        content:
          "❌ Bot membutuhkan View Channel, Send Messages, dan Embed Links.",
        ephemeral: true,
      });
    }

    const availableRoles = [];

    for (const item of registeredRoles) {
      const role = await guild.roles.fetch(item.role_id).catch(() => null);

      if (!role) continue;

      const validation = await validateBotRolePermission(guild, role);

      if (validation.valid) {
        availableRoles.push(role);
      }
    }

    if (availableRoles.length === 0) {
      return interaction.reply({
        content: "❌ Tidak ada Multi Role yang dapat dikelola bot.",
        ephemeral: true,
      });
    }

    const embed = new EmbedBuilder()
      .setColor(0x660000)
      .setTitle("☑️ Take your roles")
      .setDescription(
        [
          "Atur role yang ingin kamu miliki melalui tombol di bawah.",
          "",
          "• Kamu bisa memilih beberapa role sekaligus.",
          "• Role yang sudah kamu miliki akan otomatis tercentang.",
          "• Hilangkan centang untuk melepas role.",
          "• Role lain yang tidak terdaftar di panel ini tidak akan berubah.",
          "",
          "Klik **Manage Roles** untuk membuka pengaturan role pribadi.",
        ].join("\n")
      )
      .setFooter({
        text: `${availableRoles.length} role tersedia`,
      })
      .setTimestamp();

    const button = new ButtonBuilder()
      .setCustomId("selfrole:multi:open")
      .setLabel("Manage Roles")
      .setEmoji("☑️")
      .setStyle(ButtonStyle.Danger);

    const row = new ActionRowBuilder().addComponents(button);

    await channel.send({
      embeds: [embed],
      components: [row],
    });

    return interaction.reply({
      content: `✅ Panel Multi Role berhasil dikirim ke ${channel}.`,
      ephemeral: true,
    });
  },
};
