import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";

import {randomInt} from "node:crypto";

import {GAME_CONFIG} from "../../config/economy.js";
import {createGame, settleGame} from "../../services/gameService.js";

const CHOICES = {
  rock: {
    name: "Batu",
    emoji: "✊",
  },
  paper: {
    name: "Kertas",
    emoji: "✋",
  },
  scissors: {
    name: "Gunting",
    emoji: "✌️",
  },
};

function getWinner(player, bot) {
  if (player === bot) return "draw";

  const wins = {
    rock: "scissors",
    paper: "rock",
    scissors: "paper",
  };

  return wins[player] === bot ? "win" : "loss";
}

export default {
  data: new SlashCommandBuilder()
    .setName("bgk")
    .setDescription("Bermain Batu Gunting Kertas melawan KaiWorks.")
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
      game = createGame(interaction.user.id, "bgk", stake);
    } catch (error) {
      if (error.message === "INSUFFICIENT_BALANCE") {
        return interaction.reply({
          content: "❌ Saldo kamu tidak mencukupi untuk taruhan ini.",
          ephemeral: true,
        });
      }

      console.error("[BGK Create Error]", error);

      return interaction.reply({
        content: "❌ Gagal memulai permainan.",
        ephemeral: true,
      });
    }

    const prefix = `bgk:${game.gameId}`;

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${prefix}:rock`)
        .setLabel("Batu")
        .setEmoji("✊")
        .setStyle(ButtonStyle.Primary),

      new ButtonBuilder()
        .setCustomId(`${prefix}:paper`)
        .setLabel("Kertas")
        .setEmoji("✋")
        .setStyle(ButtonStyle.Primary),

      new ButtonBuilder()
        .setCustomId(`${prefix}:scissors`)
        .setLabel("Gunting")
        .setEmoji("✌️")
        .setStyle(ButtonStyle.Primary)
    );

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("✊ Batu Gunting Kertas")
      .setDescription(
        `**${interaction.user.username}**, pilih senjatamu!\n\n` +
          `🎮 Lawan: **KaiWorks Bot**\n` +
          `🪙 Taruhan: **${stake.toLocaleString("id-ID")} Coins**\n` +
          `⏳ Waktu memilih: **30 detik**`
      )
      .setFooter({
        text: `Game ID: ${game.gameId}`,
      });

    try {
      await interaction.deferReply();

      const message = await interaction.editReply({
        embeds: [embed],
        components: [row],
      });

      let selectedChoice = null;

      const collector = message.createMessageComponentCollector({
        time: GAME_CONFIG.CHOICE_TIMEOUT_MS,
      });

      const result = await new Promise((resolve) => {
        collector.on("collect", async (component) => {
          if (!component.customId.startsWith(prefix)) return;

          if (component.user.id !== interaction.user.id) {
            await component.reply({
              content: "❌ Tombol ini bukan milik permainan kamu.",
              ephemeral: true,
            });

            return;
          }

          selectedChoice = component.customId.split(":")[2];

          await component.deferUpdate();

          collector.stop("selected");
        });

        collector.on("end", () => {
          resolve(selectedChoice);
        });
      });

      if (!result) {
        const settlement = settleGame(game.gameId, "draw");

        const timeoutEmbed = new EmbedBuilder()
          .setColor(0xfaa61a)
          .setTitle("⏰ Waktu Habis!")
          .setDescription(
            "Kamu tidak memilih sebelum waktu habis.\n\n" +
              `🪙 **${settlement.stake} Coins** telah dikembalikan.`
          )
          .addFields({
            name: "Current Balance",
            value: `${settlement.balance.toLocaleString("id-ID")} Coins`,
          });

        return interaction.editReply({
          embeds: [timeoutEmbed],
          components: [],
        });
      }

      const botChoice = Object.keys(CHOICES)[randomInt(0, 3)];

      const outcome = getWinner(result, botChoice);

      const settlement = settleGame(game.gameId, outcome);

      // Animasi reveal bertahap.
      const step1Embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle("✊ Batu Gunting Kertas")
        .setDescription(
          `👤 **${interaction.user.username}** memilih ${CHOICES[result].emoji} **${CHOICES[result].name}**\n` +
            `🤖 **KaiWorks Bot** sedang memilih...`
        );

      await interaction.editReply({
        embeds: [step1Embed],
        components: [],
      });

      await new Promise((resolve) => setTimeout(resolve, 2000));

      const step2Embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle("✊ Batu Gunting Kertas")
        .setDescription(
          `👤 **${interaction.user.username}** memilih ${CHOICES[result].emoji} **${CHOICES[result].name}**\n` +
            `🤖 **KaiWorks Bot** memilih ${CHOICES[botChoice].emoji} **${CHOICES[botChoice].name}**`
        );

      await interaction.editReply({
        embeds: [step2Embed],
        components: [],
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const resultText = {
        win: "🎉 **KAMU MENANG!**",
        loss: "💀 **KAMU KALAH!**",
        draw: "🤝 **HASIL SERI!**",
      };

      const color = {
        win: 0x57f287,
        loss: 0xed4245,
        draw: 0xfaa61a,
      };

      const resultEmbed = new EmbedBuilder()
        .setColor(color[outcome])
        .setTitle("✊ Batu Gunting Kertas")
        .setDescription(
          `${resultText[outcome]}\n\n` +
            `👤 **${interaction.user.username}**\n` +
            `${CHOICES[result].emoji} ${CHOICES[result].name}\n\n` +
            `🤖 **KaiWorks Bot**\n` +
            `${CHOICES[botChoice].emoji} ${CHOICES[botChoice].name}`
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
        embeds: [resultEmbed],
        components: [],
      });
    } catch (error) {
      console.error("[BGK Error]", error);

      // Jika permainan belum diselesaikan, kembalikan taruhan.
      try {
        settleGame(game.gameId, "draw");
      } catch (settlementError) {
        if (settlementError.message !== "GAME_ALREADY_SETTLED") {
          console.error("[BGK Settlement Error]", settlementError);
        }
      }

      const payload = {
        content:
          "❌ Terjadi kesalahan. Jika permainan belum selesai, taruhan akan dikembalikan.",
        embeds: [],
        components: [],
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
