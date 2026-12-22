import {SlashCommandBuilder, EmbedBuilder} from "discord.js";
import {randomInt} from "node:crypto";

import {GAME_CONFIG} from "../../config/economy.js";
import {createGame, settleGame} from "../../services/gameService.js";

const SIDES = {
  angka: {
    name: "Angka",
    emoji: "🪙",
  },
  gambar: {
    name: "Gambar",
    emoji: "🦅",
  },
};

export default {
  data: new SlashCommandBuilder()
    .setName("coinflip")
    .setDescription("Lempar koin dan tebak Angka atau Gambar.")
    .addStringOption((option) =>
      option
        .setName("pilihan")
        .setDescription("Pilih sisi koin.")
        .setRequired(true)
        .addChoices(
          {name: "Angka", value: "angka"},
          {name: "Gambar", value: "gambar"}
        )
    )
    .addIntegerOption((option) =>
      option
        .setName("amount")
        .setDescription("Jumlah taruhan Coins.")
        .setRequired(true)
        .setMinValue(GAME_CONFIG.MIN_BET)
        .setMaxValue(GAME_CONFIG.MAX_BET)
    ),

  async execute(interaction) {
    if (interaction.user.bot) return;

    const choice = interaction.options.getString("pilihan", true);
    const stake = interaction.options.getInteger("amount", true);

    let game;

    try {
      game = createGame(interaction.user.id, "coinflip", stake);
    } catch (error) {
      if (error.message === "INSUFFICIENT_BALANCE") {
        return interaction.reply({
          content: "❌ Saldo kamu tidak mencukupi untuk taruhan ini.",
          ephemeral: true,
        });
      }

      console.error("[Coinflip Create Error]", error);

      return interaction.reply({
        content: "❌ Gagal memulai permainan.",
        ephemeral: true,
      });
    }

    try {
      await interaction.reply({
        content: `🪙 **${interaction.user.username}** memilih ${SIDES[choice].emoji} **${SIDES[choice].name}**...\nMelempar koin ke udara...`,
      });

      await new Promise((resolve) => setTimeout(resolve, 2000));

      const keys = Object.keys(SIDES);
      const resultSide = keys[randomInt(0, keys.length)];
      const outcome = choice === resultSide ? "win" : "loss";

      const settlement = settleGame(game.gameId, outcome);

      await interaction.editReply({
        content:
          `🪙 **${interaction.user.username}** memilih ${SIDES[choice].emoji} **${SIDES[choice].name}**\n` +
          `✨ Koin mendarat di: ${SIDES[resultSide].emoji} **${SIDES[resultSide].name}**!`,
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const embed = new EmbedBuilder()
        .setColor(outcome === "win" ? 0x57f287 : 0xed4245)
        .setTitle("🪙 Coinflip")
        .setDescription(
          `${outcome === "win" ? "🎉 **KAMU MENANG!**" : "💀 **KAMU KALAH!**"}\n\n` +
            `Pilihan kamu: ${SIDES[choice].emoji} **${SIDES[choice].name}**\n` +
            `Hasil koin: ${SIDES[resultSide].emoji} **${SIDES[resultSide].name}**`
        )
        .addFields(
          {
            name: "Taruhan",
            value: `${stake.toLocaleString("id-ID")} Coins`,
            inline: true,
          },
          {
            name: "Payout",
            value: `${settlement.payout.toLocaleString("id-ID")} Coins`,
            inline: true,
          },
          {
            name: "Current Balance",
            value: `${settlement.balance.toLocaleString("id-ID")} Coins`,
          }
        )
        .setFooter({
          text: `Game ID: ${game.gameId}`,
        })
        .setTimestamp();

      await interaction.editReply({
        content: null,
        embeds: [embed],
      });
    } catch (error) {
      console.error("[Coinflip Error]", error);

      try {
        settleGame(game.gameId, "draw");
      } catch (settlementError) {
        if (settlementError.message !== "GAME_ALREADY_SETTLED") {
          console.error("[Coinflip Settlement Error]", settlementError);
        }
      }

      const payload = {
        content:
          "❌ Terjadi kesalahan. Jika permainan belum selesai, taruhan akan dikembalikan.",
        embeds: [],
      };

      if (interaction.deferred || interaction.replied) {
        await interaction.editReply(payload).catch(() => {});
      } else {
        await interaction
          .reply({...payload, ephemeral: true})
          .catch(() => {});
      }
    }
  },
};
