import {SlashCommandBuilder, EmbedBuilder} from "discord.js";

import {getInventory} from "../../services/inventoryService.js";

export default {
  data: new SlashCommandBuilder()
    .setName("inventory")
    .setDescription("Melihat seluruh item yang kamu miliki."),

  async execute(interaction) {
    try {
      const inventory = getInventory(interaction.user.id);

      if (inventory.items.length === 0) {
        return interaction.reply({
          content:
            "🎒 Inventory kamu masih kosong. Gunakan `/mancing` untuk mendapatkan item!",
          ephemeral: true,
        });
      }

      const itemList = inventory.items
        .map((item) => {
          return (
            `${item.emoji} **${item.name}** ×${item.quantity}\n` +
            `└ ${item.rarity} • ${item.price} Coins/unit • Total: **${item.totalValue} Coins**`
          );
        })
        .join("\n\n");

      const embed = new EmbedBuilder()
        .setColor(0x38bdf8)
        .setTitle(`🎒 Inventory ${interaction.user.username}`)
        .setDescription(itemList)
        .addFields(
          {
            name: "Total Item",
            value: `${inventory.totalItems}`,
            inline: true,
          },
          {
            name: "Estimasi Nilai",
            value: `${inventory.estimatedValue} Coins`,
            inline: true,
          },
          {
            name: "Saldo",
            value: `${inventory.balance} Coins`,
            inline: true,
          }
        )
        .setFooter({
          text: "Gunakan /sell-inventory untuk menjual semua item.",
        })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        ephemeral: true,
      });
    } catch (error) {
      console.error("[Inventory Error]", error);

      return interaction.reply({
        content: "❌ Gagal mengambil inventory.",
        ephemeral: true,
      });
    }
  },
};
