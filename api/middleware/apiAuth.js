import crypto from "node:crypto";

/**
 * ============================================================
 * AUTENTIKASI API BOT (shared secret)
 * ============================================================
 *
 * Client (website) mengirim:
 *
 *   Authorization: Bearer <API_AUTH_TOKEN>
 *
 * Token dibaca dari .env (API_AUTH_TOKEN).
 * Jika belum diatur, API tetap terbuka dengan peringatan di log.
 */

const token = process.env.API_AUTH_TOKEN;

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));

  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function apiAuth(req, res, next) {
  if (!token) {
    console.warn("[KaiWorks API] API_AUTH_TOKEN belum diatur: API berjalan TANPA autentikasi.");

    return next();
  }

  const header = req.get("authorization") || "";

  const match = header.match(/^Bearer\s+(.+)$/i);

  const provided = match?.[1]?.trim();

  if (!provided || !safeEqual(provided, token)) {
    return res.status(401).json({
      success: false,

      error: "Tidak diizinkan. Kirim header Authorization: Bearer <API_AUTH_TOKEN>.",
    });
  }

  return next();
}
