import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";

import db from "../database/database.js";
import {FISHING_CONFIG} from "../config/fishing.js";
import {startFishing, completeFishing} from "./fishingService.js";
import {getInventory, sellInventory} from "./inventoryService.js";
import {getBalance} from "./economyService.js";

// ======================================================
// DATABASE
// ======================================================

const getPanelQuery = db.prepare(`
  SELECT guild_id, channel_id, message_id
  FROM fishing_panels
  WHERE channel_id = ?
`);

const upsertPanelQuery = db.prepare(`
  INSERT INTO fishing_panels (guild_id, channel_id, message_id, updated_at)
  VALUES (?, ?, ?, unixepoch())
  ON CONFLICT(channel_id)
  DO UPDATE SET
    guild_id = excluded.guild_id,
    message_id = excluded.message_id,
    updated_at = unixepoch()
`);

const deletePanelQuery = db.prepare(`
  DELETE FROM fishing_panels
  WHERE channel_id = ?
`);

// ======================================================
// PANEL PAYLOAD
// ======================================================

const RARITY_ORDER = [
  "Common",
  "Uncommon",
  "Rare",
  "Epic",
  "Legendary",
  "Junk",
];

function buildRaritySummary() {
  const counts = new Map();

  for (const item of FISHING_CONFIG.ITEMS) {
    counts.set(item.rarity, (counts.get(item.rarity) ?? 0) + 1);
  }

  return RARITY_ORDER.filter((rarity) => counts.has(rarity))
    .map((rarity) => `${rarity}: **${counts.get(rarity)}**`)
    .join(" • ");
}

export function buildFishingPanel() {
  const embed = new EmbedBuilder()
    .setColor(0x38bdf8)
    .setTitle("🎣 KaiWorks Fishing Panel")
    .setDescription(
      [
        "Selamat datang di kolam KaiWorks!",
        "",
        "Gunakan tombol di bawah ini:",
        "🎣 **Mancing** — lempar kail dan dapatkan ikan.",
        "🎒 **Inventory** — lihat semua item yang kamu miliki.",
        "💰 **Jual Inventory** — tukar seluruh item menjadi Coins.",
        "🪙 **Saldo** — lihat saldo Economy kamu.",
        "",
        "_Semua hasil tombol hanya terlihat oleh kamu._",
      ].join("\n")
    )
    .addFields(
      {
        name: "⏱️ Cooldown",
        value: `${FISHING_CONFIG.COOLDOWN_SECONDS} detik`,
        inline: true,
      },
      {
        name: "🐟 Jenis Item",
        value: `${FISHING_CONFIG.ITEMS.length} item`,
        inline: true,
      },
      {
        name: "🏆 Rarity",
        value: buildRaritySummary(),
        inline: false,
      }
    )
    .setFooter({
      text: "KaiWorks Economy System • Panel sticky",
    })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("fishing:mancing")
      .setLabel("Mancing")
      .setEmoji("🎣")
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId("fishing:inventory")
      .setLabel("Inventory")
      .setEmoji("🎒")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("fishing:sell")
      .setLabel("Jual Inventory")
      .setEmoji("💰")
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId("fishing:balance")
      .setLabel("Saldo")
      .setEmoji("🪙")
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [embed],
    components: [row],
  };
}

// ======================================================
// PANEL MANAGEMENT
// ======================================================

async function deletePanelMessage(channel, messageId) {
  if (!messageId) return;

  const message = await channel.messages.fetch(messageId).catch(() => null);

  if (message) {
    await message.delete().catch(() => {});
  }
}

export async function deployFishingPanel(channel) {
  const existing = getPanelQuery.get(channel.id);

  if (existing?.message_id) {
    await deletePanelMessage(channel, existing.message_id);
  }

  const message = await channel.send(buildFishingPanel());

  upsertPanelQuery.run(channel.guild.id, channel.id, message.id);

  return message;
}

export async function removeFishingPanel(channel) {
  const existing = getPanelQuery.get(channel.id);

  if (!existing) return false;

  await deletePanelMessage(channel, existing.message_id);
  deletePanelQuery.run(channel.id);

  return true;
}

