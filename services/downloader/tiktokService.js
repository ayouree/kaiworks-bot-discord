import {tiktokDl, tiktokSave} from "social-dl/tiktok";

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const cooldowns = new Map();

const COOLDOWN_SECONDS = 15;
const MAX_PHOTO_ATTACHMENTS = 10;

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

function validateTikTokUrl(input) {
  let url;

  try {
    url = new URL(input);
  } catch {
    throw new Error("Link TikTok tidak valid.");
  }

  const hostname = url.hostname.toLowerCase();

  const isTikTok =
    hostname === "tiktok.com" || hostname.endsWith(".tiktok.com");

  if (url.protocol !== "https:" || !isTikTok) {
    throw new Error("Link yang dimasukkan bukan link TikTok.");
  }

  return url.toString();
}

function getCooldownKey(guildId, userId) {
  return `${guildId ?? "dm"}:${userId}`;
}

export function checkTikTokCooldown(guildId, userId) {
  const key = getCooldownKey(guildId, userId);
  const expiresAt = cooldowns.get(key);

  if (!expiresAt) {
    return {
      onCooldown: false,
      remaining: 0,
    };
  }

  const remaining = Math.ceil((expiresAt - Date.now()) / 1000);

  if (remaining <= 0) {
    cooldowns.delete(key);

    return {
      onCooldown: false,
      remaining: 0,
    };
  }

  return {
    onCooldown: true,
    remaining,
  };
}

export function setTikTokCooldown(guildId, userId) {
  const key = getCooldownKey(guildId, userId);

  cooldowns.set(key, Date.now() + COOLDOWN_SECONDS * 1000);
}

async function getFilesRecursively(directory) {
  const results = [];
  const entries = await fs.readdir(directory, {
    withFileTypes: true,
  });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      results.push(...(await getFilesRecursively(fullPath)));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }

  return results;
}

function getExtension(filePath) {
  return path.extname(filePath).toLowerCase();
}

async function validateDownloadedFiles(files, maxSize) {
  const validFiles = [];

  for (const filePath of files) {
    const stats = await fs.stat(filePath);

    if (!stats.isFile() || stats.size <= 0) {
      continue;
    }

    if (stats.size > maxSize) {
      continue;
    }

    validFiles.push({
      filePath,
      fileSize: stats.size,
    });
  }

  return validFiles;
}

export async function downloadTikTok(input, maxUploadSize) {
  const url = validateTikTokUrl(input);

  const tempDir = path.join(
    os.tmpdir(),
    `kaiworks-tiktok-${crypto.randomUUID()}`
  );

  await fs.mkdir(tempDir, {
    recursive: true,
  });

  const destination = path.join(tempDir, "tiktok-video.mp4");

  try {
    const metadata = await tiktokDl(url);

    if (!metadata) {
      throw new Error("Informasi postingan TikTok tidak berhasil ditemukan.");
    }

    await tiktokSave(url, destination, "NOWM");

    const downloadedFiles = await getFilesRecursively(tempDir);

    if (metadata.mediaType === "photo") {
      const imageFiles = downloadedFiles.filter((file) =>
        IMAGE_EXTENSIONS.has(getExtension(file))
      );

      if (imageFiles.length === 0) {
        throw new Error(
          "Slideshow berhasil dikenali, tetapi file fotonya tidak ditemukan."
        );
      }

      const validatedImages = await validateDownloadedFiles(
        imageFiles,
        maxUploadSize
      );

      if (validatedImages.length === 0) {
        throw new Error(
          "Tidak ada foto yang ukurannya sesuai dengan batas upload Discord."
        );
      }

      const selectedImages = validatedImages.slice(0, MAX_PHOTO_ATTACHMENTS);

      return {
        type: "photo",
        files: selectedImages,
        totalFiles: validatedImages.length,
        omittedFiles: Math.max(
          0,
          validatedImages.length - selectedImages.length
        ),
        tempDir,
        cleanup: async () => {
          await fs.rm(tempDir, {
            recursive: true,
            force: true,
          });
        },
      };
    }

    const videoFiles = downloadedFiles.filter(
      (file) => getExtension(file) === ".mp4"
    );

    if (videoFiles.length === 0) {
      throw new Error("File video tidak ditemukan setelah proses download.");
    }

    const validatedVideos = await validateDownloadedFiles(
      videoFiles,
      maxUploadSize
    );

    if (validatedVideos.length === 0) {
      throw new Error(
        "Ukuran video melebihi batas upload Discord atau file tidak valid."
      );
    }

    return {
      type: "video",
      files: [validatedVideos[0]],
      totalFiles: 1,
      omittedFiles: 0,
      tempDir,
      cleanup: async () => {
        await fs.rm(tempDir, {
          recursive: true,
          force: true,
        });
      },
    };
  } catch (error) {
    await fs
      .rm(tempDir, {
        recursive: true,
        force: true,
      })
      .catch(() => {});

    throw error;
  }
}
