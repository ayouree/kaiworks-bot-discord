import {SlashCommandBuilder, PermissionFlagsBits} from "discord.js";

import {removeJoinLogChannel} from "../../services/guildLogService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("remove-join")
    .setDescription("Menonaktifkan join log.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    removeJoinLogChannel(interaction.guild.id);

    return interaction.reply({
      content: "✅ Join log berhasil dinonaktifkan.",
      ephemeral: true,
    });
  },
};
