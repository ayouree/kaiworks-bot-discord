import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {claimDaily} from "../../services/dailyService.js";

function formatRemaining(targetDate) {
  const remaining = Math.max(0, targetDate.getTime() - Date.now());

  const totalSeconds = Math.ceil(remaining / 1000);

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${hours} jam ${minutes} menit ${seconds} detik`;
}

function formatWIB(date) {
  return date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export default {
  data: new SlashCommandBuilder()
    .setName("daily")
    .setDescription("Mengambil hadiah harian KaiWorks."),

  async execute(interaction) {
    if (interaction.user.bot) {
      return interaction.reply({
        content: "❌ Bot tidak dapat mengambil daily reward.",
        ephemeral: true,
      });
    }

    const result = claimDaily(interaction.user.id);

    if (!result.success) {
      const embed = new EmbedBuilder()
        .setColor(0xed4245)
        .setTitle("⏳ Daily Reward Already Claimed")
        .setDescription("Kamu sudah mengambil hadiah daily hari ini.")
        .addFields(
          {
            name: "Next Daily Reset",
            value: `🕛 ${formatWIB(result.nextReset)} WIB`,
          },
          {
            name: "Time Remaining",
            value: formatRemaining(result.nextReset),
          }
        )
        .setFooter({
          text: "KaiWorks Economy System",
        });

      return interaction.reply({
        embeds: [embed],
        ephemeral: true,
      });
    }

    const embed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle("🎁 Daily Reward Claimed!")
      .setDescription(`Selamat! Kamu mendapatkan **${result.reward} Coins**.`)
      .addFields(
        {
          name: "Reward",
          value: `🪙 +${result.reward} Coins`,
          inline: true,
        },
        {
          name: "Current Balance",
          value: `💰 ${result.balance.toLocaleString("id-ID")} Coins`,
          inline: true,
        },
        {
          name: "Next Daily Reset",
          value: `🕛 ${formatWIB(result.nextReset)} WIB`,
        }
      )
      .setFooter({
        text: "KaiWorks Economy System",
      })
      .setTimestamp();

    await interaction.reply({
      embeds: [embed],
      ephemeral: true,
    });
  },
};
