import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} from "discord.js";

// ======================================================
// FORMAT COMMAND
// ======================================================

function formatCommand(command) {
  const data = command.data.toJSON();

  let result = `**/${data.name}**`;

  if (data.description) {
    result += `\n${data.description}`;
  }

  const options = data.options ?? [];

  for (const option of options) {
    // Subcommand
    if (option.type === 1) {
      result +=
        `\n└ \`/${data.name} ${option.name}\`` + ` — ${option.description}`;
    }

    // Subcommand Group
    if (option.type === 2) {
      result += `\n└ **${option.name}**`;

      for (const subcommand of option.options ?? []) {
        result +=
          `\n   └ \`/${data.name} ${option.name} ${subcommand.name}\`` +
          ` — ${subcommand.description}`;
      }
    }
  }

  return result;
}

// ======================================================
// EMBED BUILDER
// ======================================================

function createHelpEmbed(commands, page, totalPages) {
  const start = page * 5;
  const currentCommands = commands.slice(start, start + 5);

  const description = currentCommands.map(formatCommand).join("\n\n");

  return new EmbedBuilder()
    .setColor(0x2b2d31)
    .setAuthor({
      name: "KaiWorks",
      iconURL: null,
    })
    .setTitle("🛠️ Command Center")
    .setDescription(description || "Tidak ada command pada halaman ini.")
    .addFields({
      name: "📖 Informasi",
      value: "Gunakan tombol di bawah untuk melihat daftar command lainnya.",
    })
    .setFooter({
      text: `Page ${page + 1}/${totalPages} • ${
        commands.length
      } Commands Available`,
    })
    .setTimestamp();
}

// ======================================================
// BUTTON BUILDER
// ======================================================

function createButtons(page, totalPages) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("help_previous")
      .setLabel("Previous")
      .setEmoji("◀️")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page === 0),

    new ButtonBuilder()
      .setCustomId("help_next")
      .setLabel("Next")
      .setEmoji("▶️")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page >= totalPages - 1)
  );
}

// ======================================================
// COMMAND
// ======================================================

export default {
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("Menampilkan seluruh command KaiWorks."),

  async execute(interaction) {
    const commands = [...interaction.client.commands.values()]
      .filter((command) => command.data)
      .sort((a, b) => a.data.name.localeCompare(b.data.name));

    const COMMANDS_PER_PAGE = 5;

    const totalPages = Math.max(
      1,
      Math.ceil(commands.length / COMMANDS_PER_PAGE)
    );

    let currentPage = 0;

    const response = await interaction.reply({
      embeds: [createHelpEmbed(commands, currentPage, totalPages)],
      components: [createButtons(currentPage, totalPages)],
      ephemeral: true,
      fetchReply: true,
    });

    // Tidak perlu collector jika hanya satu halaman.
    if (totalPages <= 1) return;

    const collector = response.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 120_000,
    });

    collector.on("collect", async (buttonInteraction) => {
      // Hanya pengguna yang menjalankan /help
      // yang dapat menggunakan tombol.
      if (buttonInteraction.user.id !== interaction.user.id) {
        return buttonInteraction.reply({
          content:
            "Tombol ini hanya bisa digunakan oleh pengguna yang menjalankan /help.",
          ephemeral: true,
        });
      }

      if (buttonInteraction.customId === "help_previous") {
        currentPage = Math.max(0, currentPage - 1);
      }

      if (buttonInteraction.customId === "help_next") {
        currentPage = Math.min(totalPages - 1, currentPage + 1);
      }

      await buttonInteraction.update({
        embeds: [createHelpEmbed(commands, currentPage, totalPages)],
        components: [createButtons(currentPage, totalPages)],
      });
    });

    collector.on("end", async () => {
      await interaction
        .editReply({
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("help_previous_disabled")
                .setLabel("Previous")
                .setEmoji("◀️")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(true),

              new ButtonBuilder()
                .setCustomId("help_next_disabled")
                .setLabel("Next")
                .setEmoji("▶️")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(true)
            ),
          ],
        })
        .catch(() => {});
    });
  },
};
