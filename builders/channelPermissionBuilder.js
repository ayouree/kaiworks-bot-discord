import {PermissionFlagsBits} from "discord.js";

export async function applyChannelPermissions(channel, permissionData, roles) {
  if (!Array.isArray(permissionData)) {
    return {
      applied: 0,
      skipped: 0,
    };
  }

  const result = {
    applied: 0,
    skipped: 0,
  };

  for (const permission of permissionData) {
    /*
        |--------------------------------------------------------------------------
        | VALIDATE
        |--------------------------------------------------------------------------
        */

    if (!permission || typeof permission.role !== "string") {
      result.skipped++;
      continue;
    }

    /*
        |--------------------------------------------------------------------------
        | FIND ROLE
        |--------------------------------------------------------------------------
        */

    let role;

    /*
        |--------------------------------------------------------------------------
        | @everyone
        |--------------------------------------------------------------------------
        */

    if (permission.role.trim().toLowerCase() === "@everyone") {
      role = roles.find((existingRole) => existingRole.id === channel.guild.id);
    }

    /*
        |--------------------------------------------------------------------------
        | NORMAL ROLE
        |--------------------------------------------------------------------------
        */

    if (!role) {
      role = roles.find(
        (existingRole) =>
          existingRole.name.trim().toLowerCase() ===
          permission.role.trim().toLowerCase()
      );
    }

    /*
        |--------------------------------------------------------------------------
        | ROLE NOT FOUND
        |--------------------------------------------------------------------------
        */

    if (!role) {
      console.warn(
        `[KaiWorks] Role "${permission.role}" tidak ditemukan untuk channel "${channel.name}".`
      );

      result.skipped++;

      continue;
    }

    /*
        |--------------------------------------------------------------------------
        | BUILD OVERWRITE
        |--------------------------------------------------------------------------
        */

    const overwrite = {};

    /*
        |--------------------------------------------------------------------------
        | ALLOW
        |--------------------------------------------------------------------------
        */

    if (Array.isArray(permission.allow)) {
      for (const permissionName of permission.allow) {
        const flag = PermissionFlagsBits[permissionName];

        if (flag !== undefined) {
          overwrite[permissionName] = true;
        }
      }
    }

    /*
        |--------------------------------------------------------------------------
        | DENY
        |--------------------------------------------------------------------------
        */

    if (Array.isArray(permission.deny)) {
      for (const permissionName of permission.deny) {
        const flag = PermissionFlagsBits[permissionName];

        if (flag !== undefined) {
          overwrite[permissionName] = false;
        }
      }
    }

    /*
        |--------------------------------------------------------------------------
        | APPLY
        |--------------------------------------------------------------------------
        */

    try {
      await channel.permissionOverwrites.edit(role.id, overwrite, {
        reason: "KaiWorks channel permission setup",
      });

      console.log(
        `[KaiWorks] Permission applied: ${role.name} -> #${channel.name}`
      );

      console.log(`[KaiWorks] Overwrite for ${role.name}:`, overwrite);

      result.applied++;
    } catch (error) {
      console.error(
        `[KaiWorks] Failed to apply permissions for role "${role.name}" on channel "${channel.name}":`,
        error
      );

      result.skipped++;
    }
  }

  return result;
}