export async function refreshFishingPanel(client, channelId) {
  const panel = getPanelQuery.get(channelId);

  if (!panel) return;

  const channel = await client.channels.fetch(channelId).catch(() => null);

  if (!channel?.isTextBased() || !channel.guild) {
    deletePanelQuery.run(channelId);
    return;
  }

  await deployFishingPanel(channel);
}

// Debounce agar panel tidak dihapus/kirim berulang saat channel ramai.
const pendingRefreshes = new Map();
const refreshingChannels = new Set();

// Pesan panel sendiri tidak boleh memicu refresh (bisa loop).
export function isFishingPanelMessage(message) {
  return (
    message.components?.some((row) =>
      row.components?.some((component) =>
        component.customId?.startsWith("fishing:")
      )
    ) ?? false
  );
}

export function scheduleFishingPanelRefresh(client, channelId) {
  if (pendingRefreshes.has(channelId)) return;
  if (refreshingChannels.has(channelId)) return;
  if (!getPanelQuery.get(channelId)) return;

  pendingRefreshes.set(channelId, true);

  setTimeout(async () => {
    pendingRefreshes.delete(channelId);

    if (refreshingChannels.has(channelId)) return;

    refreshingChannels.add(channelId);

    try {
      await refreshFishingPanel(client, channelId);
    } catch (error) {
      console.error("[Fishing Panel Refresh Error]", error);
    } finally {
      refreshingChannels.delete(channelId);
    }
  }, 2000);
}

// ======================================================
// BUTTON HANDLERS
// ======================================================

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildInventoryEmbed(user, inventory) {
  const itemList = inventory.items
    .map((item) => {
      return (
        `${item.emoji} **${item.name}** ×${item.quantity}\n` +
        `└ ${item.rarity} • ${item.price} Coins/unit • Total: **${item.totalValue} Coins**`
      );
    })
    .join("\n\n");

  return new EmbedBuilder()
    .setColor(0x38bdf8)
    .setTitle(`🎒 Inventory ${user.username}`)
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
      text: "Gunakan tombol Jual Inventory di panel untuk menjual semua item.",
    })
    .setTimestamp();
}

async function handleFishing(interaction) {
  // Cooldown dicek sebelum defer agar pesan cooldown bisa ephemeral.
  try {
    startFishing(interaction.user.id);
  } catch (error) {
    if (error.message === "FISHING_COOLDOWN") {
      return interaction.reply({
        content: `⏳ Kamu harus menunggu **${error.remainingSeconds} detik** sebelum memancing kembali.`,
        ephemeral: true,
      });
    }

    console.error("[Fishing Start Error]", error);

    return interaction.reply({
      content: "❌ Terjadi kesalahan saat memulai memancing.",
      ephemeral: true,
    });
  }

  // Hasil mancing publik agar bisa dilihat user lain.
  await interaction.deferReply();

  // Pastikan panel sticky turun ke bawah pesan hasil mancing.
  scheduleFishingPanelRefresh(interaction.client, interaction.channelId);

  await interaction.editReply({
    content: `🎣 **Sedang memancing...**\n${interaction.user} sedang menunggu ikan memakan umpan.`,
  });

  await sleep(1500);

  await interaction.editReply({
    content: "🐟 **Kail bergerak! Menarik pancingan...**",
  });

  await sleep(1500);

  try {
    const {item, quantity} = completeFishing(interaction.user.id);

    const embed = new EmbedBuilder()
      .setColor(0x38bdf8)
      .setTitle("🎣 KaiWorks Fishing")
      .setDescription(
        `${interaction.user} melempar kail dan berhasil mendapatkan **${item.name}**!`
      )
      .addFields(
        {
          name: "Hasil Tangkapan",
          value: `${item.emoji} **${item.name}**`,
          inline: true,
        },
        {
          name: "Rarity",
          value: item.rarity,
          inline: true,
        },
        {
          name: "Harga Jual",
          value: `${item.price} Coins`,
          inline: true,
        },
        {
          name: "Inventory",
          value: `${item.name} ×${quantity}`,
          inline: true,
        },
        {
          name: "Cooldown",
          value: `${FISHING_CONFIG.COOLDOWN_SECONDS} detik`,
          inline: true,
        }
      )
      .setFooter({
        text: "KaiWorks Economy System",
      })
      .setTimestamp();

    return interaction.editReply({
      content: null,
      embeds: [embed],
    });
  } catch (error) {
    console.error("[Fishing Error]", error);

    return interaction.editReply({
      content: "❌ Terjadi kesalahan saat memproses hasil pancingan.",
      embeds: [],
    });
  }
}

