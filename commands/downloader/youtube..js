import {SlashCommandBuilder, MessageFlags, AttachmentBuilder} from "discord.js";

import {
  downloadYouTube,
  checkYouTubeCooldown,
  setYouTubeCooldown,
} from "../../services/downloader/youtubeService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("youtube")
    .setDescription("Download video atau audio dari YouTube.")

    .addStringOption((option) =>
      option
        .setName("url")
        .setDescription("Link video YouTube.")
        .setRequired(true)
    )

    .addStringOption((option) =>
      option
        .setName("format")
        .setDescription("Pilih format download.")
        .setRequired(true)
        .addChoices(
          {
            name: "MP4 - Video",
            value: "mp4",
          },
          {
            name: "MP3 - Audio",
            value: "mp3",
          }
        )
    )

    .addStringOption((option) =>
      option
        .setName("quality")
        .setDescription("Resolusi video (hanya berlaku untuk MP4).")
        .setRequired(false)
        .addChoices(
          {
            name: "Best Available",
            value: "best",
          },
          {
            name: "1080p",
            value: "1080p",
          },
          {
            name: "720p",
            value: "720p",
          },
          {
            name: "480p",
            value: "480p",
          },
          {
            name: "360p",
            value: "360p",
          }
        )
    ),

  async execute(interaction) {
    const url = interaction.options.getString("url");
    const format = interaction.options.getString("format");

    const quality = interaction.options.getString("quality") || "best";

    const cooldown = checkYouTubeCooldown(
      interaction.guildId,
      interaction.user.id
    );

    if (cooldown.onCooldown) {
      return interaction.reply({
        content: `Tunggu **${cooldown.remaining} detik** sebelum menggunakan downloader lagi.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    let download = null;

    try {
      setYouTubeCooldown(interaction.guildId, interaction.user.id);

      await interaction.editReply({
        content:
          format === "mp3"
            ? "⏳ **Sedang mengunduh dan mengonversi audio YouTube ke MP3...**"
            : `⏳ **Sedang mengunduh video YouTube (${quality})...**`,
      });

      const maxUploadSize = Math.max(
        0,
        interaction.attachmentSizeLimit - 1024 * 1024
      );

      if (maxUploadSize <= 0) {
        throw new Error("Batas upload Discord terlalu kecil.");
      }

      download = await downloadYouTube(url, format, quality, maxUploadSize);

      const file = download.files[0];

      const attachment = new AttachmentBuilder(file.filePath, {
        name:
          format === "mp3" ? "KaiWorks-YouTube.mp3" : "KaiWorks-YouTube.mp4",
      });

      const content =
        format === "mp3"
          ? [
              "✅ **YouTube berhasil diunduh!**",
              `🎵 Judul: **${download.title}**`,
              "🎧 Format: **MP3**",
            ].join("\n")
          : [
              "✅ **YouTube berhasil diunduh!**",
              `🎬 Judul: **${download.title}**`,
              `📺 Resolusi yang diminta: **${quality}**`,
              "📁 Format: **MP4**",
            ].join("\n");

      await interaction.editReply({
        content,
        files: [attachment],
        allowedMentions: {
          parse: [],
        },
      });
    } catch (error) {
      console.error("[KaiWorks YouTube] Download error:", error);

      let message =
        error?.message || "Terjadi kesalahan ketika mengunduh YouTube.";

      if (["ECONNRESET", "ETIMEDOUT"].includes(error?.code)) {
        message = "Koneksi ke layanan YouTube terputus. Silakan coba lagi.";
      }

      if (error?.code === "ENOENT") {
        message = "File hasil download tidak ditemukan.";
      }

      if (message.length > 1200) {
        message = "Terjadi kesalahan ketika memproses video YouTube.";
      }

      await interaction
        .editReply({
          content: `❌ **YouTube Downloader gagal!**\n${message}`,
          files: [],
        })
        .catch(() => {});
    } finally {
      if (download?.cleanup) {
        await download.cleanup().catch((error) => {
          console.error("[KaiWorks YouTube] Cleanup error:", error);
        });
      }
    }
  },
};
