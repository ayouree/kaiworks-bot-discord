import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";

import {randomInt} from "node:crypto";

import {GAME_CONFIG, MULTIPLAYER_CONFIG} from "../../config/economy.js";

import {
  createChallenge,
  acceptChallenge,
  declineChallenge,
  submitChoice,
  settleMultiplayerGame,
  cancelMultiplayerGame,
} from "../../services/multiplayerGameService.js";

const diceEmoji = {
  1: "⚀",
  2: "⚁",
  3: "⚂",
  4: "⚃",
  5: "⚄",
  6: "⚅",
};

export default {
  data: new SlashCommandBuilder()
    .setName("roll-dadu-with")
    .setDescription("Tantang user bermain Roll Dadu.")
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
    const challenger = interaction.user;
    const stake = interaction.options.getInteger("amount");

    if (opponent.bot || opponent.id === challenger.id) {
      return interaction.reply({
        content: "❌ Kamu harus menantang user lain.",
        ephemeral: true,
      });
    }

    let game;

    try {
      game = createChallenge(challenger.id, opponent.id, "dice", stake);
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

    await interaction.deferReply();

    const invitation = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("🎲 Roll Dadu Challenge!")
      .setDescription(
        `${challenger} menantang ${opponent}!\n\n` +
          `🪙 Taruhan masing-masing: **${stake} Coins**\n` +
          `🏆 Total pot: **${stake * 2} Coins**\n` +
          `⏳ Batas menerima: **60 detik**`
      );

    const invitationRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`dice:${id}:accept`)
        .setLabel("Accept")
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId(`dice:${id}:decline`)
        .setLabel("Decline")
        .setStyle(ButtonStyle.Danger)
    );

    const message = await interaction.editReply({
      content: `${opponent}`,
      embeds: [invitation],
      components: [invitationRow],
    });

    const inviteCollector = message.createMessageComponentCollector({
      time: MULTIPLAYER_CONFIG.CHALLENGE_TIMEOUT_MS,
      filter: (i) => i.customId.startsWith(`dice:${id}:`),
    });

    let accepted = false;
    let finished = false;

    inviteCollector.on("collect", async (button) => {
      if (button.user.id !== opponent.id) {
        return button.reply({
          content:
            "❌ Hanya pemain yang ditantang yang bisa menggunakan tombol ini.",
          ephemeral: true,
        });
      }

      if (button.customId.endsWith(":decline")) {
        cancelMultiplayerGame(id, "declined");
        finished = true;

        await button.update({
          content: "❌ Tantangan ditolak. Taruhan telah dikembalikan.",
          embeds: [],
          components: [],
        });

        inviteCollector.stop("declined");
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

          inviteCollector.stop("expired");
          return;
        }

        accepted = true;
        await button.deferUpdate();

        inviteCollector.stop("accepted");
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

    inviteCollector.on("end", async (_, reason) => {
      if (!accepted && !finished) {
        cancelMultiplayerGame(id, reason === "time" ? "expired" : "cancelled");

        await interaction
          .editReply({
            content: "⏰ Tantangan berakhir. Taruhan telah dikembalikan.",
            embeds: [],
            components: [],
          })
          .catch(() => {});

        return;
      }

      if (!accepted) return;

      const rollRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`diceroll:${id}:roll`)
          .setLabel("Roll Dadu")
          .setEmoji("🎲")
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.editReply({
        content: `${challenger} ${opponent}`,
        embeds: [
          new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("🎲 Roll Dadu Dimulai!")
            .setDescription(
              "Kedua pemain harus menekan tombol Roll Dadu.\n\n" +
                "Hasil dadu tidak akan terlihat sampai keduanya melakukan roll."
            ),
        ],
        components: [rollRow],
      });

      const gameCollector = message.createMessageComponentCollector({
        time: MULTIPLAYER_CONFIG.GAME_TIMEOUT_MS,
        filter: (i) => i.customId.startsWith(`diceroll:${id}:`),
      });

      gameCollector.on("collect", async (button) => {
        const player = button.user.id;

        if (![challenger.id, opponent.id].includes(player)) {
          return button.reply({
            content: "❌ Kamu bukan peserta permainan ini.",
            ephemeral: true,
          });
        }

        try {
          const current = submitChoice(id, player, "roll");

          await button.deferUpdate();

          if (!current.challenger_choice || !current.opponent_choice) {
            return;
          }

          const challengerDice = randomInt(1, 7);
          const opponentDice = randomInt(1, 7);

          let outcome = "draw";

          if (challengerDice > opponentDice) {
            outcome = "challenger";
          } else if (opponentDice > challengerDice) {
            outcome = "opponent";
          }

          const result = settleMultiplayerGame(id, outcome);
          finished = true;

          gameCollector.stop("completed");

          // Animasi reveal bertahap.
          const step1Embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("🎲 Roll Dadu")
            .setDescription(
              `👤 **${challenger.username}** mendapat ${diceEmoji[challengerDice]} **${challengerDice}**\n` +
                `👤 **${opponent.username}** sedang melempar dadu...`
            );

          await interaction.editReply({
            content: `${challenger} vs ${opponent}`,
            embeds: [step1Embed],
            components: [],
          });

          await new Promise((resolve) => setTimeout(resolve, 2000));

          const step2Embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle("🎲 Roll Dadu")
            .setDescription(
              `👤 **${challenger.username}** mendapat ${diceEmoji[challengerDice]} **${challengerDice}**\n` +
                `👤 **${opponent.username}** mendapat ${diceEmoji[opponentDice]} **${opponentDice}**`
            );

          await interaction.editReply({
            content: `${challenger} vs ${opponent}`,
            embeds: [step2Embed],
            components: [],
          });

          await new Promise((resolve) => setTimeout(resolve, 1000));

          const winner =
            outcome === "draw"
              ? "Hasil Seri!"
              : outcome === "challenger"
              ? `${challenger.username} Menang!`
              : `${opponent.username} Menang!`;

          const embed = new EmbedBuilder()
            .setColor(outcome === "draw" ? 0xfaa61a : 0x57f287)
            .setTitle("🎲 Roll Dadu Result")
            .setDescription(
              `**${winner}**\n\n` +
                `👤 **${challenger.username}**\n` +
                `${diceEmoji[challengerDice]} **${challengerDice}**\n\n` +
                `👤 **${opponent.username}**\n` +
                `${diceEmoji[opponentDice]} **${opponentDice}**`
            )
            .addFields({
              name: "Payout",
              value:
                outcome === "draw"
                  ? `${stake} Coins dikembalikan kepada masing-masing pemain.`
                  : `**${(stake * 2).toLocaleString("id-ID")} Coins**`,
            })
            .setTimestamp();

          await interaction.editReply({
            content: `${challenger} ${opponent}`,
            embeds: [embed],
            components: [],
          });
        } catch (error) {
          const messages = {
            ALREADY_CHOSEN: "Kamu sudah melakukan roll.",
            NOT_PLAYER: "Kamu bukan peserta permainan.",
          };

          await button.reply({
            content: `❌ ${messages[error.message] ?? "Roll gagal diproses."}`,
            ephemeral: true,
          });
        }
      });

      gameCollector.on("end", async (_, reason) => {
        if (reason === "completed" || finished) return;

        cancelMultiplayerGame(id, "timeout");
        finished = true;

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
