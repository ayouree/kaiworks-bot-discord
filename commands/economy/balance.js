import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {getBalance} from "../../services/economyService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("balance")
    .setDescription("Melihat saldo KaiWorks Economy.")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("User yang ingin dilihat saldonya.")
        .setRequired(false)
    ),

  async execute(interaction) {
    const target = interaction.options.getUser("user") ?? interaction.user;

    if (target.bot) {
      return interaction.reply({
        content: "❌ Bot tidak memiliki akun Economy.",
        ephemeral: true,
      });
    }

    const balance = getBalance(target.id);

    const embed = new EmbedBuilder()
      .setColor(0xeab54b)
      .setAuthor({
        name: "KaiWorks Economy",
        iconURL: interaction.client.user.displayAvatarURL(),
      })
      .setThumbnail(target.displayAvatarURL())
      .setTitle("💰 Account Balance")
      .setDescription(`**${target.username}** memiliki saldo:`)
      .addFields({
        name: "Current Balance",
        value: `🪙 **${balance.toLocaleString("id-ID")} Coins**`,
      })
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
