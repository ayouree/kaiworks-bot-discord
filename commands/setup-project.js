import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";

import {
  validateBlueprint,
  getBlueprintStats,
} from "../schemas/blueprintSchema.js";
import {analyzeBlueprintSafety} from "../utils/blueprintSafety.js";
import {buildServer} from "../services/discordService.js";
import {
  getExistingChannels,
  getProtectedChannelIds,
  formatChannelList,
  deleteExistingChannels,
} from "../utils/channelCleanup.js";
import {
  getExistingRoles,
  formatRoleList,
  deleteExistingRoles,
} from "../utils/roleCleanup.js";
import {promptDeleteTriggerChannel} from "../utils/triggerChannelPrompt.js";

const MAX_BLUEPRINT_FILE_SIZE = 1024 * 1024; // 1 MB

const data = new SlashCommandBuilder()
  .setName("setup-project")
  .setDescription(
    "Build Discord server dengan mengupload file JSON blueprint dari AI."
  )
  .addAttachmentOption((option) =>
    option
      .setName("blueprint")
      .setDescription(
        "Upload file .json blueprint struktur server (dari ChatGPT, Gemini, dll)."
      )
      .setRequired(true)
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

async function execute(interaction) {
  if (!interaction.guild) {
    return interaction.reply({
      content: "❌ **KaiWorks hanya dapat digunakan di dalam server Discord.**",
      ephemeral: true,
    });
  }

  const attachment = interaction.options.getAttachment("blueprint", true);

  if (!isJsonAttachment(attachment)) {
    return interaction.reply({
      content:
        "❌ **Format file tidak didukung.**\n\n" +
        "Harap upload file dengan ekstensi `.json` (contoh: `server-blueprint.json`).",
      ephemeral: true,
    });
  }

  if (attachment.size > MAX_BLUEPRINT_FILE_SIZE) {
    return interaction.reply({
      content:
        "❌ **Ukuran file terlalu besar.**\n\n" +
        "Maksimal ukuran file blueprint adalah **1 MB**.",
      ephemeral: true,
    });
  }

  await interaction.deferReply({ephemeral: true});

  // =========================================================
  // DOWNLOAD & PARSE JSON
  // =========================================================

  let blueprint;

  try {
    const response = await fetch(attachment.url);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} saat mengunduh file.`);
    }

    const rawText = await response.text();
    const cleanedText = rawText.replace(/^\uFEFF/, "").trim();

    blueprint = JSON.parse(cleanedText);
  } catch (error) {
    console.error("[KaiWorks /setup-project JSON Error]", error);

    return interaction.editReply({
      content:
        "❌ **Gagal membaca file JSON.**\n\n" +
        "Pastikan isi file adalah JSON yang valid tanpa teks tambahan di luar format JSON.\n" +
        `\`\`\`\n${error.message}\n\`\`\``,
    });
  }

  // =========================================================
  // VALIDASI STRUKTUR BLUEPRINT
  // =========================================================

  const validation = validateBlueprint(blueprint);

  if (!validation.valid) {
    const formattedErrors = formatErrorList(validation.errors);

    return interaction.editReply({
      content:
        "❌ **Blueprint JSON tidak valid.**\n\n" +
        `**Detail Error:**\n${formattedErrors}`,
    });
  }

  // =========================================================
  // VALIDASI KEAMANAN BLUEPRINT
  // =========================================================

  const safety = analyzeBlueprintSafety(blueprint);

  if (!safety.safe) {
    const formattedErrors = formatErrorList(safety.errors);

    return interaction.editReply({
      content:
        "❌ **Blueprint ditolak oleh KaiWorks Safety Check.**\n\n" +
        `**Detail:**\n${formattedErrors}`,
    });
  }

  const stats = getBlueprintStats(blueprint);

  // =========================================================
  // CEK BOT PERMISSIONS
  // =========================================================

  const botMember = interaction.guild.members.me;

  if (!botMember) {
    return interaction.editReply({
      content:
        "❌ **KaiWorks tidak dapat menemukan member bot di server ini.**",
    });
  }

  if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
    return interaction.editReply({
      content:
        "❌ **KaiWorks membutuhkan permission `Manage Channels`.**\n\n" +
        "Berikan permission tersebut kepada bot lalu coba lagi.",
    });
  }

  if (
    stats.roles > 0 &&
    !botMember.permissions.has(PermissionFlagsBits.ManageRoles)
  ) {
    return interaction.editReply({
      content:
        "❌ **KaiWorks membutuhkan permission `Manage Roles` untuk membuat role dari blueprint.**\n\n" +
        "Berikan permission tersebut kepada bot lalu coba lagi.",
    });
  }

  // =========================================================
  // SNAPSHOT CHANNEL LAMA
  //
  // Channel tempat command dijalankan tidak ikut
  // dihapus supaya balasan bot tetap bisa dikirim.
  // =========================================================

  const protectedChannelIds = getProtectedChannelIds(interaction.channel);

  const existingChannels = getExistingChannels(interaction.guild).filter(
    (channel) => !protectedChannelIds.has(channel.id)
  );

  const existingRoles = getExistingRoles(interaction.guild);

  // =========================================================
  // KONFIRMASI (SELALU DITANYAKAN)
  // =========================================================

  let deleteAfterBuild = false;

  const confirmationEmbed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle("⚙️ KaiWorks Project Setup")
    .setDescription(
      `Blueprint **${blueprint.server.name}** valid dan siap dibangun!\n\n` +
        "**Apakah semua channel & role lama ingin dihapus?**\n" +
        "Channel dan role lama akan dihapus **sebelum** server dibangun.\n" +
        "Channel tempat command ini dijalankan akan dipertahankan " +
        "dan ditanyakan lagi setelah build selesai.\n\n" +
        "⚠️ Tindakan ini tidak dapat dibatalkan."
    )
    .addFields(
      {
        name: "📄 File",
        value: `\`${attachment.name}\``,
        inline: true,
      },
      {
        name: "👤 Roles",
        value: `${stats.roles}`,
        inline: true,
      },
      {
        name: "📁 Categories",
        value: `${stats.categories}`,
        inline: true,
      },
      {
        name: "💬 Text Channels",
        value: `${stats.textChannels}`,
        inline: true,
      },
      {
        name: "🔊 Voice Channels",
        value: `${stats.voiceChannels}`,
        inline: true,
      },
      {
        name: `🗑️ Channel Lama (${existingChannels.length})`,
        value: formatChannelList(existingChannels),
      },
      {
        name: `👤 Role Lama (${existingRoles.length})`,
        value: formatRoleList(existingRoles),
      }
    )
    .setFooter({
      text: "KaiWorks • JSON Blueprint Builder",
    })
    .setTimestamp();

  if (safety.warnings.length > 0) {
    const warningText = safety.warnings
      .slice(0, 5)
      .map((w) => `• ${w.message}`)
      .join("\n");

    confirmationEmbed.addFields({
      name: "⚠️ Security Warnings",
      value: warningText,
    });
  }

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("kaiworks_project_delete_default")
      .setLabel("Delete Old Channels & Roles")
      .setEmoji("🗑️")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(
        existingChannels.length === 0 && existingRoles.length === 0
      ),

    new ButtonBuilder()
      .setCustomId("kaiworks_project_keep_default")
      .setLabel("Keep Channels")
      .setEmoji("📦")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("kaiworks_project_cancel")
      .setLabel("Cancel")
      .setEmoji("❌")
      .setStyle(ButtonStyle.Secondary)
  );

  const message = await interaction.editReply({
    embeds: [confirmationEmbed],
    components: [buttons],
  });

  const collector = message.createMessageComponentCollector({
    time: 60_000,
  });

  collector.on("collect", async (buttonInteraction) => {
    if (buttonInteraction.user.id !== interaction.user.id) {
      return buttonInteraction.reply({
        content:
          "❌ Hanya orang yang menjalankan `/setup-project` yang dapat menggunakan tombol ini.",
        ephemeral: true,
      });
    }

    if (buttonInteraction.customId === "kaiworks_project_cancel") {
      collector.stop("cancelled");

      return buttonInteraction.update({
        content: "❌ **KaiWorks project setup dibatalkan.**",
        embeds: [],
        components: [],
      });
    }

    if (buttonInteraction.customId === "kaiworks_project_delete_default") {
      deleteAfterBuild = true;

      await buttonInteraction.update({
        content:
          "🔨 **KaiWorks sedang membangun server dari blueprint JSON...**\n\n" +
          "🗑️ Channel dan role lama akan dihapus **sebelum** server dibangun.\n" +
          "📌 Channel tempat command ini dijalankan tidak ikut dihapus.\n\n" +
          "⏳ Mohon tunggu...",
        embeds: [],
        components: [],
      });

      collector.stop("delete");
      return;
    }

    if (buttonInteraction.customId === "kaiworks_project_keep_default") {
      deleteAfterBuild = false;

      await buttonInteraction.update({
        content:
          "🔨 **KaiWorks sedang membangun server dari blueprint JSON...**\n\n" +
          "📦 Channel lama akan **dipertahankan**.\n\n" +
          "⏳ Mohon tunggu...",
        embeds: [],
        components: [],
      });

      collector.stop("keep");
    }
  });

  collector.on("end", async (_collected, reason) => {
    if (reason === "time") {
      try {
        await interaction.editReply({
          content:
            "⏰ **KaiWorks project setup dibatalkan karena waktu konfirmasi habis.**",
          embeds: [],
          components: [],
        });
      } catch (error) {
        console.error("[KaiWorks] Failed to edit timeout reply:", error);
      }

      return;
    }

    if (reason === "cancelled") {
      return;
    }

    if (reason === "delete" || reason === "keep") {
      await performProjectBuild({
        interaction,
        blueprint,
        fileName: attachment.name,
        existingChannels,
        existingRoles,
        deleteAfterBuild,
        warnings: safety.warnings,
      });
    }
  });
}

