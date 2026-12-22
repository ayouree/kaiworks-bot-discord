import {SlashCommandBuilder, EmbedBuilder} from "discord.js";
import {randomInt} from "node:crypto";

import {GAME_CONFIG} from "../../config/economy.js";
import {createGame, settleGame} from "../../services/gameService.js";

const SYMBOLS = [
  {emoji: "🍒", name: "Ceri", weight: 35, tripleMultiplier: 3},
  {emoji: "🍋", name: "Lemon", weight: 28, tripleMultiplier: 4},
  {emoji: "🍇", name: "Anggur", weight: 20, tripleMultiplier: 6},
  {emoji: "💎", name: "Berlian", weight: 12, tripleMultiplier: 10},
  {emoji: "7️⃣", name: "Jackpot 7", weight: 5, tripleMultiplier: 20},
];

const TOTAL_WEIGHT = SYMBOLS.reduce((sum, s) => sum + s.weight, 0);

function spinReel() {
  let roll = randomInt(0, TOTAL_WEIGHT);

  for (const symbol of SYMBOLS) {
    roll -= symbol.weight;

    if (roll < 0) {
      return symbol;
    }
  }

  return SYMBOLS[0];
}

function evaluateSpin(reels, stake) {
  const [a, b, c] = reels;

  // 3 simbol sama
  if (a.emoji === b.emoji && b.emoji === c.emoji) {
    return {
      outcome: "win",
      multiplier: `${a.tripleMultiplier}x`,
      payout: stake * a.tripleMultiplier,
      label: `🎉 **JACKPOT! 3× ${a.name} (${a.tripleMultiplier}x)!**`,
      color: 0x57f287,
    };
  }

  // 2 simbol sama
  if (a.emoji === b.emoji || b.emoji === c.emoji || a.emoji === c.emoji) {
    const payout = Math.floor(stake * 1.5);
    const outcome = payout > stake ? "win" : "draw";

    return {
      outcome,
      multiplier: "1.5x",
      payout,
      label:
        outcome === "win"
          ? "✨ **2 Simbol Sama! Menang 1.5x!**"
          : "🤝 **2 Simbol Sama! Taruhan kembali.**",
      color: outcome === "win" ? 0x38bdf8 : 0xfaa61a,
    };
  }

  return {
    outcome: "loss",
    multiplier: "0x",
    payout: 0,
    label: "💀 **Belum beruntung, coba lagi!**",
    color: 0xed4245,
  };
}

export default {
  data: new SlashCommandBuilder()
    .setName("slot")
    .setDescription("Main mesin slot dan menangkan hingga 20x taruhan!")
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

    const stake = interaction.options.getInteger("amount", true);

    let game;

    try {
      game = createGame(interaction.user.id, "slot", stake);
    } catch (error) {
      if (error.message === "INSUFFICIENT_BALANCE") {
        return interaction.reply({
          content: "❌ Saldo kamu tidak mencukupi untuk taruhan ini.",
          ephemeral: true,
        });
      }

      console.error("[Slot Create Error]", error);

      return interaction.reply({
        content: "❌ Gagal memulai permainan.",
        ephemeral: true,
      });
    }

    try {
      const reels = [spinReel(), spinReel(), spinReel()];
      const evaluation = evaluateSpin(reels, stake);

      const settlement = settleGame(
        game.gameId,
        evaluation.outcome,
        evaluation.payout
      );

      // Animasi buka reel satu per satu.
      await interaction.reply({
        content: "🎰 **Memutar mesin slot...**\n**「 ❓  |  ❓  |  ❓ 」**",
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      await interaction.editReply({
        content: `🎰 **Memutar mesin slot...**\n**「 ${reels[0].emoji}  |  ❓  |  ❓ 」**`,
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      await interaction.editReply({
        content: `🎰 **Memutar mesin slot...**\n**「 ${reels[0].emoji}  |  ${reels[1].emoji}  |  ❓ 」**`,
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const reelDisplay = `**「 ${reels.map((r) => r.emoji).join("  |  ")} 」**`;

      const embed = new EmbedBuilder()
        .setColor(evaluation.color)
        .setTitle("🎰 KaiWorks Slot Machine")
        .setDescription(`${reelDisplay}\n\n${evaluation.label}`)
        .addFields(
          {
            name: "Taruhan",
            value: `${stake.toLocaleString("id-ID")} Coins`,
            inline: true,
          },
          {
            name: "Multiplier",
            value: evaluation.multiplier,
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
          text: `Game ID: ${game.gameId} • 2x sama: 1.5x | 3x: 3x–20x`,
        })
        .setTimestamp();

      await interaction.editReply({
        content: null,
        embeds: [embed],
      });
    } catch (error) {
      console.error("[Slot Error]", error);

      try {
        settleGame(game.gameId, "draw");
      } catch (settlementError) {
        if (settlementError.message !== "GAME_ALREADY_SETTLED") {
          console.error("[Slot Settlement Error]", settlementError);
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
