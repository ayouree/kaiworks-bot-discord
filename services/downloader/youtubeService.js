import {youtubeDl} from "social-dl/youtube";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import {spawn} from "node:child_process";
import {createRequire} from "node:module";

const require = createRequire(import.meta.url);

// ======================================================
// CONFIGURATION
// ======================================================

const YTDLP_PATH = path.resolve(
  process.cwd(),
  "node_modules",
  "social-dl",
  "bin",
  "yt-dlp.exe"
);

const ffmpegPath = require("ffmpeg-static");
const ffprobePath = require("ffprobe-static").path;

const cooldowns = new Map();
const COOLDOWN_SECONDS = 20;

const ALLOWED_HOSTS = [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
];

// ======================================================
// COOLDOWN
// ======================================================

export function checkYouTubeCooldown(guildId, userId) {
  const key = `${guildId ?? "dm"}:${userId}`;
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

export function setYouTubeCooldown(guildId, userId) {
  const key = `${guildId ?? "dm"}:${userId}`;

  cooldowns.set(key, Date.now() + COOLDOWN_SECONDS * 1000);
}

// ======================================================
// VALIDATE URL
// ======================================================

function validateYouTubeURL(input) {
  let url;

  try {
    url = new URL(input);
  } catch {
    throw new Error("URL YouTube tidak valid.");
  }

  const hostname = url.hostname.toLowerCase();

  if (!ALLOWED_HOSTS.includes(hostname)) {
    throw new Error("URL harus berasal dari YouTube.");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Protokol URL tidak valid.");
  }

  return url.toString();
}

// ======================================================
// FILE NAME
// ======================================================

function sanitizeFileName(name) {
  let safeName = String(name || "youtube-video")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/[. ]+$/g, "")
    .trim();

  // Windows tidak mengizinkan nama file tertentu.
  if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(safeName)) {
    safeName = `_${safeName}`;
  }

  // Batasi panjang nama file.
  safeName = safeName.slice(0, 180).trim();

  return safeName || "youtube-video";
}

// ======================================================
// FFMPEG PREPARATION
// ======================================================

async function prepareFFmpeg(tempDir) {
  if (!ffmpegPath) {
    throw new Error("FFmpeg tidak ditemukan. Periksa ffmpeg-static.");
  }

  if (!ffprobePath) {
    throw new Error("FFprobe tidak ditemukan. Periksa ffprobe-static.");
  }

  await fs.access(ffmpegPath);
  await fs.access(ffprobePath);

  const ffmpegDirectory = path.join(tempDir, "ffmpeg-bin");

  await fs.mkdir(ffmpegDirectory, {
    recursive: true,
  });

  const targetFFmpeg = path.join(ffmpegDirectory, "ffmpeg.exe");

  const targetFFprobe = path.join(ffmpegDirectory, "ffprobe.exe");

  await Promise.all([
    fs.copyFile(ffmpegPath, targetFFmpeg),
    fs.copyFile(ffprobePath, targetFFprobe),
  ]);

  return ffmpegDirectory;
}

// ======================================================
// RUN YT-DLP
// ======================================================

function runYtDlp(args) {
  return new Promise((resolve, reject) => {
    const process = spawn(YTDLP_PATH, args, {
      windowsHide: true,
      cwd: path.dirname(YTDLP_PATH),
    });

    let stdout = "";
    let stderr = "";

    process.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    process.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    process.on("error", (error) => {
      reject(error);
    });

    process.on("close", (code) => {
      if (code === 0) {
        resolve({
          stdout,
          stderr,
        });
        return;
      }

      reject(
        new Error(
          stderr.trim() ||
            stdout.trim() ||
            `yt-dlp berhenti dengan exit code ${code}`
        )
      );
    });
  });
}

// ======================================================
// VIDEO QUALITY
// ======================================================

function getVideoFormat(quality) {
  const formats = {
    "Best Available": "bv*+ba/b",
    "1080p": "bv*[height<=1080]+ba/b[height<=1080]",
    "720p": "bv*[height<=720]+ba/b[height<=720]",
    "480p": "bv*[height<=480]+ba/b[height<=480]",
    "360p": "bv*[height<=360]+ba/b[height<=360]",
  };

  return formats[quality] || formats["Best Available"];
}

// ======================================================
// DOWNLOAD MP4
// ======================================================

