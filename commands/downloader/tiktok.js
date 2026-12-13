import {SlashCommandBuilder, MessageFlags, AttachmentBuilder} from "discord.js";

import {
  downloadTikTok,
  checkTikTokCooldown,
  setTikTokCooldown,
} from "../../services/downloader/tiktokService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("tiktok")
    .setDescription("Download video atau slideshow dari TikTok.")
    .addStringOption((option) =>
      option
        .setName("url")
        .setDescription("Link video atau slideshow TikTok.")
        .setRequired(true)
    ),

  async execute(interaction) {
    const url = interaction.options.getString("url");

    const cooldown = checkTikTokCooldown(
      interaction.guildId,
      interaction.user.id
    );

    if (cooldown.onCooldown) {
      return interaction.reply({
        content: `⏳ Kamu harus menunggu **${cooldown.remaining} detik** sebelum menggunakan downloader lagi.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    let download = null;

    try {
      // Mulai cooldown setelah permintaan diterima.
      setTikTokCooldown(interaction.guildId, interaction.user.id);

      await interaction.editReply({
        content: "⏳ **KaiWorks sedang memproses link TikTok...**",
      });

      // Sisakan ruang agar ukuran upload tidak tepat menyentuh batas.
      const maxUploadSize = Math.max(
        0,
        interaction.attachmentSizeLimit - 1024 * 1024
      );

      if (maxUploadSize <= 0) {
        throw new Error(
          "Batas upload Discord terlalu kecil untuk mengirim file."
        );
      }

      download = await downloadTikTok(url, maxUploadSize);

      const attachments = download.files.map((file, index) => {
        const extension = file.filePath.split(".").pop().toLowerCase();

        const filename =
          download.type === "video"
            ? "KaiWorks-TikTok.mp4"
            : `KaiWorks-TikTok-${index + 1}.${extension}`;

        return new AttachmentBuilder(file.filePath, {
          name: filename,
        });
      });

      let content;

      if (download.type === "photo") {
        content =
          "✅ Slideshow TikTok berhasil diunduh!\n" +
          `📸 Foto berhasil disiapkan: ${attachments.length}`;

        if (download.omittedFiles > 0) {
          content += `\n⚠️ ${download.omittedFiles} foto tidak dikirim karena batas jumlah atau ukuran attachment.`;
        }
      } else {
        content =
          "```✅ Video TikTok berhasil diunduh!\n" +
          "🎬 Format: MP4\n" +
          "📥 Kualitas: versi terbaik yang tersedia dari sumber.```";
      }

      await interaction.editReply({
        content,
        files: attachments,
      });
    } catch (error) {
      console.error("[KaiWorks TikTok] Download error:", error);

      let errorMessage =
        error?.message || "Terjadi kesalahan yang tidak diketahui.";

      if (error?.code === "ECONNRESET" || error?.code === "ETIMEDOUT") {
        errorMessage = "Koneksi ke layanan TikTok terputus. Silakan coba lagi.";
      }

      if (error?.code === "ENOENT") {
        errorMessage =
          "File hasil download tidak ditemukan. Silakan coba lagi.";
      }

      if (errorMessage.length > 1200) {
        errorMessage = "Terjadi kesalahan ketika memproses link TikTok.";
      }

      await interaction
        .editReply({
          content: `❌ **Download gagal!**\n${errorMessage}`,
          files: [],
        })
        .catch((replyError) => {
          console.error("[KaiWorks TikTok] Reply error:", replyError);
        });
    } finally {
      if (download?.cleanup) {
        await download.cleanup().catch((cleanupError) => {
          console.error("[KaiWorks TikTok] Cleanup error:", cleanupError);
        });
      }
    }
  },
};
