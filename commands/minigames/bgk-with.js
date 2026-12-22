import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";

import {GAME_CONFIG, MULTIPLAYER_CONFIG} from "../../config/economy.js";

import {
  createChallenge,
  acceptChallenge,
  declineChallenge,
  submitChoice,
  settleMultiplayerGame,
  cancelMultiplayerGame,
} from "../../services/multiplayerGameService.js";

const choices = {
  rock: {name: "Batu", emoji: "✊"},
  paper: {name: "Kertas", emoji: "✋"},
  scissors: {name: "Gunting", emoji: "✌️"},
};

function getWinner(a, b) {
  if (a === b) return "draw";

  const wins = {
    rock: "scissors",
    paper: "rock",
    scissors: "paper",
  };

  return wins[a] === b ? "challenger" : "opponent";
}

export default {
  data: new SlashCommandBuilder()
    .setName("bgk-with")
    .setDescription("Tantang user bermain Batu Gunting Kertas.")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("Pemain yang ingin ditantang.")
        .setRequired(true)
    )
    .addIntegerOption((option) =>
      option
        .setName("amount")
        .setDescription("Jumlah taruhan.")
        .setRequired(true)
        .setMinValue(GAME_CONFIG.MIN_BET)
        .setMaxValue(GAME_CONFIG.MAX_BET)
    ),

  async execute(interaction) {
    const opponent = interaction.options.getUser("user");
    const stake = interaction.options.getInteger("amount");
    const challenger = interaction.user;

    if (opponent.bot || opponent.id === challenger.id) {
      return interaction.reply({
        content:
          "❌ Kamu harus menantang user lain, bukan bot atau dirimu sendiri.",
        ephemeral: true,
      });
    }

    let game;

    try {
      game = createChallenge(challenger.id, opponent.id, "bgk", stake);
    } catch (error) {
      const messages = {
        INSUFFICIENT_BALANCE: "Saldo kamu tidak mencukupi.",
        CHALLENGER_BUSY: "Kamu masih memiliki permainan aktif.",
        OPPONENT_BUSY: "Pemain tersebut sedang memiliki permainan aktif.",
      };

      return interaction.reply({
        content: `❌ ${messages[error.message] ?? "Gagal membuat tantangan."}`,
        ephemeral: true,
      });
    }

    const id = game.gameId;

    const invitation = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("⚔️ BGK Challenge!")
      .setDescription(
        `${challenger} menantang ${opponent} bermain Batu Gunting Kertas!\n\n` +
          `🪙 Taruhan masing-masing: **${stake} Coins**\n` +
          `🏆 Total pot: **${stake * 2} Coins**\n` +
          `⏳ Batas menerima: **60 detik**`
      );

    const invitationRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`mp:${id}:accept`)
        .setLabel("Accept")
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId(`mp:${id}:decline`)
        .setLabel("Decline")
        .setStyle(ButtonStyle.Danger)
    );

    await interaction.deferReply();

    const message = await interaction.editReply({
      content: `${opponent}`,
      embeds: [invitation],
      components: [invitationRow],
    });

    const invitationCollector = message.createMessageComponentCollector({
      time: MULTIPLAYER_CONFIG.CHALLENGE_TIMEOUT_MS,
      filter: (i) => i.customId.startsWith(`mp:${id}:`),
    });

    let accepted = false;
    let finished = false;

    const finishRefund = (reason) => {
      if (finished) return false;

      const refunded = cancelMultiplayerGame(id, reason);
      if (refunded) finished = true;

      return refunded;
    };

    invitationCollector.on("collect", async (button) => {
      if (button.user.id !== opponent.id) {
        return button.reply({
          content:
            "❌ Hanya pemain yang ditantang yang bisa menggunakan tombol ini.",
          ephemeral: true,
        });
      }

      if (button.customId.endsWith(":decline")) {
        finishRefund("declined");

        await button.update({
          content: "❌ Tantangan ditolak. Taruhan Player A telah dikembalikan.",
          embeds: [],
          components: [],
        });

        invitationCollector.stop("declined");
        return;
      }

      try {
        const result = acceptChallenge(id, opponent.id);

        if (result.expired) {
          finished = true;

          await button.update({
            content:
              "⏰ Tantangan sudah kedaluwarsa. Taruhan telah dikembalikan.",
            embeds: [],
            components: [],
          });

          invitationCollector.stop("expired");
          return;
        }

        accepted = true;
        await button.deferUpdate();

        invitationCollector.stop("accepted");
      } catch (error) {
        const messages = {
          INSUFFICIENT_BALANCE: "Saldo kamu tidak mencukupi.",
          OPPONENT_BUSY: "Kamu sedang memiliki permainan aktif.",
        };

        await button.reply({
          content: `❌ ${
            messages[error.message] ?? "Gagal menerima tantangan."
          }`,
          ephemeral: true,
        });
      }
    });

    invitationCollector.on("end", async (_, reason) => {
      if (!accepted && !finished) {
        finishRefund(reason === "time" ? "expired" : "cancelled");

        await interaction
          .editReply({
            content: "⏰ Tantangan berakhir. Taruhan telah dikembalikan.",
            embeds: [],
            components: [],
          })
          .catch(() => {});
      }

      if (!accepted) return;

      const gameRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`bgkm:${id}:rock`)
          .setLabel("Batu")
          .setEmoji("✊")
          .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
          .setCustomId(`bgkm:${id}:paper`)
          .setLabel("Kertas")
          .setEmoji("✋")
          .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
          .setCustomId(`bgkm:${id}:scissors`)
          .setLabel("Gunting")
          .setEmoji("✌️")
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.editReply({
        content: `${challenger} vs ${opponent}`,
        embeds: [
          new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("✊ BGK Dimulai!")
            .setDescription(
              "Kedua pemain silakan memilih.\n\n" +
                "Pilihan tidak akan terlihat oleh pemain lain."
            ),
        ],
        components: [gameRow],
      });

      const gameCollector = message.createMessageComponentCollector({
        time: MULTIPLAYER_CONFIG.GAME_TIMEOUT_MS,
        filter: (i) => i.customId.startsWith(`bgkm:${id}:`),
      });

      gameCollector.on("collect", async (button) => {
        const player = button.user.id;

        if (![challenger.id, opponent.id].includes(player)) {
          return button.reply({
            content: "❌ Kamu bukan peserta permainan ini.",
            ephemeral: true,
          });
        }

        const choice = button.customId.split(":")[2];

        try {
          const current = submitChoice(id, player, choice);

          await button.deferUpdate();

          if (!current.challenger_choice || !current.opponent_choice) {
            return;
          }

          const outcome = getWinner(
            current.challenger_choice,
            current.opponent_choice
          );

          const result = settleMultiplayerGame(id, outcome);
          finished = true;

          gameCollector.stop("completed");

          // Animasi reveal bertahap.
          const step1Embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("✊ Batu Gunting Kertas")
            .setDescription(
              `👤 **${challenger.username}** memilih ${choices[current.challenger_choice].emoji} **${choices[current.challenger_choice].name}**\n` +
                `👤 **${opponent.username}** sedang memilih...`
            );

          await interaction.editReply({
            content: `${challenger} vs ${opponent}`,
            embeds: [step1Embed],
            components: [],
          });

          await new Promise((resolve) => setTimeout(resolve, 2000));

          const step2Embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("✊ Batu Gunting Kertas")
            .setDescription(
              `👤 **${challenger.username}** memilih ${choices[current.challenger_choice].emoji} **${choices[current.challenger_choice].name}**\n` +
                `👤 **${opponent.username}** memilih ${choices[current.opponent_choice].emoji} **${choices[current.opponent_choice].name}**`
            );

          await interaction.editReply({
            content: `${challenger} vs ${opponent}`,
            embeds: [step2Embed],
            components: [],
          });

          await new Promise((resolve) => setTimeout(resolve, 1000));

          const winnerName =
            outcome === "draw"
              ? "Hasil Seri!"
              : outcome === "challenger"
              ? `${challenger.username} Menang!`
              : `${opponent.username} Menang!`;

          const resultEmbed = new EmbedBuilder()
            .setColor(outcome === "draw" ? 0xfaa61a : 0x57f287)
            .setTitle("🏆 BGK Result")
            .setDescription(
              `**${winnerName}**\n\n` +
                `${challenger.username}: ${
                  choices[current.challenger_choice].emoji
                } ${choices[current.challenger_choice].name}\n` +
                `${opponent.username}: ${
                  choices[current.opponent_choice].emoji
                } ${choices[current.opponent_choice].name}`
            )
            .addFields({
              name: "Payout",
              value:
                outcome === "draw"
                  ? `${stake} Coins dikembalikan kepada masing-masing pemain.`
                  : `**${(stake * 2).toLocaleString("id-ID")} Coins**`,
            });

          await interaction.editReply({
            content: `${challenger} ${opponent}`,
            embeds: [resultEmbed],
            components: [],
          });
        } catch (error) {
          const messages = {
            ALREADY_CHOSEN: "Kamu sudah memilih.",
            NOT_PLAYER: "Kamu bukan peserta permainan.",
          };

          await button.reply({
            content: `❌ ${
              messages[error.message] ?? "Pilihan gagal diproses."
            }`,
            ephemeral: true,
          });
        }
      });

      gameCollector.on("end", async (_, reason) => {
        if (reason === "completed" || finished) return;

        finishRefund("timeout");

        await interaction
          .editReply({
            content: "⏰ Waktu permainan habis. Kedua taruhan dikembalikan.",
            embeds: [],
            components: [],
          })
          .catch(() => {});
      });
    });
  },
};