async function downloadYouTubeMP4(url, tempDir, videoTitle, quality) {
  const outputPath = path.join(tempDir, `${videoTitle}.%(ext)s`);

  const selectedFormat = getVideoFormat(quality);

  const args = [
    "--no-playlist",
    "--no-warnings",
    "--newline",
    "--no-part",
    "--no-continue",

    "--retries",
    "3",
    "--fragment-retries",
    "3",
    "--file-access-retries",
    "3",
    "--extractor-retries",
    "3",

    "--remote-components",
    "ejs:github",
    "--js-runtimes",
    "node",

    "-f",
    selectedFormat,

    "--merge-output-format",
    "mp4",
    "--remux-video",
    "mp4",

    "-o",
    outputPath,

    url,
  ];

  await runYtDlp(args);

  const finalPath = path.join(tempDir, `${videoTitle}.mp4`);

  await fs.access(finalPath);

  return finalPath;
}

// ======================================================
// DOWNLOAD MP3
// ======================================================

async function downloadYouTubeMP3(url, tempDir, videoTitle) {
  const ffmpegDirectory = await prepareFFmpeg(tempDir);

  const outputPath = path.join(tempDir, `${videoTitle}.%(ext)s`);

  const args = [
    "--no-playlist",
    "--no-warnings",
    "--newline",
    "--no-part",
    "--no-continue",

    "--retries",
    "3",
    "--fragment-retries",
    "3",
    "--file-access-retries",
    "3",
    "--extractor-retries",
    "3",

    "--remote-components",
    "ejs:github",
    "--js-runtimes",
    "node",

    "--ffmpeg-location",
    ffmpegDirectory,

    "-f",
    "bestaudio/best",

    "-x",
    "--audio-format",
    "mp3",
    "--audio-quality",
    "0",

    "-o",
    outputPath,

    url,
  ];

  await runYtDlp(args);

  const finalPath = path.join(tempDir, `${videoTitle}.mp3`);

  await fs.access(finalPath);

  return finalPath;
}

// ======================================================
// MAIN DOWNLOAD FUNCTION
// ======================================================

export async function downloadYouTube(
  input,
  format = "mp4",
  quality = "Best Available",
  maxUploadSize
) {
  const url = validateYouTubeURL(input);

  format = String(format).toLowerCase();

  if (!["mp4", "mp3"].includes(format)) {
    throw new Error("Format hanya mendukung MP4 atau MP3.");
  }

  if (format === "mp4") {
    const allowedQualities = [
      "Best Available",
      "1080p",
      "720p",
      "480p",
      "360p",
    ];

    if (!allowedQualities.includes(quality)) {
      quality = "Best Available";
    }
  }

  const tempDir = path.join(
    os.tmpdir(),
    `kaiworks-youtube-${crypto.randomUUID()}`
  );

  await fs.mkdir(tempDir, {
    recursive: true,
  });

  try {
    // Ambil metadata video YouTube.
    const metadata = await youtubeDl(url);

    const originalTitle =
      metadata?.title ||
      metadata?.videoDetails?.title ||
      metadata?.fulltitle ||
      "youtube-video";

    const videoTitle = sanitizeFileName(originalTitle);

    console.log(`[KaiWorks YouTube] Downloading: ${originalTitle}`);

    let outputPath;

    if (format === "mp3") {
      outputPath = await downloadYouTubeMP3(url, tempDir, videoTitle);
    } else {
      outputPath = await downloadYouTubeMP4(url, tempDir, videoTitle, quality);
    }

    const fileStats = await fs.stat(outputPath);

    if (maxUploadSize && fileStats.size > maxUploadSize) {
      throw new Error(
        `Ukuran file (${(fileStats.size / 1024 / 1024).toFixed(2)} MB) ` +
          `melebihi batas upload Discord (${(
            maxUploadSize /
            1024 /
            1024
          ).toFixed(2)} MB).`
      );
    }

    const fileName = path.basename(outputPath);

    console.log(`[KaiWorks YouTube] Download completed: ${fileName}`);

    return {
      type: format,
      title: originalTitle,
      quality: format === "mp4" ? quality : "Audio MP3",
      files: [
        {
          path: outputPath,
          filePath: outputPath,
          name: fileName,
          fileSize: fileStats.size,
          size: fileStats.size,
        },
      ],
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
