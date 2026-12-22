import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {transferCoins} from "../../services/economyService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("transfer")
    .setDescription("Transfer coin ke user lain.")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("User tujuan transfer.")
        .setRequired(true)
    )
    .addIntegerOption((option) =>
      option
        .setName("amount")
        .setDescription("Jumlah coin yang ingin ditransfer.")
        .setRequired(true)
        .setMinValue(1)
    ),

  async execute(interaction) {
    const sender = interaction.user;
    const target = interaction.options.getUser("user", true);
    const amount = interaction.options.getInteger("amount", true);

    if (target.bot) {
      return interaction.reply({
        content: "❌ Kamu tidak dapat mentransfer coin ke bot.",
        ephemeral: true,
      });
    }

    if (target.id === sender.id) {
      return interaction.reply({
        content: "❌ Kamu tidak dapat mentransfer coin ke diri sendiri.",
        ephemeral: true,
      });
    }

    try {
      const result = transferCoins(sender.id, target.id, amount);

      const embed = new EmbedBuilder()
        .setColor(0x22c55e)
        .setAuthor({
          name: "KaiWorks Economy",
          iconURL: interaction.client.user.displayAvatarURL(),
        })
        .setTitle("💸 Transfer Berhasil")
        .setDescription(
          `<@${sender.id}> mentransfer **${result.amount.toLocaleString("id-ID")} Coins** ke <@${target.id}>.`
        )
        .addFields(
          {
            name: "Jumlah Transfer",
            value: `🪙 **${result.amount.toLocaleString("id-ID")} Coins**`,
            inline: true,
          },
          {
            name: "Sisa Saldo Kamu",
            value: `🪙 **${result.fromBalance.toLocaleString("id-ID")} Coins**`,
            inline: true,
          }
        )
        .setFooter({
          text: "KaiWorks Economy System",
        })
        .setTimestamp();

      await interaction.reply({
        embeds: [embed],
      });
    } catch (error) {
      if (error.message === "INSUFFICIENT_BALANCE") {
        return interaction.reply({
          content: "❌ Saldo coin kamu tidak mencukupi untuk transfer ini.",
          ephemeral: true,
        });
      }

      if (error.message === "SELF_TRANSFER") {
        return interaction.reply({
          content: "❌ Kamu tidak dapat mentransfer coin ke diri sendiri.",
          ephemeral: true,
        });
      }

      if (error.message === "INVALID_AMOUNT") {
        return interaction.reply({
          content: "❌ Jumlah coin harus berupa angka bulat positif.",
          ephemeral: true,
        });
      }

      console.error("[Transfer Error]", error);

      await interaction.reply({
        content: "❌ Terjadi kesalahan saat memproses transfer.",
        ephemeral: true,
      });
    }
  },
};
