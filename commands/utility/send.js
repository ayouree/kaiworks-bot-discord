import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
} from "discord.js";

export default {
  data: new SlashCommandBuilder()
    .setName("send")
    .setDescription("Mengirim pesan ke channel tertentu.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Channel tujuan pesan.")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("text")
        .setDescription("Isi pesan yang ingin dikirim.")
        .setMaxLength(2000)
        .setRequired(true)
    )
    .addAttachmentOption((option) =>
      option
        .setName("attachment")
        .setDescription("Lampiran gambar atau file (opsional).")
        .setRequired(false)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel("channel");
    const message = interaction.options.getString("text");
    const attachment = interaction.options.getAttachment("attachment");

    const botPermissions = channel.permissionsFor(interaction.guild.members.me);

    if (
      !botPermissions?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.AttachFiles,
      ])
    ) {
      // AttachFiles hanya diperlukan jika pengguna menyertakan attachment.
      if (
        !botPermissions?.has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
        ]) ||
        (attachment && !botPermissions.has(PermissionFlagsBits.AttachFiles))
      ) {
        return interaction.reply({
          content:
            "❌ Bot tidak memiliki permission yang diperlukan di channel tersebut.",
          ephemeral: true,
        });
      }
    }

    try {
      await channel.send({
        content: message,
        files: attachment ? [attachment.url] : [],
        allowedMentions: {
          parse: [],
        },
      });

      return interaction.reply({
        content: `✅ Pesan berhasil dikirim ke ${channel}.`,
        ephemeral: true,
      });
    } catch (error) {
      console.error("[Send Command Error]", error);

      return interaction.reply({
        content: "❌ Gagal mengirim pesan. Periksa permission dan ukuran file.",
        ephemeral: true,
      });
    }
  },
};
