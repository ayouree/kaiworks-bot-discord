import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";

import {getBuild} from "../services/buildService.js";
import {deleteBuild} from "../services/buildCodeService.js";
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
    .setTitle("⚙️ KaiWorks Server Setup")
    .setDescription(
      "KaiWorks siap membangun server ini.\n\n" +
        "**Apakah semua channel & role lama ingin dihapus?**\n" +
        "Channel dan role lama akan dihapus **sebelum** server dibangun.\n" +
        "Channel tempat command ini dijalankan akan dipertahankan " +
        "dan ditanyakan lagi setelah build selesai.\n\n" +
        "⚠️ Tindakan ini tidak dapat dibatalkan."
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
        name: `🗑️ Channel Lama (${existingChannels.length})`,
        value: formatChannelList(existingChannels),
      },
      {
        name: `👤 Role Lama (${existingRoles.length})`,
        value: formatRoleList(existingRoles),
      }
    )
    .setFooter({
      text: "KaiWorks • Server Builder",
    })
    .setTimestamp();

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("kaiworks_delete_default")
      .setLabel("Delete Old Channels & Roles")
      .setEmoji("🗑️")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(
        existingChannels.length === 0 && existingRoles.length === 0
      ),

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
    // DELETE OLD CHANNELS
    // -------------------------------------------------

    if (buttonInteraction.customId === "kaiworks_delete_default") {
      deleteAfterBuild = true;

      await buttonInteraction.update({
        content:
          "🔨 **KaiWorks sedang membangun server...**\n\n" +
          "🗑️ Channel dan role lama akan dihapus **sebelum** server dibangun.\n" +
          "📌 Channel tempat command ini dijalankan tidak ikut dihapus.\n\n" +
          "⏳ Mohon tunggu...",
        embeds: [],
        components: [],
      });

      collector.stop("delete");

      return;
    }

    // -------------------------------------------------
    // KEEP OLD CHANNELS
    // -------------------------------------------------

    if (buttonInteraction.customId === "kaiworks_keep_default") {
      deleteAfterBuild = false;

      await buttonInteraction.update({
        content:
          "🔨 **KaiWorks sedang membangun server...**\n\n" +
          "📦 Channel lama akan **dipertahankan**.\n\n" +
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
        existingChannels,
        existingRoles,
        deleteAfterBuild,
      });
    }
  });
}

// =============================================================
// BUILD SERVER
// =============================================================

async function performBuild({
  interaction,
  build,
  blueprint,
  existingChannels,
  existingRoles,
  deleteAfterBuild,
}) {
  let result;

  let deleteResult = null;

  let roleDeleteResult = null;

  try {
    console.log(
      `[KaiWorks] Starting build ${build.buildCode} on guild ${interaction.guild.name}`
    );

    // =====================================================
    // HAPUS CHANNEL & ROLE LAMA (SEBELUM BUILD)
    // =====================================================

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
      throw error;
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
    // INFO HAPUS CHANNEL LAMA
    // =====================================================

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
// EXPORT COMMAND
// =============================================================

export default {
  data,
  execute,
};
