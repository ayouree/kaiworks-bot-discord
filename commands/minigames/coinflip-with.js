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
  settleMultiplayerGame,
  cancelMultiplayerGame,
} from "../../services/multiplayerGameService.js";

const SIDES = {
  angka: {name: "Angka", emoji: "🪙"},
  gambar: {name: "Gambar", emoji: "🦅"},
};

export default {
  data: new SlashCommandBuilder()
    .setName("coinflip-with")
    .setDescription("Tantang user bermain Coinflip.")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("Pemain yang ingin ditantang.")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("pilihan")
        .setDescription("Sisi koin pilihanmu (lawan otomatis sisi sebaliknya).")
        .setRequired(true)
        .addChoices(
          {name: "Angka", value: "angka"},
          {name: "Gambar", value: "gambar"}
        )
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
    const opponent = interaction.options.getUser("user", true);
    const challengerSide = interaction.options.getString("pilihan", true);
    const opponentSide = challengerSide === "angka" ? "gambar" : "angka";
    const stake = interaction.options.getInteger("amount", true);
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
      game = createChallenge(challenger.id, opponent.id, "coinflip", stake);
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
      .setTitle("🪙 Coinflip Challenge!")
      .setDescription(
        `${challenger} menantang ${opponent} bermain Coinflip!\n\n` +
          `${challenger.username}: ${SIDES[challengerSide].emoji} **${SIDES[challengerSide].name}**\n` +
          `${opponent.username}: ${SIDES[opponentSide].emoji} **${SIDES[opponentSide].name}**\n\n` +
          `🪙 Taruhan masing-masing: **${stake.toLocaleString("id-ID")} Coins**\n` +
          `🏆 Total pot: **${(stake * 2).toLocaleString("id-ID")} Coins**\n` +
          `⏳ Batas menerima: **60 detik**`
      )
      .setFooter({
        text: `Game ID: ${id}`,
      });

    const invitationRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`cfmp:${id}:accept`)
        .setLabel("Accept")
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId(`cfmp:${id}:decline`)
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
      filter: (i) => i.customId.startsWith(`cfmp:${id}:`),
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
          content: `❌ Tantangan ditolak. Taruhan ${challenger.username} telah dikembalikan.`,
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

      try {
        await interaction.editReply({
          content: `🪙 **Melempar koin ke udara...** (${challenger} vs ${opponent})`,
          embeds: [],
          components: [],
        });

        await new Promise((resolve) => setTimeout(resolve, 2000));

        const keys = Object.keys(SIDES);
        const resultSide = keys[randomInt(0, keys.length)];
        const outcome =
          resultSide === challengerSide ? "challenger" : "opponent";

        settleMultiplayerGame(id, outcome);
        finished = true;

        await interaction.editReply({
          content:
            `🪙 **${challenger.username}** (${SIDES[challengerSide].emoji} ${SIDES[challengerSide].name}) vs **${opponent.username}** (${SIDES[opponentSide].emoji} ${SIDES[opponentSide].name})\n` +
            `✨ Koin mendarat di: ${SIDES[resultSide].emoji} **${SIDES[resultSide].name}**!`,
          embeds: [],
          components: [],
        });

        await new Promise((resolve) => setTimeout(resolve, 1000));

        const winner = outcome === "challenger" ? challenger : opponent;

        const resultEmbed = new EmbedBuilder()
          .setColor(0x57f287)
          .setTitle("🏆 Coinflip Result")
          .setDescription(
            `Hasil koin: ${SIDES[resultSide].emoji} **${SIDES[resultSide].name}**\n\n` +
              `🎉 **${winner.username} Menang!**\n\n` +
              `${challenger.username}: ${SIDES[challengerSide].emoji} ${SIDES[challengerSide].name}\n` +
              `${opponent.username}: ${SIDES[opponentSide].emoji} ${SIDES[opponentSide].name}`
          )
          .addFields({
            name: "Payout",
            value: `🪙 **${(stake * 2).toLocaleString("id-ID")} Coins**`,
          })
          .setFooter({
            text: `Game ID: ${id}`,
          })
          .setTimestamp();

        await interaction.editReply({
          content: `${challenger} ${opponent}`,
          embeds: [resultEmbed],
          components: [],
        });
      } catch (error) {
        console.error("[Coinflip Multiplayer Error]", error);

        finishRefund("error");

        await interaction
          .editReply({
            content:
              "❌ Terjadi kesalahan saat memproses permainan. Taruhan telah dikembalikan.",
            embeds: [],
            components: [],
          })
          .catch(() => {});
      }
    });
  },
};
