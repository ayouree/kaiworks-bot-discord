import db from "../database/database.js";

import {
  generateBuildCode,
  normalizeBuildCode,
  isValidBuildCodeFormat,
} from "../utils/buildCodeUtils.js";

const BUILD_CODE_TTL = 60 * 60 * 1000;

/**
 * Membuat Build Code baru.
 *
 * Build Code hanya berlaku selama 1 jam.
 */
export function createBuild({blueprint}) {
  if (!blueprint) {
    throw new Error("Blueprint tidak boleh kosong.");
  }

  let buildCode;

  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = generateBuildCode();

    const existing = db
      .prepare(
        `
                SELECT id
                FROM builds
                WHERE build_code = ?
                LIMIT 1
            `
      )
      .get(candidate);

    if (!existing) {
      buildCode = candidate;
      break;
    }
  }

  if (!buildCode) {
    throw new Error("Gagal menghasilkan Build Code unik.");
  }

  const now = Date.now();
  const expiresAt = now + BUILD_CODE_TTL;

  const statement = db.prepare(`
        INSERT INTO builds (
            build_code,
            blueprint,
            created_at,
            expires_at
        )
        VALUES (?, ?, ?, ?)
    `);

  statement.run(buildCode, JSON.stringify(blueprint), now, expiresAt);

  return {
    success: true,
    buildCode,
    createdAt: now,
    expiresAt,
  };
}

/**
 * Mengambil Build berdasarkan Build Code.
 *
 * Build yang sudah expired tidak akan dikembalikan.
 */
export function getBuildByCode(buildCode) {
  const normalizedCode = normalizeBuildCode(buildCode);

  if (!isValidBuildCodeFormat(normalizedCode)) {
    return null;
  }

  const build = db
    .prepare(
      `
            SELECT
                id,
                build_code,
                blueprint,
                created_at,
                expires_at
            FROM builds
            WHERE build_code = ?
            LIMIT 1
        `
    )
    .get(normalizedCode);

  if (!build) {
    return null;
  }

  if (build.expires_at <= Date.now()) {
    deleteBuild(normalizedCode);

    return null;
  }

  let blueprint;

  try {
    blueprint = JSON.parse(build.blueprint);
  } catch (error) {
    console.error("[KaiWorks Database] Gagal membaca blueprint:", error);

    return null;
  }

  return {
    id: build.id,
    buildCode: build.build_code,
    blueprint,
    createdAt: build.created_at,
    expiresAt: build.expires_at,
  };
}

/**
 * Menghapus Build Code tertentu.
 */
export function deleteBuild(buildCode) {
  const normalizedCode = normalizeBuildCode(buildCode);

  if (!normalizedCode) {
    return {
      deleted: false,
    };
  }

  const result = db
    .prepare(
      `
            DELETE FROM builds
            WHERE build_code = ?
        `
    )
    .run(normalizedCode);

  return {
    deleted: result.changes > 0,
  };
}

/**
 * Menghapus semua Build Code
 * yang sudah melewati masa berlaku.
 */
export function cleanupExpiredBuilds() {
  const result = db
    .prepare(
      `
            DELETE FROM builds
            WHERE expires_at <= ?
        `
    )
    .run(Date.now());

  if (result.changes > 0) {
    console.log(
      `[KaiWorks Cleanup] ${result.changes} expired build(s) deleted.`
    );
  }

  return {
    deleted: result.changes,
  };
}

/**
 * Mendapatkan jumlah Build Code
 * yang masih aktif.
 */
export function getActiveBuildCount() {
  const result = db
    .prepare(
      `
            SELECT COUNT(*) AS count
            FROM builds
            WHERE expires_at > ?
        `
    )
    .get(Date.now());

  return result.count;
}
