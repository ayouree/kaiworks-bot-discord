import {Events} from "discord.js";

import {
  handleSingleRoleSelect,
  handleMultiRoleOpen,
  handleMultiRoleSelect,
} from "../services/selfRoleService.js";
import {handleFishingPanelButton} from "../services/fishingPanelService.js";

export default {
  name: Events.InteractionCreate,
  once: false,

  async execute(interaction) {
    try {
      // =====================================
      // OPEN PRIVATE MULTI ROLE MENU
      // =====================================

      if (
        interaction.isButton() &&
        interaction.customId === "selfrole:multi:open"
      ) {
        await handleMultiRoleOpen(interaction);
        return;
      }

      // =====================================
      // MULTI ROLE CHECKBOX MENU
      // =====================================

      if (
        interaction.isStringSelectMenu() &&
        interaction.customId === "selfrole:multi:select"
      ) {
        await handleMultiRoleSelect(interaction);
        return;
      }

      // =====================================
      // SINGLE ROLE SELECT MENU
      // =====================================

      if (
        interaction.isStringSelectMenu() &&
        ["take_role_single", "remove_role_single"].includes(
          interaction.customId
        )
      ) {
        await handleSingleRoleSelect(interaction);
        return;
      }

      // =====================================
      // FISHING PANEL BUTTONS
      // =====================================

      if (
        interaction.isButton() &&
        interaction.customId.startsWith("fishing:")
      ) {
        await handleFishingPanelButton(interaction);
        return;
      }

      // =====================================
      // SLASH COMMAND
      // =====================================

      if (!interaction.isChatInputCommand()) return;

      const command = interaction.client.commands.get(interaction.commandName);

      if (!command) {
        console.warn(`Command tidak ditemukan: ${interaction.commandName}`);
        return;
      }

      await command.execute(interaction);
    } catch (error) {
      console.error("[Interaction Error]", error);

      const response = {
        content: "❌ Terjadi kesalahan saat memproses interaksi.",
        ephemeral: true,
      };

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(response).catch(() => {});
      } else {
        await interaction.reply(response).catch(() => {});
      }
    }
  },
};
