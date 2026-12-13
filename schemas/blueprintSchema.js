import {PermissionFlagsBits} from "discord.js";

/*
|--------------------------------------------------------------------------
| VALID PERMISSION NAMES
|--------------------------------------------------------------------------
*/

const VALID_PERMISSION_NAMES = [
  "Administrator",

  "ViewChannel",
  "ManageChannels",
  "ManageRoles",
  "ManageGuild",

  "SendMessages",
  "SendMessagesInThreads",

  "CreatePublicThreads",
  "CreatePrivateThreads",

  "ManageMessages",
  "ManageThreads",

  "EmbedLinks",
  "AttachFiles",
  "ReadMessageHistory",

  "MentionEveryone",
  "UseExternalEmojis",
  "UseExternalStickers",

  "Connect",
  "Speak",
  "MuteMembers",
  "DeafenMembers",
  "MoveMembers",

  "KickMembers",
  "BanMembers",
  "ModerateMembers",
];

/*
|--------------------------------------------------------------------------
| BLUEPRINT LIMITS
|--------------------------------------------------------------------------
|
| Batas ini penting supaya blueprint dari AI nantinya tidak menghasilkan
| server dengan jumlah object yang tidak masuk akal.
|
*/

const LIMITS = {
  maxRoles: 25,
  maxCategories: 30,
  maxChannelsPerCategory: 50,
  maxTotalChannels: 100,
};

/*
|--------------------------------------------------------------------------
| HELPER
|--------------------------------------------------------------------------
*/

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidPermissionName(permission) {
  return VALID_PERMISSION_NAMES.includes(permission);
}

/*
|--------------------------------------------------------------------------
| VALIDATE PERMISSION ARRAY
|--------------------------------------------------------------------------
*/

function validatePermissionArray(permissions, location, errors) {
  if (!Array.isArray(permissions)) {
    errors.push(`${location} harus berupa array.`);

    return;
  }

  for (const permission of permissions) {
    if (typeof permission !== "string") {
      errors.push(`${location} memiliki permission yang bukan string.`);

      continue;
    }

    if (!isValidPermissionName(permission)) {
      errors.push(
        `${location} memiliki permission "${permission}" yang tidak valid.`
      );
    }
  }
}

/*
|--------------------------------------------------------------------------
| VALIDATE CHANNEL PERMISSIONS
|--------------------------------------------------------------------------
*/

function validateChannelPermissions(channel, categoryName, errors) {
  if (channel.permissions === undefined) {
    return;
  }

  if (!Array.isArray(channel.permissions)) {
    errors.push(
      `Channel "${channel.name}" pada category "${categoryName}" permissions harus berupa array.`
    );

    return;
  }

  const permissionRoles = new Set();

  for (const permission of channel.permissions) {
    /*
        |--------------------------------------------------------------------------
        | OBJECT
        |--------------------------------------------------------------------------
        */

    if (
      !permission ||
      typeof permission !== "object" ||
      Array.isArray(permission)
    ) {
      errors.push(
        `Channel "${channel.name}" pada category "${categoryName}" memiliki permission object yang tidak valid.`
      );

      continue;
    }

    /*
        |--------------------------------------------------------------------------
        | ROLE
        |--------------------------------------------------------------------------
        */

    if (!isNonEmptyString(permission.role)) {
      errors.push(
        `Channel "${channel.name}" pada category "${categoryName}" memiliki permission role yang tidak valid.`
      );

      continue;
    }

    const normalizedRole = permission.role.trim().toLowerCase();

    /*
        |--------------------------------------------------------------------------
        | DUPLICATE ROLE
        |--------------------------------------------------------------------------
        */

    if (permissionRoles.has(normalizedRole)) {
      errors.push(
        `Channel "${channel.name}" pada category "${categoryName}" memiliki permission duplicate untuk role "${permission.role}".`
      );
    }

    permissionRoles.add(normalizedRole);

    /*
        |--------------------------------------------------------------------------
        | @everyone
        |--------------------------------------------------------------------------
        */

    if (normalizedRole === "@everyone") {
      // Valid.
    }

    /*
        |--------------------------------------------------------------------------
        | ALLOW
        |--------------------------------------------------------------------------
        */

    if (permission.allow !== undefined) {
      validatePermissionArray(
        permission.allow,
        `Channel "${channel.name}" role "${permission.role}" allow`,
        errors
      );
    }

    /*
        |--------------------------------------------------------------------------
        | DENY
        |--------------------------------------------------------------------------
        */

    if (permission.deny !== undefined) {
      validatePermissionArray(
        permission.deny,
        `Channel "${channel.name}" role "${permission.role}" deny`,
        errors
      );
    }

    /*
        |--------------------------------------------------------------------------
        | ALLOW / DENY CONFLICT
        |--------------------------------------------------------------------------
        */

    if (Array.isArray(permission.allow) && Array.isArray(permission.deny)) {
      const allowSet = new Set(permission.allow);

      for (const deniedPermission of permission.deny) {
        if (allowSet.has(deniedPermission)) {
          errors.push(
            `Channel "${channel.name}" role "${permission.role}" memiliki permission "${deniedPermission}" di allow dan deny sekaligus.`
          );
        }
      }
    }
  }
}

