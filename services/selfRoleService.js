import db from "../database/database.js";

import {
  EmbedBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  StringSelectMenuBuilder,
} from "discord.js";

// =========================================
// DATABASE HELPERS
// =========================================

export function getSelfRoles(guildId) {
  return db
    .prepare(
      `
      SELECT guild_id, role_id, type, group_name, created_at
      FROM self_roles
      WHERE guild_id = ?
      ORDER BY type ASC, group_name ASC
    `
    )
    .all(guildId);
}

export function getSelfRole(guildId, roleId) {
  return db
    .prepare(
      `
      SELECT guild_id, role_id, type, group_name
      FROM self_roles
      WHERE guild_id = ? AND role_id = ?
    `
    )
    .get(guildId, roleId);
}

export function getSelfRolesByType(guildId, type) {
  return db
    .prepare(
      `
      SELECT guild_id, role_id, type, group_name
      FROM self_roles
      WHERE guild_id = ? AND type = ?
      ORDER BY group_name ASC
    `
    )
    .all(guildId, type);
}

export function getSelfRolesByGroup(guildId, groupName) {
  return db
    .prepare(
      `
      SELECT guild_id, role_id, type, group_name
      FROM self_roles
      WHERE guild_id = ?
        AND type = 'single'
        AND group_name = ?
      ORDER BY role_id ASC
    `
    )
    .all(guildId, groupName);
}

// =========================================
// REGISTER SELF ROLE
// =========================================

export function registerSelfRole(
  guildId,
  roleId,
  type = "multi",
  groupName = null
) {
  const result = db
    .prepare(
      `
      INSERT INTO self_roles (
        guild_id,
        role_id,
        type,
        group_name
      )
      VALUES (?, ?, ?, ?)
      ON CONFLICT(guild_id, role_id)
      DO UPDATE SET
        type = excluded.type,
        group_name = excluded.group_name
    `
    )
    .run(guildId, roleId, type, groupName);

  return result.changes > 0;
}

// =========================================
// UNREGISTER SELF ROLE
// =========================================

export function unregisterSelfRole(guildId, roleId) {
  return (
    db
      .prepare(
        `
        DELETE FROM self_roles
        WHERE guild_id = ? AND role_id = ?
      `
      )
      .run(guildId, roleId).changes > 0
  );
}

// =========================================
// ROLE VALIDATION
// =========================================

export async function validateBotRolePermission(guild, role) {
  const botMember = guild.members.me ?? (await guild.members.fetchMe());

  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return {
      valid: false,
      message: "Bot membutuhkan permission **Manage Roles**.",
    };
  }

  if (
    !role ||
    role.id === guild.id ||
    role.managed ||
    role.position >= botMember.roles.highest.position
  ) {
    return {
      valid: false,
      message:
        "Bot tidak dapat mengelola role tersebut. Periksa hierarki role bot.",
    };
  }

  return {
    valid: true,
    botMember,
  };
}

// =========================================
// DM NOTIFICATION
// =========================================

