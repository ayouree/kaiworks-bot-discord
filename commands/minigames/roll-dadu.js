import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {randomInt} from "node:crypto";

import {GAME_CONFIG} from "../../config/economy.js";

import {createGame, settleGame} from "../../services/gameService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("roll-dadu")
    .setDescription("Roll dadu melawan KaiWorks Bot.")
    .addIntegerOption((option) =>
      option
        .setName("amount")
        .setDescription("Jumlah taruhan Coins.")
        .setRequired(true)
        .setMinValue(GAME_CONFIG.MIN_BET)
        .setMaxValue(GAME_CONFIG.MAX_BET)
    ),

  async execute(interaction) {
    const stake = interaction.options.getInteger("amount");

    if (interaction.user.bot) return;

    let game;

    try {
      game = createGame(interaction.user.id, "dice", stake);
    } catch (error) {
      if (error.message === "INSUFFICIENT_BALANCE") {
        return interaction.reply({
          content: "❌ Saldo kamu tidak mencukupi untuk taruhan ini.",
          ephemeral: true,
        });
      }

      console.error("[Dice Create Error]", error);

      return interaction.reply({
        content: "❌ Gagal memulai permainan.",
        ephemeral: true,
      });
    }

    try {
      await interaction.deferReply();

      // Angka acak 1 sampai 6.
      const playerDice = randomInt(1, 7);
      const botDice = randomInt(1, 7);

      let outcome = "draw";

      if (playerDice > botDice) {
        outcome = "win";
      } else if (playerDice < botDice) {
        outcome = "loss";
      }

      const settlement = settleGame(game.gameId, outcome);

      const diceEmoji = {
        1: "⚀",
        2: "⚁",
        3: "⚂",
        4: "⚃",
        5: "⚄",
        6: "⚅",
      };

      // Animasi reveal bertahap.
      await interaction.editReply({
        content: "🎲 **Mengocok dadu...**",
        embeds: [],
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const step1Embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle("🎲 Roll Dadu")
        .setDescription(
          `👤 **${interaction.user.username}** melempar ${diceEmoji[playerDice]} **${playerDice}**\n` +
            `🤖 **KaiWorks Bot** sedang melempar dadu...`
        );

      await interaction.editReply({
        content: null,
        embeds: [step1Embed],
      });

      await new Promise((resolve) => setTimeout(resolve, 2000));

      const step2Embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle("🎲 Roll Dadu")
        .setDescription(
          `👤 **${interaction.user.username}** melempar ${diceEmoji[playerDice]} **${playerDice}**\n` +
            `🤖 **KaiWorks Bot** melempar ${diceEmoji[botDice]} **${botDice}**`
        );

      await interaction.editReply({
        embeds: [step2Embed],
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const resultText = {
        win: "🎉 KAMU MENANG!",
        loss: "💀 KAMU KALAH!",
        draw: "🤝 HASIL SERI!",
      };

      const color = {
        win: 0x57f287,
        loss: 0xed4245,
        draw: 0xfaa61a,
      };

      const embed = new EmbedBuilder()
        .setColor(color[outcome])
        .setTitle("🎲 Roll Dadu")
        .setDescription(
          `**${resultText[outcome]}**\n\n` +
            `👤 **${interaction.user.username}**\n` +
            `${diceEmoji[playerDice]} **${playerDice}**\n\n` +
            `🤖 **KaiWorks Bot**\n` +
            `${diceEmoji[botDice]} **${botDice}**`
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
        embeds: [embed],
      });
    } catch (error) {
      console.error("[Dice Error]", error);

      try {
        settleGame(game.gameId, "draw");
      } catch (settlementError) {
        if (settlementError.message !== "GAME_ALREADY_SETTLED") {
          console.error("[Dice Settlement Error]", settlementError);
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
          .reply({
            ...payload,
            ephemeral: true,
          })
          .catch(() => {});
      }
    }
  },
};
