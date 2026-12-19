import express from "express";

import {ChannelType} from "discord.js";

import {createBlueprintBuild} from "../services/buildService.js";

import {getBuildByCode} from "../services/buildCodeService.js";

import {
  isValidBuildCodeFormat,
  normalizeBuildCode,
} from "../utils/buildCodeUtils.js";

import {generateBlueprint} from "../services/aiService.js";

import {apiAuth} from "./middleware/apiAuth.js";

const app = express();

const PORT = process.env.API_PORT || 3000;

/*
 * ============================================================
 * MIDDLEWARE
 * ============================================================
 */

app.use(
  express.json({
    limit: "1mb",
  })
);

/*
 * ============================================================
 * AUTENTIKASI API
 * ============================================================
 *
 * Semua endpoint /api/* membutuhkan header:
 *
 *   Authorization: Bearer <API_AUTH_TOKEN>
 *
 * API_AUTH_TOKEN diatur di .env. Lihat api/middleware/apiAuth.js.
 */

app.use("/api", apiAuth);

/*
 * ============================================================
 * HEALTH CHECK
 * ============================================================
 */

app.get("/api/health", (req, res) => {
  return res.json({
    success: true,
    service: "KaiWorks API",
    status: "online",
  });
});

/*
 * ============================================================
 * GUILD LIST & DETAIL
 * ============================================================
 */

function serializeGuild(guild) {
  return {
    id: guild.id,
    name: guild.name,
    icon: guild.icon,
    memberCount: guild.memberCount,
  };
}

app.get("/api/guilds", (req, res) => {
  const client = req.app.locals.client;

  if (!client) {
    return res
      .status(503)
      .json({success: false, error: "Bot client belum siap."});
  }

  const guilds = [...client.guilds.cache.values()].map(serializeGuild);

  return res.json({success: true, data: {guilds}});
});

app.get("/api/guilds/:guildId", (req, res) => {
  const client = req.app.locals.client;

  if (!client) {
    return res
      .status(503)
      .json({success: false, error: "Bot client belum siap."});
  }

  const guild = client.guilds.cache.get(req.params.guildId);

  if (!guild) {
    return res
      .status(404)
      .json({success: false, error: "Guild tidak ditemukan."});
  }

  const channels = [...guild.channels.cache.values()];

  return res.json({
    success: true,
    data: {
      guild: {
        ...serializeGuild(guild),
        ownerId: guild.ownerId,
        counts: {
          channels: channels.length,
          text: channels.filter((c) => c.type === ChannelType.GuildText).length,
          voice: channels.filter((c) => c.type === ChannelType.GuildVoice).length,
          categories: channels.filter(
            (c) => c.type === ChannelType.GuildCategory
          ).length,
          roles: guild.roles.cache.size,
        },
      },
    },
  });
});

/*
 * ============================================================
 * CREATE BUILD
 * ============================================================
 *
 * POST /api/build
 *
 * Body:
 *
 * {
 *     "blueprint": {
 *         ...
 *     }
 * }
 */

app.post("/api/build", (req, res) => {
  try {
    const {blueprint} = req.body;

    /*
     * ------------------------------------------------
     * Blueprint tidak tersedia
     * ------------------------------------------------
     */

    if (!blueprint) {
      return res.status(400).json({
        success: false,

        error: "Blueprint tidak tersedia.",
      });
    }

    /*
     * ------------------------------------------------
     * Create Build
     * ------------------------------------------------
     */

    const result = createBlueprintBuild(blueprint);

    /*
     * ------------------------------------------------
     * Build gagal
     * ------------------------------------------------
     */

    if (!result.success) {
      return res.status(400).json(result);
    }

    /*
     * ------------------------------------------------
     * Build berhasil
     * ------------------------------------------------
     */

    return res.status(201).json({
      success: true,

      buildCode: result.buildCode,

      createdAt: result.createdAt,

      expiresAt: result.expiresAt,

      stats: result.stats,

      warnings: result.warnings || [],
    });
  } catch (error) {
    console.error("[KaiWorks API] Create build error:", error);

    return res.status(500).json({
      success: false,

      error: "Internal server error.",
    });
  }
});

/*
 * ============================================================
 * CEK STATUS BUILD CODE
 * ============================================================
 *
 * GET /api/build/:code/status
 *
 * Dipakai website untuk memantau apakah Build Code masih ada.
 * Build Code yang sudah dipakai (atau kedaluwarsa) dihapus dari
 * database, jadi `exists: false` berarti kode sudah terpakai /
 * tidak berlaku lagi.
 */

app.get("/api/build/:code/status", (req, res) => {
  const buildCode = normalizeBuildCode(req.params.code);

  if (!isValidBuildCodeFormat(buildCode)) {
    return res.status(400).json({
      success: false,
      error: "Format Build Code tidak valid (contoh: KW-ABCDEFGH).",
    });
  }

  const build = getBuildByCode(buildCode);

  return res.json({
    success: true,
    buildCode,
    exists: Boolean(build),
    createdAt: build?.createdAt ?? null,
    expiresAt: build?.expiresAt ?? null,
  });
});

/*
 * ============================================================
 * AI BLUEPRINT GENERATOR
 * ============================================================
 *
 * POST /api/ai/generate
 */

app.post("/api/ai/generate", async (req, res) => {
  try {
    const {serverType, serverName, description} = req.body;

    if (!serverType) {
      return res.status(400).json({
        success: false,
        error: "serverType wajib diisi.",
      });
    }

    if (!serverName) {
      return res.status(400).json({
        success: false,
        error: "serverName wajib diisi.",
      });
    }

    if (!description) {
      return res.status(400).json({
        success: false,
        error: "description wajib diisi.",
      });
    }

    const blueprint = await generateBlueprint({
      serverType,
      serverName,
      description,
    });

    const result = createBlueprintBuild(blueprint);

    if (!result.success) {
      return res.status(400).json(result);
    }

    return res.status(201).json({
      success: true,

      buildCode: result.buildCode,

      createdAt: result.createdAt,

      expiresAt: result.expiresAt,

      stats: result.stats,

      warnings: result.warnings || [],

      blueprint,
    });
  } catch (error) {
    console.error("[KaiWorks AI] Generation error:", error);

    return res.status(500).json({
      success: false,

      error: error.message || "Gagal membuat blueprint.",
    });
  }
});

/*
 * ============================================================
 * START SERVER
 * ============================================================
 */

export function startApiServer(client) {
  app.locals.client = client;

  app.listen(PORT, () => {
    console.log(`[KaiWorks API] Server running on port ${PORT}`);
  });
}

export default app;
