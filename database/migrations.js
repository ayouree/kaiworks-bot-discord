import db from "./database.js";

export function runMigrations() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS builds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      build_code TEXT NOT NULL UNIQUE,
      blueprint TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_builds_expires_at
    ON builds(expires_at);

    -- ECONOMY USERS
    CREATE TABLE IF NOT EXISTS economy_users (
      user_id TEXT PRIMARY KEY,
      balance INTEGER NOT NULL DEFAULT 0
        CHECK (balance >= 0),
      last_daily_period INTEGER DEFAULT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ECONOMY TRANSACTION HISTORY
    CREATE TABLE IF NOT EXISTS economy_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      description TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),

      FOREIGN KEY (user_id)
        REFERENCES economy_users(user_id)
        ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_economy_transactions_user
    ON economy_transactions(user_id);

    CREATE INDEX IF NOT EXISTS idx_economy_transactions_created
    ON economy_transactions(created_at);
  

-- MINIGAME TRANSACTIONS
CREATE TABLE IF NOT EXISTS economy_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  user_id TEXT NOT NULL,

  game_type TEXT NOT NULL,

  stake INTEGER NOT NULL CHECK (stake > 0),

  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'settled')),

  outcome TEXT DEFAULT NULL,

  payout INTEGER NOT NULL DEFAULT 0,

  created_at INTEGER NOT NULL DEFAULT (unixepoch()),

  settled_at INTEGER DEFAULT NULL,

  FOREIGN KEY (user_id)
    REFERENCES economy_users(user_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_economy_games_user
ON economy_games(user_id);

CREATE INDEX IF NOT EXISTS idx_economy_games_status
ON economy_games(status);


CREATE TABLE IF NOT EXISTS multiplayer_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  game_type TEXT NOT NULL
    CHECK (game_type IN ('bgk', 'dice', 'coinflip')),

  challenger_id TEXT NOT NULL,
  opponent_id TEXT NOT NULL,

  stake INTEGER NOT NULL CHECK (stake > 0),

  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'settled')),

  challenger_choice TEXT DEFAULT NULL,
  opponent_choice TEXT DEFAULT NULL,

  outcome TEXT DEFAULT NULL,

  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  expires_at INTEGER NOT NULL,

  settled_at INTEGER DEFAULT NULL,

  CHECK (challenger_id <> opponent_id),

  FOREIGN KEY (challenger_id)
    REFERENCES economy_users(user_id),

  FOREIGN KEY (opponent_id)
    REFERENCES economy_users(user_id)
);

CREATE INDEX IF NOT EXISTS idx_multiplayer_games_status
ON multiplayer_games(status);

CREATE INDEX IF NOT EXISTS idx_multiplayer_games_players
ON multiplayer_games(challenger_id, opponent_id);

-- FISHING INVENTORY
    CREATE TABLE IF NOT EXISTS economy_inventory (
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0
        CHECK (quantity >= 0),

      PRIMARY KEY (user_id, item_id),

FOREIGN KEY (user_id)
        REFERENCES economy_users(user_id)
        ON DELETE CASCADE
    );

CREATE INDEX IF NOT EXISTS idx_economy_inventory_user
    ON economy_inventory(user_id);

-- FISHING COOLDOWNS
    CREATE TABLE IF NOT EXISTS economy_fishing_cooldowns (
      user_id TEXT PRIMARY KEY,
      last_fished_at INTEGER NOT NULL,

FOREIGN KEY (user_id)
        REFERENCES economy_users(user_id)
        ON DELETE CASCADE
    );