/*
|--------------------------------------------------------------------------
| VALIDATE ROLE
|--------------------------------------------------------------------------
*/

function validateRole(role, index, errors) {
  const prefix = `Role #${index + 1}`;

  if (!role || typeof role !== "object" || Array.isArray(role)) {
    errors.push(`${prefix} harus berupa object.`);

    return;
  }

  /*
    |--------------------------------------------------------------------------
    | NAME
    |--------------------------------------------------------------------------
    */

  if (!isNonEmptyString(role.name)) {
    errors.push(`${prefix} memiliki nama yang tidak valid.`);
  }

  /*
    |--------------------------------------------------------------------------
    | @everyone
    |--------------------------------------------------------------------------
    |
    | @everyone tidak boleh dibuat sebagai custom role.
    |
    */

  if (
    typeof role.name === "string" &&
    role.name.trim().toLowerCase() === "@everyone"
  ) {
    errors.push(
      `Role "${role.name}" tidak boleh dibuat melalui blueprint. @everyone adalah role bawaan Discord.`
    );
  }

  /*
    |--------------------------------------------------------------------------
    | COLOR
    |--------------------------------------------------------------------------
    */

  if (role.color !== undefined) {
    if (
      typeof role.color !== "string" ||
      !/^#[0-9A-Fa-f]{6}$/.test(role.color)
    ) {
      errors.push(
        `Role "${role.name}" memiliki color yang tidak valid. Gunakan format #RRGGBB.`
      );
    }
  }

  /*
    |--------------------------------------------------------------------------
    | PERMISSIONS
    |--------------------------------------------------------------------------
    */

  if (role.permissions !== undefined) {
    validatePermissionArray(
      role.permissions,
      `Role "${role.name}" permissions`,
      errors
    );

    /*
        |--------------------------------------------------------------------------
        | ADMINISTRATOR SAFETY
        |--------------------------------------------------------------------------
        */

    if (
      Array.isArray(role.permissions) &&
      role.permissions.includes("Administrator")
    ) {
      /*
            | Administrator adalah permission sangat berbahaya.
            | Untuk Phase 1.5 kita masih mengizinkan,
            | tetapi akan diberikan warning.
            |
            */

      console.warn(
        `[KaiWorks Security Warning] Role "${role.name}" memiliki Administrator permission.`
      );
    }
  }

  /*
    |--------------------------------------------------------------------------
    | HOIST
    |--------------------------------------------------------------------------
    */

  if (role.hoist !== undefined && typeof role.hoist !== "boolean") {
    errors.push(`Role "${role.name}" hoist harus berupa boolean.`);
  }

  /*
    |--------------------------------------------------------------------------
    | MENTIONABLE
    |--------------------------------------------------------------------------
    */

  if (role.mentionable !== undefined && typeof role.mentionable !== "boolean") {
    errors.push(`Role "${role.name}" mentionable harus berupa boolean.`);
  }
}

