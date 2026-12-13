import {Events} from "discord.js";

import {
  getAntiPhishingConfig,
  isAlreadyBannedByTrap,
  recordAntiPhishingBan,
} from "../services/security/antiPhishingService.js";

import {buildAntiPhishingEmbed} from "../commands/security/antiphishing.js";

// Mencegah beberapa pesan dari akun yang sama diproses bersamaan.
const processingUsers = new Set();

const DELETE_MESSAGE_SECONDS = 7 * 24 * 60 * 60;

export default {
  name: Events.MessageCreate,
  once: false,

  async execute(message) {
    try {
      if (!message.guild) return;
      if (message.author.bot) return;

      const config = getAntiPhishingConfig(message.guild.id);

      if (!config || !config.enabled) return;

      // Hanya memantau channel jebakan.
      if (message.channel.id !== config.channel_id) return;

      const userId = message.author.id;
      const guildId = message.guild.id;
      const processingKey = `${guildId}:${userId}`;

      if (processingUsers.has(processingKey)) return;

      if (isAlreadyBannedByTrap(guildId, userId)) {
        return;
      }

      processingUsers.add(processingKey);

      const reason =
        "Anti-Phishing Trap: Anggota mengirim pesan di channel Jangan Tulis Apapun!";

      console.warn(
        `[KaiWorks Anti-Phishing] Triggered by ${message.author.tag} (${userId})`
      );

      try {
        const member =
          message.member ?? (await message.guild.members.fetch(userId));

        // Ban dan hapus pesan akun dalam 7 hari terakhir.
        await member.ban({
          deleteMessageSeconds: DELETE_MESSAGE_SECONDS,
          reason,
        });

        // Counter hanya bertambah jika ban berhasil.
        const result = recordAntiPhishingBan(guildId, userId, reason);

        console.log(
          `[KaiWorks Anti-Phishing] Successfully banned ${message.author.tag}`
        );

        if (result.recorded && result.config) {
          const channel = await message.guild.channels
            .fetch(result.config.channel_id)
            .catch(() => null);

          if (channel?.isTextBased()) {
            const embedMessage = await channel.messages
              .fetch(result.config.message_id)
              .catch(() => null);

            if (embedMessage) {
              await embedMessage.edit({
                embeds: [buildAntiPhishingEmbed(result.config.total_bans)],
              });
            }
          }
        }
      } catch (error) {
        console.error(
          `[KaiWorks Anti-Phishing] Failed to ban ${message.author.tag}:`,
          error
        );

        // Jika ban gagal, hapus pesan pemicu agar tidak tetap tampil.
        await message.delete().catch(() => {});
      } finally {
        processingUsers.delete(processingKey);
      }
    } catch (error) {
      console.error("[KaiWorks Anti-Phishing] Event error:", error);
    }
  },
};
