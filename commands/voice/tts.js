import {SlashCommandBuilder, MessageFlags} from "discord.js";

import {startTTS, stopTTS, getTTSStatus} from "../../services/ttsService.js";
import {is247Enabled} from "../../services/voice247Service.js";

export default {
  data: new SlashCommandBuilder()
    .setName("tts")
    .setDescription("Mengatur fitur Text-to-Speech KaiWorks")
    .addStringOption((option) =>
      option
        .setName("action")
        .setDescription("Pilih tindakan TTS")
        .setRequired(false)
        .addChoices(
          {name: "Stop", value: "stop"},
          {name: "Status", value: "status"}
        )
    ),

  async execute(interaction) {
    const action = interaction.options.getString("action") || "start";

    if (action === "start") {
      const member = await interaction.guild.members.fetch(interaction.user.id);

      if (is247Enabled(interaction.guildId)) {
        return interaction.reply({
          content:
            "Mode 24/7 sedang aktif. Matikan dulu dengan `/247 off` sebelum memulai TTS.",
          flags: MessageFlags.Ephemeral,
        });
      }

      const voiceChannel = member.voice.channel;

      if (!voiceChannel) {
        return interaction.reply({
          content: "Kamu harus berada di voice channel terlebih dahulu.",
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({
        flags: MessageFlags.Ephemeral,
      });

      const result = await startTTS(
        interaction.guild,
        voiceChannel,
        interaction.user.id
      );

      return interaction.editReply(result.message);
    }

    if (action === "stop") {
      const result = stopTTS(interaction.guildId, interaction.user.id);

      return interaction.reply({
        content: result.message,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === "status") {
      const status = getTTSStatus(interaction.guildId);

      if (!status) {
        return interaction.reply({
          content: "KaiWorks TTS sedang tidak aktif.",
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        content:
          `**KaiWorks TTS Aktif**\n` +
          `Voice Channel: <#${status.voiceChannelId}>\n` +
          `Antrean: ${status.queueSize} pesan\n` +
          `Status: ${
            status.processing ? "Sedang memproses audio" : "Menunggu pesan"
          }`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