// =============================================================
// BUILD SERVER
// =============================================================

async function performProjectBuild({
  interaction,
  blueprint,
  fileName,
  existingChannels,
  existingRoles,
  deleteAfterBuild,
  warnings,
}) {
  let deleteResult = null;

  let roleDeleteResult = null;

  try {
    console.log(
      `[KaiWorks] Starting JSON project build (${fileName}) on guild ${interaction.guild.name}`
    );

    // =========================================================
    // HAPUS CHANNEL & ROLE LAMA (SEBELUM BUILD)
    // =========================================================

    if (deleteAfterBuild) {
      if (existingChannels.length > 0) {
        console.log(
          `[KaiWorks] Deleting ${existingChannels.length} old channel(s) before build...`
        );

        deleteResult = await deleteExistingChannels(existingChannels);

        console.log(
          `[KaiWorks] Deleted ${deleteResult.deleted} old channel(s).`
        );

        if (deleteResult.failed > 0) {
          console.warn(
            `[KaiWorks] Failed to delete ${deleteResult.failed} old channel(s).`
          );
        }
      }

      if (existingRoles.length > 0) {
        console.log(
          `[KaiWorks] Deleting ${existingRoles.length} old role(s) before build...`
        );

        roleDeleteResult = await deleteExistingRoles(
          interaction.guild,
          existingRoles
        );

        console.log(
          `[KaiWorks] Deleted ${roleDeleteResult.deleted} old role(s), ` +
            `skipped ${roleDeleteResult.skipped}.`
        );

        if (roleDeleteResult.failed > 0) {
          console.warn(
            `[KaiWorks] Failed to delete ${roleDeleteResult.failed} old role(s).`
          );
        }
      }
    }

    const result = await buildServer(interaction.guild, blueprint);

    console.log("[KaiWorks] JSON project build completed successfully.");

    const successEmbed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle("✅ KaiWorks Project Setup Complete")
      .setDescription(
        `Server **${interaction.guild.name}** berhasil dibangun dari blueprint **${blueprint.server.name}** (\`${fileName}\`).`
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
        },
        {
          name: "🔐 Permissions",
          value:
            `Applied: **${result.permissionsApplied}**\n` +
            `Skipped: **${result.permissionsSkipped}**`,
          inline: true,
        }
      )
      .setFooter({
        text: "KaiWorks • JSON Blueprint Builder",
      })
      .setTimestamp();

    if (warnings && warnings.length > 0) {
      const warningText = warnings
        .slice(0, 5)
        .map((w) => `• ${w.message}`)
        .join("\n");

      successEmbed.addFields({
        name: "⚠️ Security Warnings",
        value: warningText,
        inline: false,
      });
    }

    if (deleteResult) {
      successEmbed.addFields({
        name: "🗑️ Old Channels",
        value:
          `Deleted: **${deleteResult.deleted}**` +
          (deleteResult.failed > 0
            ? `\nFailed: **${deleteResult.failed}**`
            : ""),
        inline: false,
      });
    }

    if (roleDeleteResult) {
      successEmbed.addFields({
        name: "👤 Old Roles",
        value:
          `Deleted: **${roleDeleteResult.deleted}**` +
          (roleDeleteResult.skipped > 0
            ? `\nSkipped: **${roleDeleteResult.skipped}**`
            : "") +
          (roleDeleteResult.failed > 0
            ? `\nFailed: **${roleDeleteResult.failed}**`
            : ""),
        inline: false,
      });
    }

    if (deleteAfterBuild) {
      // =====================================================
      // TANYAKAN: HAPUS CHANNEL TRIGGER?
      // =====================================================

      await promptDeleteTriggerChannel({
        interaction,
        embed: successEmbed,
      });
    } else {
      await interaction.editReply({
        content: "",
        embeds: [successEmbed],
        components: [],
      });
    }
  } catch (error) {
    console.error("[KaiWorks Project Build Error]", error);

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
// HELPERS
// =============================================================

function isJsonAttachment(attachment) {
  const name = (attachment.name || "").toLowerCase();
  const contentType = (attachment.contentType || "").toLowerCase();

  return name.endsWith(".json") || contentType.includes("application/json");
}

function formatErrorList(errors) {
  const maxShown = 15;
  const list = Array.isArray(errors) ? errors : [];

  const lines = list.slice(0, maxShown).map((error) => {
    if (typeof error === "string") {
      return `• ${error}`;
    }

    return `• ${error.message || JSON.stringify(error)}`;
  });

  if (list.length > maxShown) {
    lines.push(`• ...dan ${list.length - maxShown} error lainnya.`);
  }

  return lines.join("\n") || "• Error tidak diketahui.";
}

export default {
  data,
  execute,
};
