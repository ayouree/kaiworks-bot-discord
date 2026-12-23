import {SlashCommandBuilder, MessageFlags} from "discord.js";

import {enable247, disable247} from "../../services/voice247Service.js";
import {getTTSStatus} from "../../services/ttsService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("247")
    .setDescription("Menjaga bot tetap berada di voice channel 24/7.")
    .addSubcommand((subcommand) =>
      subcommand
        .setName("on")
        .setDescription("Aktifkan mode 24/7 di voice channel kamu.")
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("off")
        .setDescription("Matikan mode 24/7 dan keluarkan bot dari voice channel.")
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    if (subcommand === "on") {
      const member = await interaction.guild.members.fetch(interaction.user.id);

      const voiceChannel = member.voice.channel;

      if (!voiceChannel) {
        return interaction.reply({
          content:
            "Kamu harus berada di voice channel terlebih dahulu agar bot bisa ikut masuk.",
          flags: MessageFlags.Ephemeral,
        });
      }

      if (getTTSStatus(interaction.guildId)) {
        return interaction.reply({
          content:
            "TTS sedang aktif di server ini. Hentikan dulu dengan `/tts stop` sebelum mengaktifkan mode 24/7.",
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      const result = await enable247(interaction.guild, voiceChannel);

      return interaction.editReply(result.message);
    }

    if (subcommand === "off") {
      const result = disable247(interaction.guildId);

      return interaction.reply({
        content: result.message,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
