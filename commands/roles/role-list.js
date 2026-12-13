import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {getSelfRoles} from "../../services/selfRoleService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("role-list")
    .setDescription("Melihat semua role Self Role yang terdaftar."),

  async execute(interaction) {
    const roles = getSelfRoles(interaction.guild.id);

    if (roles.length === 0) {
      return interaction.reply({
        content: "ℹ️ Belum ada role Self Role yang didaftarkan.",
        ephemeral: true,
      });
    }

    const singleGroups = new Map();
    const multiRoles = [];

    for (const item of roles) {
      const role = await interaction.guild.roles
        .fetch(item.role_id)
        .catch(() => null);

      if (!role) continue;

      if (item.type === "single") {
        const group = item.group_name || "Uncategorized";

        if (!singleGroups.has(group)) {
          singleGroups.set(group, []);
        }

        singleGroups.get(group).push(role);
      } else {
        multiRoles.push(role);
      }
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("🎭 KaiWorks Self Role List")
      .setTimestamp();

    if (singleGroups.size > 0) {
      const description = [];

      for (const [group, groupRoles] of singleGroups) {
        description.push(
          `**${group}**`,
          ...groupRoles.map((role) => `• ${role.name}`),
          ""
        );
      }

      embed.addFields({
        name: "🔘 Single Role",
        value: description.join("\n").slice(0, 1024),
      });
    }

    if (multiRoles.length > 0) {
      embed.addFields({
        name: "☑️ Multi Role",
        value: multiRoles
          .map((role) => `• ${role.name}`)
          .join("\n")
          .slice(0, 1024),
      });
    }

    embed.setFooter({
      text: `${roles.length} role terdaftar`,
    });

    return interaction.reply({
      embeds: [embed],
      ephemeral: true,
    });
  },
};
