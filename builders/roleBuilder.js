import {PermissionFlagsBits} from "discord.js";

// =============================================================
// CREATE ROLE
// =============================================================

export async function createRole(guild, roleData) {
  // =========================================================
  // VALIDASI NAMA
  // =========================================================

  const roleName = roleData?.name?.trim();

  if (!roleName) {
    throw new Error("Nama role tidak boleh kosong.");
  }

  // =========================================================
  // CEK ROLE YANG SUDAH ADA
  // =========================================================

  const existingRole = guild.roles.cache.find(
    (role) => role.name.toLowerCase() === roleName.toLowerCase()
  );

  if (existingRole) {
    return {
      role: existingRole,
      created: false,
    };
  }

  // =========================================================
  // VALIDASI PERMISSION
  // =========================================================

  const permissions = [];

  if (Array.isArray(roleData.permissions)) {
    for (const permissionName of roleData.permissions) {
      const permission = PermissionFlagsBits[permissionName];

      if (permission !== undefined) {
        permissions.push(permission);
      }
    }
  }

  // =========================================================
  // CREATE ROLE
  // =========================================================

  const role = await guild.roles.create({
    name: roleName,

    color: roleData.color || undefined,

    permissions,

    hoist: roleData.hoist === true,

    mentionable: roleData.mentionable === true,

    reason: "KaiWorks server setup",
  });

  // =========================================================
  // RETURN
  // =========================================================

  return {
    role,
    created: true,
  };
}
