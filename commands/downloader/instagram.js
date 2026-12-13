import {SlashCommandBuilder, MessageFlags, AttachmentBuilder} from "discord.js";

import {
  downloadInstagram,
  checkInstagramCooldown,
  setInstagramCooldown,
} from "../../services/downloader/instagramService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("instagram")
    .setDescription("Download Reel, video, atau foto Instagram.")
    .addStringOption((option) =>
      option
        .setName("url")
        .setDescription("Link postingan Instagram.")
        .setRequired(true)
    ),

  async execute(interaction) {
    const url = interaction.options.getString("url");

    const cooldown = checkInstagramCooldown(
      interaction.guildId,
      interaction.user.id
    );

    if (cooldown.onCooldown) {
      return interaction.reply({
        content: `⏳ Tunggu **${cooldown.remaining} detik** sebelum menggunakan Instagram Downloader lagi.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    let download = null;

    try {
      setInstagramCooldown(interaction.guildId, interaction.user.id);

      await interaction.editReply({
        content: "⏳ **Sedang mengunduh konten Instagram...**",
      });

      const maxUploadSize = Math.max(
        0,
        interaction.attachmentSizeLimit - 1024 * 1024
      );

      if (maxUploadSize <= 0) {
        throw new Error("Batas upload Discord terlalu kecil.");
      }

      download = await downloadInstagram(url, maxUploadSize);

      const attachments = download.files.map((file, index) => {
        const extension = file.filePath.split(".").pop().toLowerCase();

        const filename =
          download.type === "video"
            ? "KaiWorks-Instagram.mp4"
            : `KaiWorks-Instagram-${index + 1}.${extension}`;

        return new AttachmentBuilder(file.filePath, {
          name: filename,
        });
      });

      let content;

      if (download.type === "photo") {
        content =
          "✅ **Instagram Carousel berhasil diunduh!**\n" +
          `📸 Foto dikirim: **${attachments.length}**`;

        if (download.omittedFiles > 0) {
          content += `\n⚠️ ${download.omittedFiles} foto tidak dikirim karena batas attachment atau ukuran file.`;
        }
      } else {
        content = "✅ **Instagram berhasil diunduh!**\n" + "🎬 Format: MP4";
      }

      await interaction.editReply({
        content,
        files: attachments,
      });
    } catch (error) {
      console.error("[KaiWorks Instagram] Error:", error);

      let message =
        error?.message || "Terjadi kesalahan ketika mengunduh Instagram.";

      if (["ECONNRESET", "ETIMEDOUT"].includes(error?.code)) {
        message = "Koneksi terputus. Silakan coba lagi.";
      }

      if (message.length > 1200) {
        message = "Gagal memproses link Instagram.";
      }

      await interaction
        .editReply({
          content: `❌ **Instagram Downloader gagal!**\n${message}`,
          files: [],
        })
        .catch(() => {});
    } finally {
      if (download?.cleanup) {
        await download.cleanup().catch(console.error);
      }
    }
  },
};
