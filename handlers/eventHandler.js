import fs from "node:fs";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function loadEvents(client) {
  const eventsPath = path.join(__dirname, "..", "events");

  const eventFiles = fs
    .readdirSync(eventsPath)
    .filter((file) => file.endsWith(".js"));

  for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    const event = (await import(pathToFileURL(filePath).href)).default;

    if (!event?.name || !event?.execute) {
      console.warn(`[Event Warning] ${file} tidak memiliki name atau execute.`);
      continue;
    }

    const listener = async (...args) => {
      try {
        await event.execute(...args);
      } catch (error) {
        console.error(`[Event Error] ${event.name} (${file}):`, error);
      }
    };

    if (event.once) {
      client.once(event.name, listener);
    } else {
      client.on(event.name, listener);
    }

    console.log(`[Event Loaded] ${event.name}`);
  }
}
