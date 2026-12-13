import {PermissionFlagsBits} from "discord.js";

// =============================================================
// GET PERMISSION FLAGS
// =============================================================

export function getPermissionFlags(permissions = []) {
  if (!Array.isArray(permissions)) {
    return [];
  }

  const flags = [];

  for (const permissionName of permissions) {
    const permission = PermissionFlagsBits[permissionName];

    if (permission !== undefined) {
      flags.push(permission);
    }
  }

  return flags;
}
