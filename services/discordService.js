import {createCategory} from "../builders/categoryBuilder.js";

import {createChannel} from "../builders/channelBuilder.js";

import {createRole} from "../builders/roleBuilder.js";

import {applyChannelPermissions} from "../builders/channelPermissionBuilder.js";

/**
 * Delete multiple channels
 */
export async function deleteChannels(channels) {
  const result = {
    deleted: 0,
    failed: 0,
  };

  for (const channel of channels) {
    try {
      await channel.delete("KaiWorks server setup");

      result.deleted++;
    } catch (error) {
      result.failed++;

      console.error(
        `[KaiWorks] Failed to delete channel ${channel.name}:`,
        error
      );
    }
  }

  return result;
}

/**
 * Build roles
 */
export async function buildRoles(guild, blueprint) {
  const result = {
    rolesCreated: 0,
    rolesExisting: 0,
  };

  if (!Array.isArray(blueprint.roles)) {
    return result;
  }

  for (const roleData of blueprint.roles) {
    const roleResult = await createRole(guild, roleData);

    if (roleResult.created) {
      result.rolesCreated++;
    } else {
      result.rolesExisting++;
    }
  }

  return result;
}

/**
 * Build complete Discord server
 */
export async function buildServer(guild, blueprint) {
  const result = {
    rolesCreated: 0,
    rolesExisting: 0,

    categoriesCreated: 0,
    categoriesExisting: 0,

    textChannelsCreated: 0,
    textChannelsExisting: 0,

    voiceChannelsCreated: 0,
    voiceChannelsExisting: 0,

    permissionsApplied: 0,
    permissionsSkipped: 0,
  };

  /*
    |--------------------------------------------------------------------------
    | 1. BUILD ROLES
    |--------------------------------------------------------------------------
    */

  const roleResult = await buildRoles(guild, blueprint);

  result.rolesCreated = roleResult.rolesCreated;

  result.rolesExisting = roleResult.rolesExisting;

  /*
    |--------------------------------------------------------------------------
    | 2. GET ROLES
    |--------------------------------------------------------------------------
    |
    | Kita ambil ulang roles setelah proses createRole.
    | Ini penting supaya role yang baru dibuat langsung
    | bisa digunakan untuk permission channel.
    |
    */

  const roles = guild.roles.cache;

  /*
    |--------------------------------------------------------------------------
    | 3. BUILD CATEGORIES
    |--------------------------------------------------------------------------
    */

  for (const categoryData of blueprint.categories) {
    const categoryResult = await createCategory(guild, categoryData);

    /*
        |--------------------------------------------------------------------------
        | CATEGORY STATISTICS
        |--------------------------------------------------------------------------
        */

    if (categoryResult.created) {
      result.categoriesCreated++;
    } else {
      result.categoriesExisting++;
    }

    /*
        |--------------------------------------------------------------------------
        | 4. BUILD CHANNELS
        |--------------------------------------------------------------------------
        */

    if (!Array.isArray(categoryData.channels)) {
      continue;
    }

    for (const channelData of categoryData.channels) {
      /*
            |--------------------------------------------------------------------------
            | CREATE / FIND CHANNEL
            |--------------------------------------------------------------------------
            */

      const channelResult = await createChannel(
        guild,
        channelData,
        categoryResult.channel
      );

      /*
            |--------------------------------------------------------------------------
            | CHANNEL STATISTICS
            |--------------------------------------------------------------------------
            */

      if (channelResult.created) {
        if (channelData.type === "text") {
          result.textChannelsCreated++;
        }

        if (channelData.type === "voice") {
          result.voiceChannelsCreated++;
        }
      } else {
        if (channelData.type === "text") {
          result.textChannelsExisting++;
        }

        if (channelData.type === "voice") {
          result.voiceChannelsExisting++;
        }
      }

      /*
            |--------------------------------------------------------------------------
            | 5. APPLY CHANNEL PERMISSIONS
            |--------------------------------------------------------------------------
            |
            | Permission akan tetap diterapkan walaupun channel
            | sudah ada sebelumnya.
            |
            */

      if (Array.isArray(channelData.permissions)) {
        const permissionResult = await applyChannelPermissions(
          channelResult.channel,
          channelData.permissions,
          roles
        );

        result.permissionsApplied += permissionResult.applied;

        result.permissionsSkipped += permissionResult.skipped;
      }
    }
  }

  /*
    |--------------------------------------------------------------------------
    | RETURN BUILD RESULT
    |--------------------------------------------------------------------------
    */

  return result;
}
