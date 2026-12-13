import {SlashCommandBuilder} from "discord.js";

export default {
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("Menampilkan bantuan KaiWorks."),

  async execute(interaction) {
    await interaction.reply({
      content:
        "🛠️ **KaiWorks**\n\n" +
        "AI-Powered Discord Server Builder\n\n" +
        "🚧 KaiWorks sedang dalam tahap pengembangan.",
      ephemeral: true,
    });
  },
};
