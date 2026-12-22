import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {getTopBalances} from "../../services/economyService.js";

const MEDALS = ["🥇", "🥈", "🥉"];

export default {
  data: new SlashCommandBuilder()
    .setName("top")
    .setDescription("Melihat 10 user dengan saldo coin terbanyak."),

  async execute(interaction) {
    try {
      const topUsers = getTopBalances(10);

      if (topUsers.length === 0) {
        return interaction.reply({
          content: "📭 Belum ada user yang memiliki saldo coin.",
          ephemeral: true,
        });
      }

      const description = topUsers
        .map((row, index) => {
          const rank = MEDALS[index] ?? `**#${index + 1}**`;
          const coins = row.balance.toLocaleString("id-ID");

          return `${rank} <@${row.user_id}> — 🪙 **${coins} Coins**`;
        })
        .join("\n");

      const embed = new EmbedBuilder()
        .setColor(0xeab54b)
        .setAuthor({
          name: "KaiWorks Economy",
          iconURL: interaction.client.user.displayAvatarURL(),
        })
        .setTitle("🏆 Top 10 Balance Leaderboard")
        .setDescription(description)
        .setFooter({
          text: "KaiWorks Economy System",
        })
        .setTimestamp();

      await interaction.reply({
        embeds: [embed],
      });
    } catch (error) {
      console.error("[Top Balance Error]", error);

      await interaction.reply({
        content: "❌ Terjadi kesalahan saat mengambil leaderboard saldo.",
        ephemeral: true,
      });
    }
  },
};
