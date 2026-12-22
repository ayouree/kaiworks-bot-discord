import "dotenv/config";

import {pathToFileURL} from "node:url";
import {REST, Routes} from "discord.js";
import {runMigrations} from "./database/migrations.js";
import {loadCommands} from "./handlers/commandHandler.js";

export async function registerCommands(commandData) {
  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.CLIENT_ID;

  if (!token) {
    console.error("❌ DISCORD_TOKEN tidak ditemukan.");
    return false;
  }

  if (!clientId) {
    console.error("❌ CLIENT_ID tidak ditemukan.");
    return false;
  }

  const rest = new REST({version: "10"}).setToken(token);

  try {
    console.log("🔄 Registering slash commands...");

    await rest.put(Routes.applicationCommands(clientId), {
      body: commandData,
    });

    console.log(
      `✅ Successfully registered ${commandData.length} commands.`
    );

    return true;
  } catch (error) {
    console.error("❌ Failed to register commands:", error);
    return false;
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const client = {
    commands: new Map(),
    commandData: [],
  };

  runMigrations();
  await loadCommands(client);

  const ok = await registerCommands(client.commandData);

  if (!ok) {
    process.exit(1);
  }
}
