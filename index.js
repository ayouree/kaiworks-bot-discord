import "dotenv/config";

import {Client, GatewayIntentBits, ActivityType, Partials} from "discord.js";

import {loadCommands} from "./handlers/commandHandler.js";
import {registerCommands} from "./registerCommands.js";
import { loadEvents } from "./handlers/eventHandler.js";
import {runMigrations} from "./database/migrations.js";
import { startCleanupService } from "./database/cleanupService.js";
import {startApiServer} from "./api/server.js";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});
const token = process.env.DISCORD_TOKEN;

if (!token) {
  console.error("❌ DISCORD_TOKEN tidak ditemukan di file .env");
  process.exit(1);
}

// Migrasi harus selesai sebelum command/event dimuat,
// karena service menyiapkan statement SQL saat module di-import.
runMigrations();
await loadCommands(client);
await registerCommands(client.commandData);
await loadEvents(client);
startCleanupService();
startApiServer(client);

client.on("error", (error) => {
  console.error("[Discord Client Error]", error);
});

await client.login(token);

const PRESENCE_UPDATE_INTERVAL = 5 * 60 * 1000; // 5 menit

function updatePresence() {
  const totalMembers = client.guilds.cache.reduce(
    (total, guild) => total + guild.memberCount,
    0
  );

  client.user.setPresence({
    activities: [
      {
        name: `👁️ Watching ${totalMembers.toLocaleString("en-US")} Soul's`,
        type: ActivityType.Watching,
      },
    ],
    status: "online",
  });
}

client.once("ready", () => {
  updatePresence();

  // Refresh activity berkala agar jumlah member selalu terbaru.
  setInterval(updatePresence, PRESENCE_UPDATE_INTERVAL);
});