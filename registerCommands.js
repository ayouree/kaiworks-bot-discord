import "dotenv/config";

import {REST, Routes} from "discord.js";
import {runMigrations} from "./database/migrations.js";
import {loadCommands} from "./handlers/commandHandler.js";

const client = {
  commands: new Map(),
  commandData: [],
};

runMigrations();

await loadCommands(client);

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;

if (!token) {
  console.error("❌ DISCORD_TOKEN tidak ditemukan.");
  process.exit(1);
}

if (!clientId) {
  console.error("❌ CLIENT_ID tidak ditemukan.");
  process.exit(1);
}

const rest = new REST({version: "10"}).setToken(token);

try {
  console.log("🔄 Registering slash commands...");

  await rest.put(Routes.applicationCommands(clientId), {
    body: client.commandData,
  });

  console.log(
    `✅ Successfully registered ${client.commandData.length} commands.`
  );
} catch (error) {
  console.error("❌ Failed to register commands:", error);
}
