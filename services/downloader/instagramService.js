import {instagramDl, instagramSave} from "social-dl/instagram";

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const MAX_PHOTO_ATTACHMENTS = 10;

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

const cooldowns = new Map();

const COOLDOWN_SECONDS = 20;

function validateInstagramUrl(input) {
  let url;

  try {
    url = new URL(input);
  } catch {
    throw new Error("URL Instagram tidak valid.");
  }

  const allowedHosts = [
    "instagram.com",
    "www.instagram.com",
    "m.instagram.com",
    "instagr.am",
    "www.instagr.am",
  ];

  if (
    url.protocol !== "https:" ||
    !allowedHosts.includes(url.hostname.toLowerCase())
  ) {
    throw new Error("Link yang dimasukkan bukan link Instagram.");
  }

  return url.toString();
}

function getCooldownKey(guildId, userId) {
  return `${guildId ?? "dm"}:${userId}`;
}

export function checkInstagramCooldown(guildId, userId) {
  const key = getCooldownKey(guildId, userId);
  const expiresAt = cooldowns.get(key);

  if (!expiresAt) {
    return {onCooldown: false, remaining: 0};
  }

  const remaining = Math.ceil((expiresAt - Date.now()) / 1000);

  if (remaining <= 0) {
    cooldowns.delete(key);

    return {onCooldown: false, remaining: 0};
  }

  return {
    onCooldown: true,
    remaining,
  };
}

export function setInstagramCooldown(guildId, userId) {
  const key = getCooldownKey(guildId, userId);

  cooldowns.set(key, Date.now() + COOLDOWN_SECONDS * 1000);
}

async function getFilesRecursively(directory) {
  const files = [];

  const entries = await fs.readdir(directory, {
    withFileTypes: true,
  });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...(await getFilesRecursively(fullPath)));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

async function getValidFiles(files, maxSize) {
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

export async function downloadInstagram(input, maxUploadSize) {
  const url = validateInstagramUrl(input);

  const tempDir = path.join(
    os.tmpdir(),
    `kaiworks-instagram-${crypto.randomUUID()}`
  );

  await fs.mkdir(tempDir, {recursive: true});

  const destination = path.join(tempDir, "instagram.mp4");

  try {
    const metadata = await instagramDl(url);

    if (!metadata) {
      throw new Error("Informasi postingan Instagram tidak ditemukan.");
    }

    await instagramSave(url, destination, "best");

    const allFiles = await getFilesRecursively(tempDir);

    if (metadata.mediaType === "photo") {
      const images = allFiles.filter((file) =>
        IMAGE_EXTENSIONS.has(path.extname(file).toLowerCase())
      );

      const validImages = await getValidFiles(images, maxUploadSize);

      if (validImages.length === 0) {
        throw new Error(
          "Foto tidak ditemukan atau ukurannya melebihi batas upload Discord."
        );
      }

      const selectedImages = validImages.slice(0, MAX_PHOTO_ATTACHMENTS);

      return {
        type: "photo",
        files: selectedImages,
        omittedFiles: Math.max(0, validImages.length - selectedImages.length),
        cleanup: async () => {
          await fs.rm(tempDir, {
            recursive: true,
            force: true,
          });
        },
      };
    }

    const videos = allFiles.filter(
      (file) => path.extname(file).toLowerCase() === ".mp4"
    );

    const validVideos = await getValidFiles(videos, maxUploadSize);

    if (validVideos.length === 0) {
      throw new Error(
        "Video Instagram tidak ditemukan atau ukurannya melebihi batas upload Discord."
      );
    }

    return {
      type: "video",
      files: [validVideos[0]],
      omittedFiles: 0,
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
