import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
} from "discord.js";

import {deployFishingPanel} from "../../services/fishingPanelService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("fishing-panel")
    .setDescription("Mengirim panel fishing sticky ke sebuah channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Channel tujuan panel (default: channel ini).")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel("channel") ?? interaction.channel;

    if (!channel?.isTextBased()) {
      return interaction.reply({
        content: "❌ Panel hanya bisa dikirim ke channel teks.",
        ephemeral: true,
      });
    }

    const botMember =
      interaction.guild.members.me ??
      (await interaction.guild.members.fetchMe());

    const channelPermissions = channel.permissionsFor(botMember);

    if (
      !channelPermissions?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.ReadMessageHistory,
      ])
    ) {
      return interaction.reply({
        content:
          "❌ Bot membutuhkan permission View Channel, Send Messages, Embed Links, dan Read Message History.",
        ephemeral: true,
      });
    }

    await interaction.deferReply({ephemeral: true});

    try {
      await deployFishingPanel(channel);

      return interaction.editReply({
        content: `✅ Panel fishing sticky berhasil dikirim ke ${channel}. Panel akan otomatis turun ke bawah setiap ada pesan baru di channel tersebut.`,
      });
    } catch (error) {
      console.error("[Fishing Panel Deploy Error]", error);

      return interaction.editReply({
        content: "❌ Gagal mengirim panel fishing.",
      });
    }
  },
};
