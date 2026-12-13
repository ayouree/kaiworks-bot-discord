import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {sellInventory} from "../../services/inventoryService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("sell-inventory")
    .setDescription("Menjual seluruh item di inventory."),

  async execute(interaction) {
    try {
      const result = sellInventory(interaction.user.id);

      const soldItems = result.items
        .map((item) => {
          return `${item.emoji} **${item.name}** ×${item.quantity} — ${item.totalValue} Coins`;
        })
        .join("\n");

      const embed = new EmbedBuilder()
        .setColor(0x22c55e)
        .setTitle("💰 Inventory Berhasil Dijual!")
        .setDescription(soldItems)
        .addFields(
          {
            name: "Total Item Terjual",
            value: `${result.totalItems}`,
            inline: true,
          },
          {
            name: "Total Pendapatan",
            value: `+${result.totalEarned} Coins`,
            inline: true,
          },
          {
            name: "Saldo Sekarang",
            value: `${result.balance} Coins`,
            inline: true,
          }
        )
        .setFooter({
          text: "KaiWorks Economy System",
        })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        ephemeral: true,
      });
    } catch (error) {
      if (error.message === "INVENTORY_EMPTY") {
        return interaction.reply({
          content: "🎒 Inventory kamu kosong. Tidak ada item yang bisa dijual.",
          ephemeral: true,
        });
      }

      console.error("[Sell Inventory Error]", error);

      return interaction.reply({
        content: "❌ Terjadi kesalahan saat menjual inventory.",
        ephemeral: true,
      });
    }
  },
};