async function sendRoleNotification(interaction, action, roles) {
  if (roles.length === 0) return false;

  const isAdding = action === "add";

  const chunks = [];
  let currentChunk = [];

  for (const role of roles) {
    const line = `• ${role.name}`;
    const currentLength = currentChunk.join("\n").length;

    if (currentLength + line.length > 900) {
      chunks.push(currentChunk);
      currentChunk = [];
    }

    currentChunk.push(line);
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  const embed = new EmbedBuilder()
    .setColor(isAdding ? 0x57f287 : 0xed4245)
    .setTitle(
      isAdding ? "🎉 Role Successfully Added!" : "👋 Role Successfully Removed!"
    )
    .setDescription(
      isAdding
        ? `Role berikut berhasil ditambahkan di **${interaction.guild.name}**:`
        : `Role berikut berhasil dilepas dari akunmu di **${interaction.guild.name}**:`
    )
    .setTimestamp();

  chunks.forEach((chunk, index) => {
    embed.addFields({
      name:
        chunks.length > 1
          ? `Roles (${index + 1}/${chunks.length})`
          : isAdding
          ? "Added Roles"
          : "Removed Roles",
      value: chunk.join("\n"),
    });
  });

  try {
    await interaction.user.send({
      embeds: [embed],
    });

    return true;
  } catch {
    console.log(
      `[Self Role] DM tidak dapat dikirim ke ${interaction.user.tag}.`
    );

    return false;
  }
}

// =========================================
// GET AVAILABLE MULTI ROLES
// =========================================

async function getAvailableMultiRoles(guild) {
  const registeredRoles = getSelfRolesByType(guild.id, "multi");
  const availableRoles = [];

  for (const item of registeredRoles) {
    const role = await guild.roles.fetch(item.role_id).catch(() => null);

    if (!role) continue;

    const validation = await validateBotRolePermission(guild, role);

    if (validation.valid) {
      availableRoles.push(role);
    }
  }

  return availableRoles;
}

// =========================================
// BUILD PRIVATE MULTI ROLE MENU
// =========================================

function buildMultiRoleMenu(availableRoles, member) {
  const options = availableRoles.map((role) => ({
    label: role.name.slice(0, 100),
    value: role.id,
    description: `Multi Role: ${role.name}`.slice(0, 100),
    default: member.roles.cache.has(role.id),
  }));

  const menu = new StringSelectMenuBuilder()
    .setCustomId("selfrole:multi:select")
    .setPlaceholder("☑️ Pilih role yang ingin kamu miliki")
    .setMinValues(0)
    .setMaxValues(availableRoles.length)
    .addOptions(options);

  return new ActionRowBuilder().addComponents(menu);
}

// =========================================
// OPEN PRIVATE MULTI ROLE MENU
// =========================================

export async function handleMultiRoleOpen(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({
      content: "❌ Fitur ini hanya bisa digunakan di server.",
      ephemeral: true,
    });
  }

  try {
    const guild = interaction.guild;
    const member = await guild.members.fetch(interaction.user.id);

    const availableRoles = await getAvailableMultiRoles(guild);

    if (availableRoles.length === 0) {
      return interaction.reply({
        content: "❌ Tidak ada Multi Role yang dapat dikelola saat ini.",
        ephemeral: true,
      });
    }

    if (availableRoles.length > 25) {
      return interaction.reply({
        content: "❌ Maksimal 25 role dalam satu panel Multi Role.",
        ephemeral: true,
      });
    }

    const row = buildMultiRoleMenu(availableRoles, member);

    return interaction.reply({
      content: [
        "☑️ **Pengaturan Multi Role**",
        "",
        "Pilih role yang ingin kamu miliki.",
        "Role yang sudah kamu punya akan otomatis tercentang.",
        "",
        "Hilangkan centang pada role untuk melepasnya.",
        "Pilihanmu akan langsung diterapkan setelah menu dikirim.",
      ].join("\n"),
      components: [row],
      ephemeral: true,
    });
  } catch (error) {
    console.error("[Multi Role Open Error]", error);

    return interaction.reply({
      content: "❌ Gagal membuka pengaturan Multi Role.",
      ephemeral: true,
    });
  }
}

// =========================================
// RECONCILE MULTI ROLE SELECTION
// =========================================

async function reconcileMultiRoleSelection(interaction, selectedRoleIds) {
  const guild = interaction.guild;
  const member = await guild.members.fetch(interaction.user.id);

  const botMember = guild.members.me ?? (await guild.members.fetchMe());

  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return {
      added: [],
      removed: [],
      skipped: [],
      error: "Bot membutuhkan permission **Manage Roles**.",
    };
  }

  const registeredRoles = getSelfRolesByType(guild.id, "multi");
  const registeredRoleIds = new Set(
    registeredRoles.map((item) => item.role_id)
  );

  const selectedSet = new Set(
    selectedRoleIds.filter((roleId) => registeredRoleIds.has(roleId))
  );

  const added = [];
  const removed = [];
  const skipped = [];

  for (const item of registeredRoles) {
    const role = await guild.roles.fetch(item.role_id).catch(() => null);

    if (
      !role ||
      role.id === guild.id ||
      role.managed ||
      role.position >= botMember.roles.highest.position
    ) {
      skipped.push(item.role_id);
      continue;
    }

    const shouldHaveRole = selectedSet.has(role.id);
    const alreadyHasRole = member.roles.cache.has(role.id);

    // Tidak perlu melakukan perubahan jika status role sudah sesuai.
    if (shouldHaveRole === alreadyHasRole) {
      continue;
    }

    try {
      if (shouldHaveRole) {
        await member.roles.add(role, "Multi Role checkbox selection");
        added.push(role);
      } else {
        await member.roles.remove(role, "Multi Role checkbox selection");
        removed.push(role);
      }
    } catch (error) {
      console.error(`[Multi Role] Gagal memperbarui role ${role.name}:`, error);

      skipped.push(role.id);
    }
  }

  return {
    added,
    removed,
    skipped,
    error: null,
  };
}

