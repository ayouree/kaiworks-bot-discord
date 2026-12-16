/**
 * Ambil snapshot role yang bisa dihapus saat ini.
 * Dilewati: @everyone, role managed (role bot/integrasi),
 * role milik bot sendiri, dan role di atas role tertinggi bot.
 */
export function getExistingRoles(guild) {
  const botMember = guild.members.me;

  const botHighestPosition = botMember?.roles?.highest?.position ?? 0;

  const botRoleIds = new Set(botMember?.roles?.cache?.keys() ?? []);

  return [...guild.roles.cache.values()].filter(
    (role) =>
      role.id !== guild.roles.everyone.id &&
      !role.managed &&
      !botRoleIds.has(role.id) &&
      role.position < botHighestPosition
  );
}

/**
 * Format daftar role menjadi teks embed.
 */
export function formatRoleList(roles, max = 10) {
  const lines = roles
    .slice(0, max)
    .map((role) => `👤 ${truncate(role.name)}`);

  if (roles.length > max) {
    lines.push(`… dan ${roles.length - max} role lainnya.`);
  }

  return lines.join("\n") || "Tidak ada role lama.";
}

function truncate(text, max = 80) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Hapus role lama.
 * Dilewati: @everyone, role managed (role bot/integrasi),
 * role milik bot sendiri, dan role yang posisinya
 * sama atau lebih tinggi dari role tertinggi bot.
 */
export async function deleteExistingRoles(guild, roles) {
  const result = {
    deleted: 0,
    failed: 0,
    skipped: 0,
  };

  const botMember = guild.members.me;

  const botHighestPosition = botMember?.roles?.highest?.position ?? 0;

  const botRoleIds = new Set(botMember?.roles?.cache?.keys() ?? []);

  for (const role of roles) {
    try {
      const fresh = guild.roles.cache.get(role.id);

      // Sudah tidak ada.
      if (!fresh) {
        continue;
      }

      const cannotDelete =
        fresh.id === guild.roles.everyone.id ||
        fresh.managed ||
        botRoleIds.has(fresh.id) ||
        fresh.position >= botHighestPosition;

      if (cannotDelete) {
        result.skipped++;
        continue;
      }

      await fresh.delete("KaiWorks: hapus role lama sebelum build");

      result.deleted++;
    } catch (error) {
      result.failed++;

      console.error(
        `[KaiWorks] Failed to delete old role ${role.name}:`,
        error
      );
    }
  }

  return result;
}
