import Database from "better-sqlite3";
import path from "node:path";
import {fileURLToPath} from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const databasePath = path.join(__dirname, "kaiworks.sqlite");

const db = new Database(databasePath);

// SQLite performance & safety
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export default db;
