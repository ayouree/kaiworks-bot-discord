import {ActionRowBuilder, ButtonBuilder, ButtonStyle} from "discord.js";

/**
 * Setelah build berhasil, tanyakan apakah channel
 * tempat user menjalankan command ingin dihapus.
 * Channel ini sengaja dipertahankan saat wipe
 * supaya balasan bot tetap bisa dikirim.
 */
export async function promptDeleteTriggerChannel({interaction, embed}) {
  const channel = interaction.channel;

  if (!channel) {
    return;
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("kaiworks_delete_trigger_channel")
      .setLabel("Delete This Channel")
      .setEmoji("🗑️")
      .setStyle(ButtonStyle.Danger),

    new ButtonBuilder()
      .setCustomId("kaiworks_keep_trigger_channel")
      .setLabel("Keep Channel")
      .setEmoji("📦")
      .setStyle(ButtonStyle.Secondary)
  );

  await interaction.editReply({
    content: "",
    embeds: [embed],
    components: [row],
  });

  const message = await interaction.fetchReply();

  const collector = message.createMessageComponentCollector({
    time: 60_000,
  });

  collector.on("collect", async (buttonInteraction) => {
    if (buttonInteraction.user.id !== interaction.user.id) {
      return buttonInteraction.reply({
        content:
          "❌ Hanya orang yang menjalankan command ini yang dapat menggunakan tombol ini.",
        ephemeral: true,
      });
    }

    if (buttonInteraction.customId === "kaiworks_keep_trigger_channel") {
      collector.stop("keep");

      return buttonInteraction.update({
        embeds: [embed],
        components: [],
      });
    }

    if (buttonInteraction.customId === "kaiworks_delete_trigger_channel") {
      collector.stop("delete");

      await buttonInteraction.update({
        embeds: [embed],
        components: [],
      });

      try {
        await channel.delete(
          "KaiWorks: hapus channel trigger setelah build selesai"
        );
      } catch (error) {
        console.error("[KaiWorks] Failed to delete trigger channel:", error);
      }
    }
  });

  collector.on("end", async (_collected, reason) => {
    if (reason !== "time") {
      return;
    }

    try {
      await interaction.editReply({
        embeds: [embed],
        components: [],
      });
    } catch (error) {
      console.error(
        "[KaiWorks] Failed to edit trigger channel prompt:",
        error
      );
    }
  });
}
