import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {startFishing, completeFishing} from "../../services/fishingService.js";
import {FISHING_CONFIG} from "../../config/fishing.js";

export default {
  data: new SlashCommandBuilder()
    .setName("mancing")
    .setDescription("Memancing untuk mendapatkan item dan ikan."),

  async execute(interaction) {
    // 1. Periksa cooldown SEBELUM mengirim pesan memancing.
    try {
      startFishing(interaction.user.id);
    } catch (error) {
      if (error.message === "FISHING_COOLDOWN") {
        const remaining = error.remainingSeconds;

        // Pesan cooldown hanya terlihat oleh pemain.
        return interaction.reply({
          content: `:hourglass_flowing_sand: Kamu harus menunggu **${remaining} detik** sebelum memancing kembali.`,
          ephemeral: true,
        });
      }

      console.error("[Fishing Start Error]", error);

      return interaction.reply({
        content: "❌ Terjadi kesalahan saat memulai memancing.",
        ephemeral: true,
      });
    }

    // 2. Kirim pesan publik jika cooldown sudah lolos.
    await interaction.reply({
      content:
        "🎣 **Sedang memancing...**\nKamu sedang menunggu ikan memakan umpan.",
    });

    try {
      // 3. Animasi memancing selama 3 detik.
      await new Promise((resolve) => setTimeout(resolve, 1500));

      await interaction.editReply({
        content: "🐟 **Kail bergerak! Menarik pancingan...**",
      });

      await new Promise((resolve) => setTimeout(resolve, 1500));

      // 4. Ambil hasil tangkapan.
      const result = completeFishing(interaction.user.id);
      const {item, quantity} = result;

      const embed = new EmbedBuilder()
        .setColor(0x38bdf8)
        .setTitle("🎣 KaiWorks Fishing")
        .setDescription(
          `Kamu melempar kail dan berhasil mendapatkan **${item.name}**!`
        )
        .addFields(
          {
            name: "Hasil Tangkapan",
            value: `${item.emoji} **${item.name}**`,
            inline: true,
          },
          {
            name: "Rarity",
            value: item.rarity,
            inline: true,
          },
          {
            name: "Harga Jual",
            value: `${item.price} Coins`,
            inline: true,
          },
          {
            name: "Inventory",
            value: `${item.name} ×${quantity}`,
            inline: true,
          },
          {
            name: "Cooldown",
            value: `${FISHING_CONFIG.COOLDOWN_SECONDS} detik`,
            inline: true,
          }
        )
        .setFooter({
          text: "KaiWorks Economy System",
        })
        .setTimestamp();

      // 5. Edit pesan publik menjadi hasil tangkapan.
      await interaction.editReply({
        content: null,
        embeds: [embed],
      });
    } catch (error) {
      console.error("[Fishing Error]", error);

      return interaction.editReply({
        content: "❌ Terjadi kesalahan saat memproses hasil pancingan.",
        embeds: [],
      });
    }
  },
};