// =========================================
// SINGLE ROLE HANDLER
// =========================================

export async function handleSingleRoleSelect(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({
      content: "❌ Fitur ini hanya bisa digunakan di server.",
      ephemeral: true,
    });
  }

  await interaction.deferReply({
    ephemeral: true,
  });

  try {
    const isAdding = interaction.customId === "take_role_single";
    const selectedRoleId = interaction.values[0];

    const selectedRole = getSelfRole(interaction.guild.id, selectedRoleId);

    if (
      !selectedRole ||
      selectedRole.type !== "single" ||
      !selectedRole.group_name
    ) {
      return interaction.editReply(
        "❌ Role tidak terdaftar sebagai Single Role."
      );
    }

    const guild = interaction.guild;
    const member = await guild.members.fetch(interaction.user.id);

    const groupRoles = getSelfRolesByGroup(guild.id, selectedRole.group_name);

    const botMember = guild.members.me ?? (await guild.members.fetchMe());

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.editReply(
        "❌ Bot membutuhkan permission **Manage Roles**."
      );
    }

    const selectedRoleObject = await guild.roles
      .fetch(selectedRoleId)
      .catch(() => null);

    if (
      !selectedRoleObject ||
      selectedRoleObject.managed ||
      selectedRoleObject.position >= botMember.roles.highest.position
    ) {
      return interaction.editReply(
        "❌ Bot tidak dapat mengelola role tersebut. Periksa hierarki role bot."
      );
    }

    const succeeded = [];
    const skipped = [];

    if (isAdding) {
      // Lepas role lain dari grup yang sama.
      for (const item of groupRoles) {
        if (item.role_id === selectedRoleId) continue;

        if (!member.roles.cache.has(item.role_id)) continue;

        const oldRole = await guild.roles.fetch(item.role_id).catch(() => null);

        if (
          !oldRole ||
          oldRole.managed ||
          oldRole.position >= botMember.roles.highest.position
        ) {
          skipped.push(item.role_id);
          continue;
        }

        try {
          await member.roles.remove(
            oldRole,
            `Single Role group: ${selectedRole.group_name}`
          );

          succeeded.push({
            role: oldRole,
            action: "remove",
          });
        } catch (error) {
          console.error("[Single Role Remove Error]", error);
          skipped.push(item.role_id);
        }
      }

      // Tambahkan role yang dipilih jika belum dimiliki.
      if (!member.roles.cache.has(selectedRoleId)) {
        try {
          await member.roles.add(
            selectedRoleObject,
            `Single Role group: ${selectedRole.group_name}`
          );

          succeeded.push({
            role: selectedRoleObject,
            action: "add",
          });
        } catch (error) {
          console.error("[Single Role Add Error]", error);
          skipped.push(selectedRoleId);
        }
      }
    } else {
      // Remove hanya role yang dipilih.
      if (member.roles.cache.has(selectedRoleId)) {
        try {
          await member.roles.remove(
            selectedRoleObject,
            "Single Role selection"
          );

          succeeded.push({
            role: selectedRoleObject,
            action: "remove",
          });
        } catch (error) {
          console.error("[Single Role Remove Error]", error);
          skipped.push(selectedRoleId);
        }
      }
    }

    if (succeeded.length === 0) {
      if (skipped.length > 0) {
        return interaction.editReply(
          "❌ Role tidak dapat diproses. Periksa permission dan hierarki role bot."
        );
      }

      return interaction.editReply(
        isAdding
          ? "ℹ️ Kamu sudah memiliki role tersebut."
          : "ℹ️ Kamu tidak memiliki role tersebut."
      );
    }

    const addedRoles = succeeded
      .filter((item) => item.action === "add")
      .map((item) => item.role);

    const removedRoles = succeeded
      .filter((item) => item.action === "remove")
      .map((item) => item.role);

    let dmSent = true;

    if (addedRoles.length > 0) {
      dmSent =
        (await sendRoleNotification(interaction, "add", addedRoles)) && dmSent;
    }

    if (removedRoles.length > 0) {
      dmSent =
        (await sendRoleNotification(interaction, "remove", removedRoles)) &&
        dmSent;
    }

    const result = succeeded
      .map((item) => {
        const emoji = item.action === "add" ? "🟢" : "🔴";
        const action = item.action === "add" ? "Ditambahkan" : "Dilepas";

        return `${emoji} **${item.role.name}** — ${action}`;
      })
      .join("\n");

    let response = `✅ Single Role berhasil diproses:\n${result}`;

    if (skipped.length > 0) {
      response += `\n\n⚠️ ${skipped.length} role dilewati karena tidak tersedia atau tidak dapat dikelola bot.`;
    }

    return interaction.editReply(response);
  } catch (error) {
    console.error("[Single Role Error]", error);

    return interaction.editReply(
      "❌ Terjadi kesalahan saat memproses Single Role."
    );
  }
}

