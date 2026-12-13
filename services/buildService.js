import {
  validateBlueprint,
  getBlueprintStats,
} from "../schemas/blueprintSchema.js";

import {analyzeBlueprintSafety} from "../utils/blueprintSafety.js";

import {createBuild, getBuildByCode} from "./buildCodeService.js";

/**
 * ============================================================
 * CREATE BUILD
 * ============================================================
 *
 * Dipakai nantinya oleh API / AI Generator
 * untuk menyimpan blueprint baru ke database.
 *
 * Build Code otomatis:
 * - KW-XXXXXXXX
 * - 8 huruf random
 * - berlaku 1 jam
 */
export function createBlueprintBuild(blueprint) {
  if (!blueprint) {
    return {
      success: false,
      error: "Blueprint tidak tersedia.",
    };
  }

  /*
   * --------------------------------------------------------
   * STEP 1
   * Validasi struktur blueprint
   * --------------------------------------------------------
   */
  const validation = validateBlueprint(blueprint);

  if (!validation.valid) {
    return {
      success: false,
      error: "Blueprint tidak valid.",
      errors: validation.errors,
    };
  }

  /*
   * --------------------------------------------------------
   * STEP 2
   * Security / Safety Analysis
   * --------------------------------------------------------
   */
  const safety = analyzeBlueprintSafety(blueprint);

  if (!safety.safe) {
    return {
      success: false,
      error: "Blueprint tidak aman.",
      errors: safety.errors,
      warnings: safety.warnings,
    };
  }

  /*
   * --------------------------------------------------------
   * STEP 3
   * Simpan ke SQLite
   * --------------------------------------------------------
   */
  try {
    const build = createBuild({
      blueprint,
    });

    return {
      success: true,

      buildCode: build.buildCode,

      createdAt: build.createdAt,

      expiresAt: build.expiresAt,

      blueprint,

      stats: getBlueprintStats(blueprint),

      warnings: safety.warnings,
    };
  } catch (error) {
    console.error("[KaiWorks BuildService] Failed to create build:", error);

    return {
      success: false,
      error: "Gagal menyimpan Build Code.",
    };
  }
}

/**
 * ============================================================
 * GET BUILD
 * ============================================================
 *
 * Dipakai oleh /setup.
 *
 * Flow:
 *
 * /setup KW-XXXXXXXX
 *          ↓
 * SQLite
 *          ↓
 * cek expiration
 *          ↓
 * validasi blueprint
 *          ↓
 * safety check
 *          ↓
 * return blueprint
 */
export function getBuild(buildCode) {
  /*
   * --------------------------------------------------------
   * STEP 1
   * Ambil Build dari SQLite
   * --------------------------------------------------------
   */
  const build = getBuildByCode(buildCode);

  if (!build) {
    return {
      success: false,
      error: "Build Code tidak ditemukan atau sudah expired.",
    };
  }

  /*
   * --------------------------------------------------------
   * STEP 2
   * Validasi Blueprint
   * --------------------------------------------------------
   */
  const validation = validateBlueprint(build.blueprint);

  if (!validation.valid) {
    return {
      success: false,
      error: "Blueprint tidak valid.",
      errors: validation.errors,
    };
  }

  /*
   * --------------------------------------------------------
   * STEP 3
   * Safety Analysis
   * --------------------------------------------------------
   */
  const safety = analyzeBlueprintSafety(build.blueprint);

  if (!safety.safe) {
    return {
      success: false,
      error: "Blueprint tidak aman.",
      errors: safety.errors,

      warnings: safety.warnings,
    };
  }

  /*
   * --------------------------------------------------------
   * STEP 4
   * Return data ke /setup
   * --------------------------------------------------------
   *
   * buildCode sengaja dikembalikan secara langsung
   * karena setup.js menggunakan:
   *
   * build.buildCode
   */
  return {
    success: true,

    buildCode: build.buildCode,

    blueprint: build.blueprint,

    stats: getBlueprintStats(build.blueprint),

    createdAt: build.createdAt,

    expiresAt: build.expiresAt,

    warnings: safety.warnings,
  };
}