async function handleInventory(interaction) {
  const inventory = getInventory(interaction.user.id);

  if (inventory.items.length === 0) {
    return interaction.reply({
      content:
        "🎒 Inventory kamu masih kosong. Tekan tombol **Mancing** untuk mendapatkan item!",
      ephemeral: true,
    });
  }

  return interaction.reply({
    embeds: [buildInventoryEmbed(interaction.user, inventory)],
    ephemeral: true,
  });
}

async function handleSellPrompt(interaction) {
  const inventory = getInventory(interaction.user.id);

  if (inventory.items.length === 0) {
    return interaction.reply({
      content: "🎒 Inventory kamu kosong. Tidak ada item yang bisa dijual.",
      ephemeral: true,
    });
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("fishing:sell-confirm")
      .setLabel("Ya, jual semua")
      .setEmoji("💰")
      .setStyle(ButtonStyle.Danger),

    new ButtonBuilder()
      .setCustomId("fishing:sell-cancel")
      .setLabel("Batal")
      .setStyle(ButtonStyle.Secondary)
  );

  return interaction.reply({
    content: [
      "Yakin ingin menjual **seluruh** isi inventory?",
      `Estimasi pendapatan: **${inventory.estimatedValue} Coins** dari ${inventory.totalItems} item.`,
    ].join("\n"),
    components: [row],
    ephemeral: true,
  });
}

async function handleSellConfirm(interaction) {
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

    return interaction.update({
      content: null,
      embeds: [embed],
      components: [],
    });
  } catch (error) {
    if (error.message === "INVENTORY_EMPTY") {
      return interaction.update({
        content: "🎒 Inventory kamu kosong. Tidak ada item yang bisa dijual.",
        embeds: [],
        components: [],
      });
    }

    console.error("[Sell Inventory Error]", error);

    return interaction.update({
      content: "❌ Terjadi kesalahan saat menjual inventory.",
      embeds: [],
      components: [],
    });
  }
}

async function handleSellCancel(interaction) {
  return interaction.update({
    content: "❌ Penjualan dibatalkan.",
    embeds: [],
    components: [],
  });
}

async function handleBalance(interaction) {
  const balance = getBalance(interaction.user.id);

  const embed = new EmbedBuilder()
    .setColor(0xeab54b)
    .setTitle("💰 Saldo Kamu")
    .setDescription(`🪙 **${balance.toLocaleString("id-ID")} Coins**`)
    .setFooter({
      text: "KaiWorks Economy System",
    })
    .setTimestamp();

  return interaction.reply({
    embeds: [embed],
    ephemeral: true,
  });
}

export async function handleFishingPanelButton(interaction) {
  switch (interaction.customId) {
    case "fishing:mancing":
      return handleFishing(interaction);

    case "fishing:inventory":
      return handleInventory(interaction);

    case "fishing:sell":
      return handleSellPrompt(interaction);

    case "fishing:sell-confirm":
      return handleSellConfirm(interaction);

    case "fishing:sell-cancel":
      return handleSellCancel(interaction);

    case "fishing:balance":
      return handleBalance(interaction);

    default:
      return interaction.reply({
        content:
          "❌ Panel ini sudah tidak berlaku. Jalankan `/fishing-panel` lagi untuk mendapatkan panel terbaru.",
        ephemeral: true,
      });
  }
}
