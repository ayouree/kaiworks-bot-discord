import db from "../database/database.js";

function normalizeEmoji(emoji) {
  // Mendukung Unicode emoji dan custom emoji Discord.
  const customEmoji = emoji.match(/^<a?:\w+:(\d+)>$/);

  return customEmoji ? customEmoji[1] : emoji;
}

export function setRoleEmoji(guildId, roleId, emoji) {
  const role = db
    .prepare(
      `
    SELECT role_id, type
    FROM self_roles
    WHERE guild_id = ? AND role_id = ?
  `
    )
    .get(guildId, roleId);

  if (!role) {
    throw new Error("Role tersebut belum terdaftar sebagai Self Role.");
  }

  if (role.type !== "single") {
    throw new Error("Emoji hanya dapat dipasang pada Single Role.");
  }

  const emojiKey = normalizeEmoji(emoji);

  const duplicate = db
    .prepare(
      `
    SELECT role_id
    FROM self_roles
    WHERE guild_id = ?
      AND type = 'single'
      AND emoji = ?
      AND role_id != ?
  `
    )
    .get(guildId, emojiKey, roleId);

  if (duplicate) {
    throw new Error("Emoji tersebut sudah digunakan oleh Single Role lain.");
  }

  db.prepare(
    `
    UPDATE self_roles
    SET emoji = ?
    WHERE guild_id = ? AND role_id = ?
  `
  ).run(emojiKey, guildId, roleId);
}

export function getSingleRolesByGroup(guildId, groupName) {
  return db
    .prepare(
      `
    SELECT role_id, group_name, emoji, panel_message_id
    FROM self_roles
    WHERE guild_id = ?
      AND type = 'single'
      AND group_name = ?
    ORDER BY role_id ASC
  `
    )
    .all(guildId, groupName);
}

export function saveSingleRolePanel(guildId, groupName, messageId) {
  db.prepare(
    `
    UPDATE self_roles
    SET panel_message_id = ?
    WHERE guild_id = ?
      AND type = 'single'
      AND group_name = ?
  `
  ).run(messageId, guildId, groupName);
}

export function getSingleRoleByReaction(guildId, messageId, emoji) {
  const emojiKey = normalizeEmoji(emoji);

  return db
    .prepare(
      `
    SELECT role_id, group_name
    FROM self_roles
    WHERE guild_id = ?
      AND type = 'single'
      AND panel_message_id = ?
      AND emoji = ?
    LIMIT 1
  `
    )
    .get(guildId, messageId, emojiKey);
}

export function getSingleRolesInGroup(guildId, groupName) {
  return db
    .prepare(
      `
    SELECT role_id
    FROM self_roles
    WHERE guild_id = ?
      AND type = 'single'
      AND group_name = ?
  `
    )
    .all(guildId, groupName);
}

export async function handleSingleRoleReaction(reaction, user, action) {
  try {
    if (user.bot) return;

    if (reaction.partial) {
      await reaction.fetch();
    }

    const message = reaction.message;

    if (!message.guild) return;

    const guild = message.guild;
    const roleData = getSingleRoleByReaction(
      guild.id,
      message.id,
      reaction.emoji.id ?? reaction.emoji.name
    );

    if (!roleData) return;

    const member = await guild.members.fetch(user.id);
    const role = await guild.roles.fetch(roleData.role_id);

    if (!role) return;

    const botMember = guild.members.me;

    if (!botMember?.permissions.has("ManageRoles")) {
      console.error(
        `[SelfRole] Bot tidak memiliki izin ManageRoles di ${guild.id}`
      );
      return;
    }

    if (role.managed || role.position >= botMember.roles.highest.position) {
      console.error(`[SelfRole] Bot tidak dapat mengelola role ${role.id}`);
      return;
    }

    if (action === "add") {
      const groupRoles = getSingleRolesInGroup(guild.id, roleData.group_name);

      const rolesToRemove = groupRoles
        .map((item) => item.role_id)
        .filter(
          (roleId) => roleId !== role.id && member.roles.cache.has(roleId)
        );

      if (rolesToRemove.length > 0) {
        await member.roles.remove(
          rolesToRemove,
          "Mengganti pilihan Single Role"
        );
      }

      if (!member.roles.cache.has(role.id)) {
        await member.roles.add(role, "Mengambil Single Role melalui reaction");
      }

      return;
    }

    if (action === "remove") {
      // Hanya hapus role yang terkait dengan emoji yang di-unreact.
      // Role lain dalam grup tidak akan ikut terhapus.
      if (member.roles.cache.has(role.id)) {
        await member.roles.remove(
          role,
          "Menghapus Single Role melalui unreact"
        );
      }
    }
  } catch (error) {
    console.error("[SelfRole Reaction Error]", error);
  }
}
