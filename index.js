import "dotenv/config";

import {Client, GatewayIntentBits, ActivityType, Partials} from "discord.js";

import {loadCommands} from "./handlers/commandHandler.js";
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

await loadCommands(client);
await loadEvents(client);
runMigrations();
startCleanupService();
startApiServer();

client.on("error", (error) => {
  console.error("[Discord Client Error]", error);
});

await client.login(token);
client.once("ready", () => {
  client.user.setPresence({
    activities: [
      {
        name: "👁️ Watching Every Soul",
        type: ActivityType.Watching,
      },
    ],
    status: "online",
  });
});