/*
|--------------------------------------------------------------------------
| VALIDATE CHANNEL
|--------------------------------------------------------------------------
*/

function validateChannel(channel, categoryName, channelIndex, errors) {
  const prefix = `Channel #${channelIndex + 1} pada category "${categoryName}"`;

  if (!channel || typeof channel !== "object" || Array.isArray(channel)) {
    errors.push(`${prefix} harus berupa object.`);

    return;
  }

  /*
    |--------------------------------------------------------------------------
    | NAME
    |--------------------------------------------------------------------------
    */

  if (!isNonEmptyString(channel.name)) {
    errors.push(`${prefix} memiliki nama yang tidak valid.`);
  }

  /*
    |--------------------------------------------------------------------------
    | TYPE
    |--------------------------------------------------------------------------
    */

  if (channel.type !== "text" && channel.type !== "voice") {
    errors.push(`${prefix} type harus "text" atau "voice".`);
  }

  /*
    |--------------------------------------------------------------------------
    | PERMISSIONS
    |--------------------------------------------------------------------------
    */

  validateChannelPermissions(channel, categoryName, errors);
}

/*
|--------------------------------------------------------------------------
| VALIDATE CATEGORY
|--------------------------------------------------------------------------
*/

function validateCategory(category, index, errors) {
  const prefix = `Category #${index + 1}`;

  if (!category || typeof category !== "object" || Array.isArray(category)) {
    errors.push(`${prefix} harus berupa object.`);

    return;
  }

  /*
    |--------------------------------------------------------------------------
    | NAME
    |--------------------------------------------------------------------------
    */

  if (!isNonEmptyString(category.name)) {
    errors.push(`${prefix} memiliki nama yang tidak valid.`);
  }

  /*
    |--------------------------------------------------------------------------
    | CHANNELS
    |--------------------------------------------------------------------------
    */

  if (!Array.isArray(category.channels)) {
    errors.push(`Category "${category.name}" channels harus berupa array.`);

    return;
  }

  /*
    |--------------------------------------------------------------------------
    | CHANNEL LIMIT
    |--------------------------------------------------------------------------
    */

  if (category.channels.length > LIMITS.maxChannelsPerCategory) {
    errors.push(
      `Category "${category.name}" memiliki terlalu banyak channel. Maksimal ${LIMITS.maxChannelsPerCategory}.`
    );
  }

  /*
    |--------------------------------------------------------------------------
    | DUPLICATE CHANNELS
    |--------------------------------------------------------------------------
    */

  const channelNames = new Set();

  category.channels.forEach((channel, channelIndex) => {
    validateChannel(channel, category.name, channelIndex, errors);

    if (isNonEmptyString(channel?.name)) {
      const normalizedName = channel.name.trim().toLowerCase();

      if (channelNames.has(normalizedName)) {
        errors.push(
          `Category "${category.name}" memiliki duplicate channel "${channel.name}".`
        );
      }

      channelNames.add(normalizedName);
    }
  });
}

/*
|--------------------------------------------------------------------------
| MAIN VALIDATOR
|--------------------------------------------------------------------------
*/

