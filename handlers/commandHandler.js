import fs from "node:fs";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Membaca file command secara rekursif.
function getCommandFiles(directory) {
  const entries = fs.readdirSync(directory, {
    withFileTypes: true,
  });

  return entries.flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return getCommandFiles(fullPath);
    }

    if (entry.isFile() && entry.name.endsWith(".js")) {
      return [fullPath];
    }

    return [];
  });
}

export async function loadCommands(client) {
  const commandsPath = path.join(__dirname, "..", "commands");

  const commandFiles = getCommandFiles(commandsPath).sort();

  client.commands = new Map();
  client.commandData = [];

  for (const filePath of commandFiles) {
    const relativePath = path.relative(commandsPath, filePath);

    try {
      const command = (await import(pathToFileURL(filePath).href)).default;

      if (!command?.data || !command?.execute) {
        console.warn(
          `[Command Warning] ${relativePath} tidak memiliki data atau execute.`
        );

        continue;
      }

      const commandName = command.data.name;

      if (client.commands.has(commandName)) {
        console.warn(`[Command Warning] Duplicate command: ${commandName}`);

        continue;
      }

      client.commands.set(commandName, command);
      client.commandData.push(command.data.toJSON());

      console.log(`[Command Loaded] /${commandName}`);
    } catch (error) {
      console.error(`[Command Error] Gagal memuat ${relativePath}:`, error);
    }
  }

  console.log(`Total commands: ${client.commands.size}`);
}
