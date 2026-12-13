import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
} from "discord.js";

import {
  getAntiPhishingConfig,
  saveAntiPhishingConfig,
} from "../../services/security/antiPhishingService.js";

// ======================================================
// EMBED
// ======================================================

export function buildAntiPhishingEmbed(totalBans = 0) {
  return new EmbedBuilder()
    .setColor(0xed4245)
    .setTitle("🚨 JANGAN TULIS APAPUN!")
    .setDescription(
      [
        "Channel ini merupakan bagian dari sistem keamanan server.",
        "",
        "**JANGAN mengirim pesan, link, gambar, atau konten apa pun di sini.**",
        "",
        "Channel ini digunakan untuk mendeteksi akun yang terindikasi telah diretas atau digunakan untuk menyebarkan phishing.",
        "",
        "Setiap anggota yang mengirim pesan di sini akan otomatis terkena ban dari server.",
      ].join("\n")
    )
    .addFields({
      name: "🛡️ Total Akun Terban",
      value: `**${totalBans.toLocaleString("id-ID")}** akun`,
      inline: false,
    })
    .setFooter({
      text: "KaiWorks Anti-Phishing Protection",
    })
    .setTimestamp();
}

// ======================================================
// COMMAND
// ======================================================

export default {
  data: new SlashCommandBuilder()
    .setName("antiphishing")
    .setDescription("Pengaturan sistem Anti-Phishing KaiWorks")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((subcommand) =>
      subcommand
        .setName("setup")
        .setDescription("Membuat channel jebakan Anti-Phishing")
    ),

  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({
        content: "Command ini hanya bisa digunakan di server.",
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();

    if (subcommand !== "setup") return;

    await interaction.deferReply({
      ephemeral: true,
    });

    const guild = interaction.guild;
    const botMember = guild.members.me;

    if (!botMember) {
      return interaction.editReply("Gagal mendapatkan informasi anggota bot.");
    }

    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.editReply(
        "Bot membutuhkan permission **Manage Channels**."
      );
    }

    if (!botMember.permissions.has(PermissionFlagsBits.BanMembers)) {
      return interaction.editReply(
        "Bot membutuhkan permission **Ban Members**."
      );
    }

    if (!botMember.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return interaction.editReply(
        "Bot membutuhkan permission **Manage Messages**."
      );
    }

    const existingConfig = getAntiPhishingConfig(guild.id);

    if (existingConfig?.enabled) {
      const existingChannel =
        guild.channels.cache.get(existingConfig.channel_id) ??
        (await guild.channels
          .fetch(existingConfig.channel_id)
          .catch(() => null));

      if (existingChannel) {
        return interaction.editReply(
          `Sistem Anti-Phishing sudah aktif di ${existingChannel}.`
        );
      }
    }

    try {
      const everyoneRole = guild.roles.everyone;

      const channel = await guild.channels.create({
        name: "jangan-tulis-apapun",
        type: ChannelType.GuildText,
        topic:
          "Jangan menulis apa pun di channel ini. Sistem Anti-Phishing KaiWorks aktif.",
        permissionOverwrites: [
          {
            id: everyoneRole.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          },
          {
            id: botMember.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.EmbedLinks,
              PermissionFlagsBits.ManageMessages,
            ],
          },
        ],
      });

      const embed = buildAntiPhishingEmbed(existingConfig?.total_bans ?? 0);

      const message = await channel.send({
        embeds: [embed],
      });

      saveAntiPhishingConfig(guild.id, channel.id, message.id);

      return interaction.editReply({
        content:
          `**Anti-Phishing berhasil diaktifkan!**\n` +
          `Channel jebakan: ${channel}\n` +
          `Total akun yang pernah di-ban: **${
            existingConfig?.total_bans ?? 0
          }**`,
      });
    } catch (error) {
      console.error("[KaiWorks Anti-Phishing] Setup error:", error);

      return interaction.editReply(
        "Gagal membuat channel Anti-Phishing. Periksa permission bot dan console."
      );
    }
  },
};
