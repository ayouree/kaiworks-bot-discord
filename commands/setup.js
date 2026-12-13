import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
} from "discord.js";

import {getBuild} from "../services/buildService.js";
import {deleteBuild} from "../services/buildCodeService.js";
import {buildServer, deleteChannels} from "../services/discordService.js";
import {getDefaultChannelCandidates} from "../utils/defaultChannels.js";

const data = new SlashCommandBuilder()
  .setName("setup")
  .setDescription("Build Discord server menggunakan KaiWorks Build Code.")
  .addStringOption((option) =>
    option
      .setName("build_code")
      .setDescription("Masukkan KaiWorks Build Code.")
      .setRequired(true)
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

async function execute(interaction) {
  const buildCode = interaction.options.getString("build_code");

  if (!interaction.guild) {
    return interaction.reply({
      content: "❌ **KaiWorks hanya dapat digunakan di dalam server Discord.**",
      ephemeral: true,
    });
  }

  let build;

  try {
    build = getBuild(buildCode);
  } catch (error) {
    console.error("[KaiWorks Build Validation Error]", error);

    return interaction.reply({
      content:
        "❌ **Blueprint Build Code tidak valid.**\n\n" +
        `\`\`\`\n${error.message}\n\`\`\``,
      ephemeral: true,
    });
  }

  if (!build) {
    return interaction.reply({
      content:
        `❌ **Build Code \`${buildCode}\` tidak ditemukan.**\n\n` +
        "Pastikan Build Code yang dimasukkan benar.",
      ephemeral: true,
    });
  }

  // =========================================================
  // VALIDASI HASIL BLUEPRINT
  // =========================================================

  if (build.success === false) {
    const errors = Array.isArray(build.errors)
      ? build.errors
          .map((error) => {
            if (typeof error === "string") {
              return `• ${error}`;
            }

            return `• ${error.message}`;
          })
          .join("\n")
      : "";

    return interaction.reply({
      content:
        "❌ **Build ditolak oleh KaiWorks.**\n\n" +
        `**Alasan:** ${build.error || "Blueprint tidak aman."}\n\n` +
        (errors ? `**Detail:**\n${errors}` : ""),
      ephemeral: true,
    });
  }

  const blueprint = build.blueprint;

  // =========================================================
  // CEK BOT MEMBER
  // =========================================================

  const botMember = interaction.guild.members.me;

  if (!botMember) {
    return interaction.reply({
      content:
        "❌ **KaiWorks tidak dapat menemukan member bot di server ini.**",
      ephemeral: true,
    });
  }

  // =========================================================
  // CEK MANAGE CHANNELS
  // =========================================================

  if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
    return interaction.reply({
      content:
        "❌ **KaiWorks membutuhkan permission `Manage Channels`.**\n\n" +
        "Berikan permission tersebut kepada bot lalu coba lagi.",
      ephemeral: true,
    });
  }

  // =========================================================
  // DETEKSI DEFAULT CHANNEL
  // =========================================================

  const defaultChannels = getDefaultChannelCandidates(interaction.guild);

  // =========================================================
  // FLAG DELETE
  // =========================================================

  let deleteAfterBuild = false;

  // =========================================================
  // JIKA DEFAULT CHANNEL DITEMUKAN
  // =========================================================

  if (defaultChannels.length > 0) {
    const channelList = defaultChannels
      .map((channel) => {
        if (channel.isVoiceBased()) {
          return `🔊 ${channel.name}`;
        }

        return `💬 ${channel.name}`;
      })
      .join("\n");

    const confirmationEmbed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("⚙️ KaiWorks Server Setup")
      .setDescription(
        "KaiWorks menemukan **default channel** di server ini.\n\n" +
          "Apakah channel tersebut ingin dihapus setelah server selesai dibangun?"
      )
      .addFields(
        {
          name: "📦 Build Code",
          value: `\`${build.buildCode}\``,
          inline: true,
        },
        {
          name: "📁 Categories",
          value: `${build.stats.categories}`,
          inline: true,
        },
        {
          name: "💬 Text Channels",
          value: `${build.stats.textChannels}`,
          inline: true,
        },
        {
          name: "🔊 Voice Channels",
          value: `${build.stats.voiceChannels}`,
          inline: true,
        },
        {
          name: "🗑️ Default Channels",
          value: channelList || "Tidak ada default channel.",
        }
      )
      .setFooter({
        text: "KaiWorks • Server Builder",
      })
      .setTimestamp();

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("kaiworks_delete_default")
        .setLabel("Delete Default Channels")
        .setEmoji("🗑️")
        .setStyle(ButtonStyle.Danger),

      new ButtonBuilder()
        .setCustomId("kaiworks_keep_default")
        .setLabel("Keep Channels")
        .setEmoji("📦")
        .setStyle(ButtonStyle.Secondary),

      new ButtonBuilder()
        .setCustomId("kaiworks_cancel_setup")
        .setLabel("Cancel")
        .setEmoji("❌")
        .setStyle(ButtonStyle.Secondary)
    );

    // =====================================================
    // KIRIM CONFIRMATION
    // =====================================================

    await interaction.reply({
      embeds: [confirmationEmbed],
      components: [buttons],
      ephemeral: true,
    });

    const message = await interaction.fetchReply();

    // =====================================================
    // BUTTON COLLECTOR
    // =====================================================

    const collector = message.createMessageComponentCollector({
      time: 60_000,
    });

    collector.on("collect", async (buttonInteraction) => {
      // -------------------------------------------------
      // CEK USER
      // -------------------------------------------------

      if (buttonInteraction.user.id !== interaction.user.id) {
        return buttonInteraction.reply({
          content:
            "❌ Hanya orang yang menjalankan `/setup` yang dapat menggunakan tombol ini.",
          ephemeral: true,
        });
      }

      // -------------------------------------------------
      // CANCEL
      // -------------------------------------------------

      if (buttonInteraction.customId === "kaiworks_cancel_setup") {
        collector.stop("cancelled");

        return buttonInteraction.update({
          content: "❌ **KaiWorks setup dibatalkan.**",
          embeds: [],
          components: [],
        });
      }

      // -------------------------------------------------
      // DELETE DEFAULT
      // -------------------------------------------------

      if (buttonInteraction.customId === "kaiworks_delete_default") {
        deleteAfterBuild = true;

        await buttonInteraction.update({
          content:
            "🔨 **KaiWorks sedang membangun server...**\n\n" +
            "Default channels akan dihapus **setelah proses setup selesai**.\n\n" +
            "⏳ Mohon tunggu...",
          embeds: [],
          components: [],
        });

        collector.stop("delete");

        return;
      }

      // -------------------------------------------------
      // KEEP DEFAULT
      // -------------------------------------------------

      if (buttonInteraction.customId === "kaiworks_keep_default") {
        deleteAfterBuild = false;

        await buttonInteraction.update({
          content:
            "🔨 **KaiWorks sedang membangun server...**\n\n" +
            "📦 Default channels akan **dipertahankan**.\n\n" +
            "⏳ Mohon tunggu...",
          embeds: [],
          components: [],
        });

        collector.stop("keep");

        return;
      }
    });

    // =====================================================
    // COLLECTOR END
    // =====================================================

    collector.on("end", async (_collected, reason) => {
      // -------------------------------------------------
      // TIMEOUT
      // -------------------------------------------------

      if (reason === "time") {
        try {
          await interaction.editReply({
            content:
              "⏰ **KaiWorks setup dibatalkan karena waktu konfirmasi habis.**",
            embeds: [],
            components: [],
          });
        } catch (error) {
          console.error("[KaiWorks] Failed to edit timeout reply:", error);
        }

        return;
      }

      // -------------------------------------------------
      // CANCEL
      // -------------------------------------------------

      if (reason === "cancelled") {
        return;
      }

      // -------------------------------------------------
      // BUILD
      // -------------------------------------------------

      if (reason === "delete" || reason === "keep") {
        await performBuild({
          interaction,
          build,
          blueprint,
          defaultChannels,
          deleteAfterBuild,
        });
      }
    });

    return;
  }

  // =========================================================
  // TIDAK ADA DEFAULT CHANNEL
  // =========================================================

  await interaction.reply({
    content:
      "🔨 **KaiWorks sedang membangun server...**\n\n" + "⏳ Mohon tunggu...",
    ephemeral: true,
  });

  await performBuild({
    interaction,
    build,
    blueprint,
    defaultChannels: [],
    deleteAfterBuild: false,
  });
}

