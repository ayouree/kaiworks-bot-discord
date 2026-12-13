import {cleanupExpiredBuilds} from "../services/buildCodeService.js";

const CLEANUP_INTERVAL = 60 * 1000;

/**
 * Menjalankan cleanup Build Code
 * setiap 1 menit.
 */
export function startCleanupService() {
  cleanupExpiredBuilds();

  setInterval(() => {
    cleanupExpiredBuilds();
  }, CLEANUP_INTERVAL);

  console.log("[KaiWorks Cleanup] Cleanup service started.");
}
