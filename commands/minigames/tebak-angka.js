import {SlashCommandBuilder, EmbedBuilder} from "discord.js";
import {randomInt} from "node:crypto";

import {GAME_CONFIG} from "../../config/economy.js";
import {createGame, settleGame} from "../../services/gameService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("tebak-angka")
    .setDescription("Tebak angka 1–5! Tepat = 4x taruhan, selisih 1 = seri.")
    .addIntegerOption((option) =>
      option
        .setName("angka")
        .setDescription("Angka tebakanmu (1 sampai 5).")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(5)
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

    const guess = interaction.options.getInteger("angka", true);
    const stake = interaction.options.getInteger("amount", true);

    let game;

    try {
      game = createGame(interaction.user.id, "tebak_angka", stake);
    } catch (error) {
      if (error.message === "INSUFFICIENT_BALANCE") {
        return interaction.reply({
          content: "❌ Saldo kamu tidak mencukupi untuk taruhan ini.",
          ephemeral: true,
        });
      }

      console.error("[Tebak Angka Create Error]", error);

      return interaction.reply({
        content: "❌ Gagal memulai permainan.",
        ephemeral: true,
      });
    }

    try {
      await interaction.deferReply();

      const secret = randomInt(1, 6);
      const diff = Math.abs(guess - secret);

      let outcome = "loss";
      let payout = 0;
      let headline = "💀 **TEBAKAN MELESET!**";
      let color = 0xed4245;

      if (diff === 0) {
        outcome = "win";
        payout = stake * 4;
        headline = "🎉 **TEBAKAN TEPAT! Menang 4x!**";
        color = 0x57f287;
      } else if (diff === 1) {
        outcome = "draw";
        payout = stake;
        headline = "🤝 **NYARIS! Selisih 1, taruhan dikembalikan.**";
        color = 0xfaa61a;
      }

      const settlement = settleGame(game.gameId, outcome, payout);

      // Animasi reveal bertahap.
      const step1Embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle("🔢 Tebak Angka (1–5)")
        .setDescription(
          `🎯 **${interaction.user.username}** menebak angka **${guess}**\n` +
            `🎲 **KaiWorks Bot** sedang memilih angka rahasia...`
        );

      await interaction.editReply({
        embeds: [step1Embed],
      });

      await new Promise((resolve) => setTimeout(resolve, 2000));

      const step2Embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle("🔢 Tebak Angka (1–5)")
        .setDescription(
          `🎯 **${interaction.user.username}** menebak angka **${guess}**\n` +
            `🎲 Angka **KaiWorks Bot** adalah **${secret}**!`
        );

      await interaction.editReply({
        embeds: [step2Embed],
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle("🔢 Tebak Angka (1–5)")
        .setDescription(
          `${headline}\n\n` +
            `🎯 Tebakan kamu: **${guess}**\n` +
            `🎲 Angka bot: **${secret}**`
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
          text: `Game ID: ${game.gameId} • Tepat: 4x | Selisih 1: Refund`,
        })
        .setTimestamp();

      await interaction.editReply({
        embeds: [embed],
      });
    } catch (error) {
      console.error("[Tebak Angka Error]", error);

      try {
        settleGame(game.gameId, "draw");
      } catch (settlementError) {
        if (settlementError.message !== "GAME_ALREADY_SETTLED") {
          console.error("[Tebak Angka Settlement Error]", settlementError);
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
