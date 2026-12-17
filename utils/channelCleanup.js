import {ChannelType} from "discord.js";

/**
 * Ambil snapshot semua channel yang ada saat ini.
 * Snapshot dipakai supaya channel yang baru dibuat
 * oleh proses build tidak ikut terhapus.
 */
export function getExistingChannels(guild) {
  return [...guild.channels.cache.values()];
}

/**
 * Channel yang tidak boleh dihapus saat wipe:
 * channel tempat command dijalankan, plus parent-nya
 * jika command dijalankan di dalam thread.
 */
export function getProtectedChannelIds(channel) {
  const ids = new Set();

  if (!channel) {
    return ids;
  }

  ids.add(channel.id);

  if (channel.isThread() && channel.parentId) {
    ids.add(channel.parentId);
  }

  return ids;
}

/**
 * Format daftar channel menjadi teks embed.
 */
export function formatChannelList(channels, max = 10) {
  const lines = channels.slice(0, max).map((channel) => {
    const name = truncate(channel.name);

    if (channel.type === ChannelType.GuildCategory) {
      return `📁 ${name}`;
    }

    if (channel.isVoiceBased()) {
      return `🔊 ${name}`;
    }

    if (channel.isThread()) {
      return `🧵 ${name}`;
    }

    return `💬 ${name}`;
  });

  if (channels.length > max) {
    lines.push(`… dan ${channels.length - max} channel lainnya.`);
  }

  return lines.join("\n") || "Tidak ada channel lama.";
}

function truncate(text, max = 80) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Hapus channel lama.
 * - Thread dilewati (ikut terhapus bersama parent-nya).
 * - Channel biasa dihapus lebih dulu,
 *   category terakhir supaya tidak gagal karena masih berisi channel.
 */
export async function deleteExistingChannels(channels) {
  const result = {
    deleted: 0,
    failed: 0,
  };

  const targets = channels.filter((channel) => !channel.isThread());

  const ordered = [
    ...targets.filter((channel) => channel.type !== ChannelType.GuildCategory),
    ...targets.filter((channel) => channel.type === ChannelType.GuildCategory),
  ];

  for (const channel of ordered) {
    try {
      const fresh = channel.guild.channels.cache.get(channel.id);

      // Sudah tidak ada (mis. ikut terhapus bersama parent).
      if (!fresh) {
        continue;
      }

      await fresh.delete("KaiWorks: hapus channel lama sebelum build");

      result.deleted++;
    } catch (error) {
      result.failed++;

      console.error(
        `[KaiWorks] Failed to delete old channel ${channel.name}:`,
        error
      );
    }
  }

  return result;
}