CREATE TABLE IF NOT EXISTS economy_inventory (
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0
    CHECK (quantity >= 0),

  PRIMARY KEY (user_id, item_id),

  FOREIGN KEY (user_id)
    REFERENCES economy_users(user_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_economy_inventory_user
ON economy_inventory(user_id);

-- GUILD JOIN / LEAVE LOG SETTINGS
CREATE TABLE IF NOT EXISTS guild_log_settings (
  guild_id TEXT PRIMARY KEY,
  join_channel_id TEXT DEFAULT NULL,
  leave_channel_id TEXT DEFAULT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- =========================================
-- SELF ROLE SYSTEM
-- =========================================

CREATE TABLE IF NOT EXISTS self_roles (
  guild_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'multi'
    CHECK (type IN ('single', 'multi')),
  group_name TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),

  PRIMARY KEY (guild_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_self_roles_guild
ON self_roles(guild_id);

-- =========================================
-- FISHING PANEL (STICKY)
-- =========================================

CREATE TABLE IF NOT EXISTS fishing_panels (
  channel_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  message_id TEXT DEFAULT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- =========================================
-- VOICE 24/7
-- =========================================

CREATE TABLE IF NOT EXISTS voice_247_channels (
  guild_id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

    `);

  // Tambahan kolom untuk sistem Single Role Reaction
  const selfRoleColumns = new Set(
    db
      .prepare("PRAGMA table_info(self_roles)")
      .all()
      .map((column) => column.name)
  );

  if (!selfRoleColumns.has("emoji")) {
    db.exec(`
    ALTER TABLE self_roles
    ADD COLUMN emoji TEXT DEFAULT NULL;
  `);
  }

  if (!selfRoleColumns.has("panel_message_id")) {
    db.exec(`
    ALTER TABLE self_roles
    ADD COLUMN panel_message_id TEXT DEFAULT NULL;
  `);
  }

  db.exec(`
  CREATE INDEX IF NOT EXISTS idx_self_roles_panel
  ON self_roles(guild_id, panel_message_id);
`);

  // Izinkan game_type 'coinflip' pada database lama.
  const mpTableSql =
    db
      .prepare(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'multiplayer_games'"
      )
      .get()?.sql ?? "";

  if (mpTableSql && !mpTableSql.includes("'coinflip'")) {
    db.transaction(() => {
      db.exec(`
        ALTER TABLE multiplayer_games RENAME TO multiplayer_games_old;

        CREATE TABLE multiplayer_games (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          game_type TEXT NOT NULL
            CHECK (game_type IN ('bgk', 'dice', 'coinflip')),
          challenger_id TEXT NOT NULL,
          opponent_id TEXT NOT NULL,
          stake INTEGER NOT NULL CHECK (stake > 0),
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK (status IN ('pending', 'active', 'settled')),
          challenger_choice TEXT DEFAULT NULL,
          opponent_choice TEXT DEFAULT NULL,
          outcome TEXT DEFAULT NULL,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()),
          expires_at INTEGER NOT NULL,
          settled_at INTEGER DEFAULT NULL,
          CHECK (challenger_id <> opponent_id),
          FOREIGN KEY (challenger_id)
            REFERENCES economy_users(user_id),
          FOREIGN KEY (opponent_id)
            REFERENCES economy_users(user_id)
        );

        INSERT INTO multiplayer_games (
          id, game_type, challenger_id, opponent_id, stake, status,
          challenger_choice, opponent_choice, outcome, created_at,
          expires_at, settled_at
        )
        SELECT
          id, game_type, challenger_id, opponent_id, stake, status,
          challenger_choice, opponent_choice, outcome, created_at,
          expires_at, settled_at
        FROM multiplayer_games_old;

        DROP TABLE multiplayer_games_old;

        CREATE INDEX IF NOT EXISTS idx_multiplayer_games_status
        ON multiplayer_games(status);

        CREATE INDEX IF NOT EXISTS idx_multiplayer_games_players
        ON multiplayer_games(challenger_id, opponent_id);
      `);
    })();
  }

  // Recover unfinished games after bot restart.
  const recoverPendingGames = db.transaction(() => {
    const pendingGames = db
      .prepare(
        `
      SELECT id, user_id, game_type, stake
      FROM economy_games
      WHERE status = 'pending'
    `
      )
      .all();

    for (const game of pendingGames) {
      db.prepare(
        `
        UPDATE economy_users
        SET balance = balance + ?,
            updated_at = unixepoch()
        WHERE user_id = ?
      `
      ).run(game.stake, game.user_id);

      db.prepare(
        `
        INSERT INTO economy_transactions (
          user_id,
          type,
          amount,
          description
        )
        VALUES (?, ?, ?, ?)
      `
      ).run(
        game.user_id,
        "game_refund",
        game.stake,
        `${game.game_type} restart refund #${game.id}`
      );

      db.prepare(
        `
        UPDATE economy_games
        SET status = 'settled',
            outcome = 'draw',
            payout = stake,
            settled_at = unixepoch()
        WHERE id = ?
          AND status = 'pending'
      `
      ).run(game.id);
    }

    return pendingGames.length;
  });

  const recovered = recoverPendingGames();

  if (recovered > 0) {
    console.log(`[KaiWorks Economy] Recovered ${recovered} unfinished games.`);
  }

  console.log("[KaiWorks Database] Migrations completed.");
  console.log("[KaiWorks Economy] Economy tables ready.");
}