export function validateBlueprint(blueprint) {
  const errors = [];

  /*
    |--------------------------------------------------------------------------
    | ROOT
    |--------------------------------------------------------------------------
    */

  if (!blueprint || typeof blueprint !== "object" || Array.isArray(blueprint)) {
    return {
      valid: false,
      errors: ["Blueprint harus berupa object."],
    };
  }

  /*
    |--------------------------------------------------------------------------
    | VERSION
    |--------------------------------------------------------------------------
    */

  if (blueprint.version !== 1) {
    errors.push("Blueprint version harus 1.");
  }

  /*
    |--------------------------------------------------------------------------
    | SERVER
    |--------------------------------------------------------------------------
    */

  if (!blueprint.server || typeof blueprint.server !== "object") {
    errors.push("Blueprint server harus berupa object.");
  } else if (!isNonEmptyString(blueprint.server.name)) {
    errors.push("Nama server tidak boleh kosong.");
  }

  /*
    |--------------------------------------------------------------------------
    | ROLES
    |--------------------------------------------------------------------------
    */

  if (blueprint.roles !== undefined) {
    if (!Array.isArray(blueprint.roles)) {
      errors.push("Blueprint roles harus berupa array.");
    } else {
      if (blueprint.roles.length > LIMITS.maxRoles) {
        errors.push(
          `Blueprint memiliki terlalu banyak role. Maksimal ${LIMITS.maxRoles}.`
        );
      }

      const roleNames = new Set();

      blueprint.roles.forEach((role, index) => {
        validateRole(role, index, errors);

        if (isNonEmptyString(role?.name)) {
          const normalizedName = role.name.trim().toLowerCase();

          if (roleNames.has(normalizedName)) {
            errors.push(`Blueprint memiliki duplicate role "${role.name}".`);
          }

          roleNames.add(normalizedName);
        }
      });
    }
  }

  /*
    |--------------------------------------------------------------------------
    | CATEGORIES
    |--------------------------------------------------------------------------
    */

  if (!Array.isArray(blueprint.categories)) {
    errors.push("Blueprint categories harus berupa array.");
  } else {
    /*
        |--------------------------------------------------------------------------
        | CATEGORY LIMIT
        |--------------------------------------------------------------------------
        */

    if (blueprint.categories.length > LIMITS.maxCategories) {
      errors.push(
        `Blueprint memiliki terlalu banyak category. Maksimal ${LIMITS.maxCategories}.`
      );
    }

    /*
        |--------------------------------------------------------------------------
        | DUPLICATE CATEGORY
        |--------------------------------------------------------------------------
        */

    const categoryNames = new Set();

    blueprint.categories.forEach((category, index) => {
      validateCategory(category, index, errors);

      if (isNonEmptyString(category?.name)) {
        const normalizedName = category.name.trim().toLowerCase();

        if (categoryNames.has(normalizedName)) {
          errors.push(
            `Blueprint memiliki duplicate category "${category.name}".`
          );
        }

        categoryNames.add(normalizedName);
      }
    });
  }

  /*
    |--------------------------------------------------------------------------
    | TOTAL CHANNEL LIMIT
    |--------------------------------------------------------------------------
    */

  let totalChannels = 0;

  if (Array.isArray(blueprint.categories)) {
    for (const category of blueprint.categories) {
      if (Array.isArray(category?.channels)) {
        totalChannels += category.channels.length;
      }
    }
  }

  if (totalChannels > LIMITS.maxTotalChannels) {
    errors.push(
      `Blueprint memiliki terlalu banyak channel. Maksimal ${LIMITS.maxTotalChannels}.`
    );
  }

  /*
    |--------------------------------------------------------------------------
    | RESULT
    |--------------------------------------------------------------------------
    */

  return {
    valid: errors.length === 0,

    errors,
  };
}

/*
|--------------------------------------------------------------------------
| BLUEPRINT STATS
|--------------------------------------------------------------------------
*/

export function getBlueprintStats(blueprint) {
  let roles = 0;
  let categories = 0;
  let textChannels = 0;
  let voiceChannels = 0;

  if (Array.isArray(blueprint?.roles)) {
    roles = blueprint.roles.length;
  }

  if (Array.isArray(blueprint?.categories)) {
    categories = blueprint.categories.length;

    for (const category of blueprint.categories) {
      if (!Array.isArray(category.channels)) {
        continue;
      }

      for (const channel of category.channels) {
        if (channel.type === "text") {
          textChannels++;
        }

        if (channel.type === "voice") {
          voiceChannels++;
        }
      }
    }
  }

  return {
    roles,
    categories,
    textChannels,
    voiceChannels,

    totalChannels: textChannels + voiceChannels,
  };
}