// =========================================
// MULTI ROLE CHECKBOX HANDLER
// =========================================

export async function handleMultiRoleSelect(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({
      content: "❌ Fitur ini hanya bisa digunakan di server.",
      ephemeral: true,
    });
  }

  // Mengakui interaksi terlebih dahulu agar tidak timeout.
  await interaction.deferUpdate();

  try {
    const result = await reconcileMultiRoleSelection(
      interaction,
      interaction.values
    );

    if (result.error) {
      return interaction.editReply({
        content: `❌ ${result.error}`,
        components: [],
      });
    }

    // Kirim DM untuk role yang benar-benar berubah.
    let dmSent = true;

    if (result.added.length > 0) {
      dmSent =
        (await sendRoleNotification(interaction, "add", result.added)) &&
        dmSent;
    }

    if (result.removed.length > 0) {
      dmSent =
        (await sendRoleNotification(interaction, "remove", result.removed)) &&
        dmSent;
    }

    // Ambil ulang member untuk memastikan centang sesuai role aktual.
    const member = await interaction.guild.members.fetch(interaction.user.id);

    const availableRoles = await getAvailableMultiRoles(interaction.guild);

    const components =
      availableRoles.length > 0
        ? [buildMultiRoleMenu(availableRoles, member)]
        : [];

    const changes = [];

    if (result.added.length > 0) {
      changes.push(
        `🟢 **Ditambahkan:** ${result.added
          .map((role) => role.name)
          .join(", ")}`
      );
    }

    if (result.removed.length > 0) {
      changes.push(
        `🔴 **Dilepas:** ${result.removed.map((role) => role.name).join(", ")}`
      );
    }

    let response;

    if (changes.length > 0) {
      response = `✅ **Multi Role berhasil diperbarui!**\n\n${changes.join(
        "\n"
      )}`;
    } else {
      response =
        "ℹ️ Tidak ada perubahan role. Pilihanmu sudah sesuai dengan role yang dimiliki.";
    }

    if (result.skipped.length > 0) {
      response += `\n\n⚠️ ${result.skipped.length} role dilewati karena tidak tersedia atau tidak dapat dikelola bot.`;
    }

    if (result.added.length > 0 || result.removed.length > 0) {
      response += dmSent
        ? "\n\n📩 Konfirmasi perubahan dikirim melalui DM."
        : "\n\n⚠️ Role berhasil diproses, tetapi DM tidak dapat dikirim.";
    }

    response +=
      "\n\nKamu bisa mengubah pilihan lagi menggunakan menu di bawah.";

    return interaction.editReply({
      content: response,
      components,
    });
  } catch (error) {
    console.error("[Multi Role Error]", error);

    return interaction.editReply({
      content: "❌ Terjadi kesalahan saat memproses Multi Role.",
      components: [],
    });
  }
}