// =============================================================
// BUILD SERVER
// =============================================================

async function performBuild({
  interaction,
  build,
  blueprint,
  defaultChannels,
  deleteAfterBuild,
}) {
  let result;

  try {
    console.log(
      `[KaiWorks] Starting build ${build.buildCode} on guild ${interaction.guild.name}`
    );

    // =====================================================
    // BUILD SERVER
    // =====================================================

    try {
      result = await buildServer(interaction.guild, blueprint);

      // ==========================================
      // BUILD BERHASIL
      // ==========================================

      deleteBuild(build.buildCode);

      console.log(
        `[KaiWorks] Build Code ${build.buildCode} deleted after successful setup.`
      );
    } catch (error) {
      // ==========================================
      // BUILD GAGAL
      // ==========================================

      console.error("[KaiWorks] Build failed:", error);

      // JANGAN delete Build Code
    }
    console.log("[KaiWorks] Build completed successfully.");

    // =====================================================
    // SUCCESS EMBED
    // =====================================================

    const successEmbed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle("✅ KaiWorks Setup Complete")
      .setDescription(
        `Server **${interaction.guild.name}** berhasil dibangun menggunakan Build Code \`${build.buildCode}\`.`
      )
      .addFields(
        {
          name: "👤 Roles",

          value:
            `Created: **${result.rolesCreated}**\n` +
            `Existing: **${result.rolesExisting}**`,

          inline: true,
        },
        {
          name: "📁 Categories",
          value:
            `Created: **${result.categoriesCreated}**\n` +
            `Existing: **${result.categoriesExisting}**`,
          inline: true,
        },
        {
          name: "💬 Text Channels",
          value:
            `Created: **${result.textChannelsCreated}**\n` +
            `Existing: **${result.textChannelsExisting}**`,
          inline: true,
        },
        {
          name: "🔊 Voice Channels",
          value:
            `Created: **${result.voiceChannelsCreated}**\n` +
            `Existing: **${result.voiceChannelsExisting}**`,
          inline: true,
        }
      )
      .setFooter({
        text: "KaiWorks • Server Builder",
      })
      .setTimestamp();

    // =====================================================
    // DELETE MESSAGE
    // =====================================================

    if (deleteAfterBuild && defaultChannels.length > 0) {
      successEmbed.addFields({
        name: "🗑️ Default Channels",
        value: "Default channels akan dihapus dalam **5 detik**.",
        inline: false,
      });
    }

    // =====================================================
    // EDIT REPLY
    //
    // INI ADALAH EDIT TERAKHIR
    // SEBELUM CHANNEL DIHAPUS
    // =====================================================

    await interaction.editReply({
      content: "",
      embeds: [successEmbed],
      components: [],
    });

    // =====================================================
    // DELETE DEFAULT CHANNEL
    // =====================================================

    if (deleteAfterBuild && defaultChannels.length > 0) {
      console.log(
        "[KaiWorks] Waiting 5 seconds before deleting default channels..."
      );

      await delay(5000);

      // -------------------------------------------------
      // DELETE CHANNELS
      // -------------------------------------------------

      const deleteResult = await deleteChannels(defaultChannels);

      console.log(
        `[KaiWorks] Deleted ${deleteResult.deleted} default channel(s).`
      );

      if (deleteResult.failed > 0) {
        console.warn(
          `[KaiWorks] Failed to delete ${deleteResult.failed} default channel(s).`
        );
      }

      // -------------------------------------------------
      // DELETE EMPTY GENERAL CATEGORY
      // -------------------------------------------------

      await deleteEmptyDefaultCategories(interaction.guild);

      // -------------------------------------------------
      // JANGAN ADA editReply DI SINI
      // -------------------------------------------------

      return;
    }
  } catch (error) {
    console.error("[KaiWorks Build Error]", error);

    // =====================================================
    // ERROR REPLY
    // =====================================================

    try {
      await interaction.editReply({
        content:
          "❌ **KaiWorks gagal membangun server.**\n\n" +
          `\`\`\`\n${error.message}\n\`\`\``,
        embeds: [],
        components: [],
      });
    } catch (editError) {
      console.error("[KaiWorks] Failed to edit error reply:", editError);
    }
  }
}

// =============================================================
// DELETE EMPTY GENERAL CATEGORY
// =============================================================

async function deleteEmptyDefaultCategories(guild) {
  const categories = guild.channels.cache.filter(
    (channel) =>
      channel.type === ChannelType.GuildCategory &&
      channel.name.trim().toLowerCase() === "general"
  );

  for (const category of categories.values()) {
    try {
      const children = guild.channels.cache.filter(
        (channel) => channel.parentId === category.id
      );

      // Hanya hapus jika benar-benar kosong
      if (children.size === 0) {
        console.log(
          `[KaiWorks] Deleting empty default category: ${category.name}`
        );

        await category.delete("KaiWorks default category cleanup");
      }
    } catch (error) {
      console.error(
        `[KaiWorks] Failed to delete category ${category.name}:`,
        error
      );
    }
  }
}

// =============================================================
// DELAY
// =============================================================

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// =============================================================
// EXPORT COMMAND
// =============================================================

export default {
  data,
  execute,
};
