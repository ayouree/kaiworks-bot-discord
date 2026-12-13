import {SlashCommandBuilder, PermissionFlagsBits} from "discord.js";

import {removeLeaveLogChannel} from "../../services/guildLogService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("remove-leave")
    .setDescription("Menonaktifkan leave log.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    removeLeaveLogChannel(interaction.guild.id);

    return interaction.reply({
      content: "✅ Leave log berhasil dinonaktifkan.",
      ephemeral: true,
    });
  },
};
