const DANGEROUS_PERMISSIONS = [
  "Administrator",
  "ManageGuild",
  "ManageRoles",
  "ManageChannels",
  "BanMembers",
  "KickMembers",
  "ModerateMembers",
];

const MAX_DANGEROUS_ROLES = 3;

/**
 * Analyze dangerous permissions
 */
export function analyzeBlueprintSafety(blueprint) {
  const warnings = [];
  const errors = [];

  if (!blueprint) {
    errors.push("Blueprint tidak tersedia.");

    return {
      safe: false,
      warnings,
      errors,
    };
  }

  /*
    |--------------------------------------------------------------------------
    | COLLECT DECLARED ROLES
    |--------------------------------------------------------------------------
    */

  const declaredRoles = new Set();

  if (Array.isArray(blueprint.roles)) {
    for (const role of blueprint.roles) {
      if (typeof role?.name === "string") {
        declaredRoles.add(role.name.trim().toLowerCase());
      }
    }
  }

  /*
    |--------------------------------------------------------------------------
    | ANALYZE ROLES
    |--------------------------------------------------------------------------
    */

  let dangerousRoleCount = 0;

  if (Array.isArray(blueprint.roles)) {
    for (const role of blueprint.roles) {
      if (!Array.isArray(role?.permissions)) {
        continue;
      }

      const dangerousPermissions = role.permissions.filter((permission) =>
        DANGEROUS_PERMISSIONS.includes(permission)
      );

      if (dangerousPermissions.length === 0) {
        continue;
      }

      dangerousRoleCount++;

      warnings.push({
        type: "DANGEROUS_ROLE_PERMISSION",

        role: role.name,

        permissions: dangerousPermissions,

        message: `Role "${
          role.name
        }" memiliki permission sensitif: ${dangerousPermissions.join(", ")}.`,
      });
    }
  }

  /*
    |--------------------------------------------------------------------------
    | TOO MANY DANGEROUS ROLES
    |--------------------------------------------------------------------------
    */

  if (dangerousRoleCount > MAX_DANGEROUS_ROLES) {
    errors.push(
      `Blueprint memiliki ${dangerousRoleCount} role dengan permission sensitif. Maksimal ${MAX_DANGEROUS_ROLES}.`
    );
  }

  /*
    |--------------------------------------------------------------------------
    | ANALYZE CHANNEL PERMISSIONS
    |--------------------------------------------------------------------------
    */

  if (Array.isArray(blueprint.categories)) {
    for (const category of blueprint.categories) {
      if (!Array.isArray(category?.channels)) {
        continue;
      }

      for (const channel of category.channels) {
        if (!Array.isArray(channel?.permissions)) {
          continue;
        }

        for (const permission of channel.permissions) {
          if (!permission || typeof permission.role !== "string") {
            continue;
          }

          const roleName = permission.role.trim().toLowerCase();

          /*
                    |--------------------------------------------------------------------------
                    | UNKNOWN ROLE
                    |--------------------------------------------------------------------------
                    |
                    | @everyone adalah role bawaan Discord.
                    |
                    */

          if (roleName !== "@everyone" && !declaredRoles.has(roleName)) {
            errors.push({
              type: "UNKNOWN_ROLE_REFERENCE",
              channel: channel.name,
              role: permission.role,
              message: `Channel "${channel.name}" menggunakan role "${permission.role}" yang tidak didefinisikan di blueprint.`,
            });
          }

          /*
                    |--------------------------------------------------------------------------
                    | ADMINISTRATOR CHANNEL OVERRIDE
                    |--------------------------------------------------------------------------
                    */

          const allPermissions = [
            ...(Array.isArray(permission.allow) ? permission.allow : []),

            ...(Array.isArray(permission.deny) ? permission.deny : []),
          ];

          if (allPermissions.includes("Administrator")) {
            warnings.push({
              type: "ADMINISTRATOR_CHANNEL_PERMISSION",

              channel: channel.name,

              role: permission.role,

              message: `Channel "${channel.name}" memiliki Administrator permission override untuk role "${permission.role}".`,
            });
          }
        }
      }
    }
  }

  /*
    |--------------------------------------------------------------------------
    | FINAL RESULT
    |--------------------------------------------------------------------------
    */

  return {
    safe: errors.length === 0,

    warnings,
    errors,
  };
}
