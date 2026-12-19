# KaiWorks Web Control Panel — Design

- **Date:** 2026-12-19
- **Status:** Draft (waiting for approval)
- **Owner:** 4Youree

## 1. Intent

KaiWorks adalah Discord bot berbasis Node.js dengan konfigurasi per-server di SQLite dan
REST API kecil (Express) di proses yang sama. Saat ini sudah ada juga
**KaiWorks Blueprint Studio**: website Next.js (`kaiworks-bot-website`) untuk merancang
blueprint server Discord, mempratinjau, menyimpan, dan mengirim Build Code ke bot.

Tujuannya: mengubah website itu menjadi **dashboard web multi-server seperti YAGPDB**,
dengan tampilan yang jauh lebih modern, mewah, dan aesthetic. User login dengan Discord,
memilih server yang ia kelola, lalu mengatur seluruh fitur bot dari browser.

Web di-host di **Vercel** pada `kaiworks.my.id`. API bot di-host pada infrastruktur bot
yang sudah ada (Pterodactyl container) dan diekspos di `api.kaiworks.my.id`.
Subdomain `bot.kaiworks.my.id` saat ini dipakai Blueprint Studio; setelah panel selesai,
subdomain itu diarahkan ke panel utama.

## 2. Goals

- Login Discord (OAuth2) dan daftar server yang boleh dikelola user.
- Satu tempat untuk mengatur konfigurasi bot per server dari web.
- UI premium: dark "obsidian", aksen emas, tipografi halus, animasi seperlunya.
- Blueprint Studio (editor, template, simpan, AI generate, preview, apply build)
  digabung ke panel utama `kaiworks.my.id`.
- Bot tetap menjadi satu-satunya proses yang menulis ke SQLite.
- API bot aman: shared secret + verifikasi permission Discord per request.
- Mudah dikembangkan per modul (logs, anti-phishing, self-roles, builder, economy).
- ID/EN sejak awal.

## 3. Non-goals

- Bukan marketplace / bot publik dengan billing atau premium subscription.
- Bukan pengganti penuh slash command (command Discord tetap ada).
- Bukan mobile app (web responsif sudah cukup).
- Bukan pengelolaan ekonomi user (tambah/kurangi saldo) pada versi awal.
- Bukan multi-instance bot / sharding.

## 4. Anti-goals (dianggap gagal walau teknisnya jalan)

- Web menghapus channel/role tanpa konfirmasi eksplisit yang diketik.
- Token Discord, bot token, atau API token tersimpan di browser (`localStorage`) atau
  terkirim ke client bundle.
- Vercel membuka koneksi langsung ke file SQLite bot.
- User bisa mengubah server yang ia tidak punya izin `Manage Guild` di sana.

## 5. Existing State (hasil recon)

**Bot (`kaiworks-bot-discord`)**
- `index.js` menjalankan bot, migration, cleanup service, dan `startApiServer()`.
  API server **belum menerima instance `client`**, jadi belum bisa membaca daftar guild
  bot; ini perlu diubah.
- `api/server.js` (Express 5) punya `GET /api/health`, `POST /api/build`,
  `POST /api/ai/generate`, di bawah middleware `apiAuth` (Bearer `API_AUTH_TOKEN`).
- SQLite (`database/kaiworks.sqlite`, WAL) menyimpan:
  - `guild_log_settings` (join/leave channel per guild)
  - `self_roles` (role, tipe single/multi, grup, emoji, panel message)
  - `anti_phishing_guilds` + `anti_phishing_bans` (channel jebakan, counter ban)
  - `builds` (build code `KW-XXXXXXXX`, blueprint, expiry)
  - tabel economy global (`economy_users`, `economy_transactions`, `economy_games`,
    `multiplayer_games`, `economy_inventory`, `economy_fishing_cooldowns`)
- Build dijalankan dengan `/setup` (Build Code) atau `/setup-project` (upload JSON).

**Website (`kaiworks-bot-website`)**
- Next.js 15 App Router, React 19, TypeScript, Tailwind CSS 4, zod, lucide-react.
- Sudah ada:
  - Blueprint editor (`components/blueprint-editor.tsx`, `components/editor/*`):
    role, kategori, channel text/voice, permission per role per channel.
  - Preview ala Discord, tab role, tab JSON (`components/blueprint-preview.tsx`).
  - AI panel yang memakai prompt blueprint (`prompts/kaiworks-blueprint.md`).
  - Template siap pakai (`lib/templates.ts`) dan validasi blueprint (`lib/blueprint.ts`).
  - Penyimpanan fleksibel: file JSON, Postgres (`DATABASE_URL`), atau Redis (`REDIS_URL`)
    lewat `lib/store*.ts`.
  - Route ke bot: `/api/bot/build`, `/api/bot/build-status`, `/api/bot/health`,
    dengan `BOT_API_URL` + `BOT_API_TOKEN`.
  - `/api/ai/generate` dan CRUD `/api/blueprints`.
  - Basic Auth opsional (`APP_PASSWORD`) lewat `middleware.ts`; **belum ada login Discord**.

## 6. Approaches Considered

1. **Server-rendered panel di dalam Express bot (EJS/HTMX).**
   - Plus: satu deploy, paling cepat, tidak perlu OAuth callback publik.
   - Minus: UI sulit dibuat "mewah"; bot container ikut menanggung beban web; tidak cocok
     untuk dashboard multi-server.
2. **Membangun panel baru dari nol di `web/` dalam repo bot.**
   - Plus: bersih, satu repo dengan API.
   - Minus: membuang Blueprint Studio yang sudah jalan (editor, preview, storage, AI).
3. **Mengembangkan `kaiworks-bot-website` yang sudah ada menjadi panel penuh (dipilih).**
   - Plus: memakai kembali editor/preview/AI/storage yang sudah teruji; deploy Vercel
     sudah cocok; hanya perlu menambah auth Discord, navigasi multi-server, modul
     konfigurasi, i18n, dan refresh visual.
   - Minus: perlu mengganti Basic Auth dengan OAuth, dan menata ulang layout lama.
4. **Monolith Next.js yang meng-embed bot Discord.**
   - Plus: satu codebase TypeScript.
   - Minus: bot harus selalu hidup; gateway tidak cocok untuk serverless Vercel.

**Keputusan:** pendekatan 3. Website Next.js dikembangkan menjadi panel; bot Node.js +
Express terpisah, berkomunikasi lewat HTTPS API di `api.kaiworks.my.id`.

## 7. Architecture

```
┌──────────────────────────────┐        ┌────────────────────────────────────┐
│  Browser                     │        │  Discord                           │
│  kaiworks.my.id              │        │  OAuth2 (identify, guilds)          │
└──────────────┬───────────────┘        └────────────────┬───────────────────┘
               │ HTTPS                                   │
┌──────────────▼───────────────┐                         │
│  Next.js di Vercel           │◄────────────────────────┘
│  (kaiworks-bot-website)      │
│  - App Router + RSC          │
│  - Auth.js (Discord)         │
│  - Blueprint Studio          │
│  - Postgres/Redis (blueprint)│
└──────────────┬───────────────┘
               │ HTTPS + Bearer BOT_API_TOKEN
               │ + X-Actor-Id (Discord user id)
┌──────────────▼───────────────┐
│  Express API bot             │
│  api.kaiworks.my.id          │
│  - verifikasi token          │
│  - verifikasi permission     │
│  - baca/tulis SQLite (bot)   │
└──────────────┬───────────────┘
               │
┌──────────────▼───────────────┐
│  SQLite (single writer)      │
└──────────────────────────────┘
```

- Browser **tidak pernah** memanggil API bot secara langsung; semua lewat server Next.js.
- Next.js route handlers/server actions menyimpan `BOT_API_TOKEN`.
- Bot memverifikasi `X-Actor-Id` punya `Manage Guild` di guild yang dituju (defense in depth).
- Blueprint milik user disimpan di storage web yang sudah ada (Postgres/Redis), bukan di
  SQLite bot, karena bot tidak membutuhkannya.

## 8. Authentication & Authorization

**Auth (siapa user):**
- Auth.js (NextAuth v5) dengan Discord provider, menggantikan Basic Auth `APP_PASSWORD`.
- Scopes: `identify`, `guilds`.
- Session JWT di cookie HttpOnly; tidak ada token di localStorage.
- Yang disimpan di JWT hanya `discordUserId`, username, avatar, dan **Discord access token**
  (JWT Auth.js terenkripsi, tidak terbaca browser). **Daftar guild tidak disimpan di JWT**
  karena bisa melebihi batas ukuran cookie untuk user yang ada di banyak server.
- Daftar guild diambil on-demand dari Discord API memakai access token tersebut, dengan
  cache pendek (60 detik) di server Next.js.
- Jika access token kedaluwarsa (Discord menolak dengan 401), user diminta login ulang.
  Refresh token (`offline.access`) tidak dipakai pada versi awal.

**Authorization (server mana yang boleh diubah):**
- Guild dianggap bisa dikelola jika user punya permission `Manage Guild` (`1 << 5`) di
  guild tersebut **dan** bot ada di guild itu.
- Setiap halaman `dashboard/[guildId]` dan setiap API call bot memvalidasi ini di server.
- Bot API juga memeriksa ulang lewat `guild.members.fetch(actorId)` sebelum aksi tulis.

## 9. Bot API Contract

Semua response memakai bentuk:

```json
{"success": true, "data": {}}
{"success": false, "error": "Pesan error."}
```

Middleware:
- `Authorization: Bearer <API_AUTH_TOKEN>` (tetap seperti sekarang).
- `X-Actor-Id: <discord user id>` wajib untuk endpoint guild.
- Rate limit per **actor** (fallback ke IP) ditambah cap global, bukan hanya per IP,
  karena semua request datang dari server Next.js. Validasi body dengan zod.

Endpoint baru (Express, dipanggil `startApiServer(client)`):

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET | `/api/guilds` | Daftar guild bot (id, name, icon, memberCount) |
| GET | `/api/guilds/:guildId` | Detail guild + channel/role untuk picker |
| GET | `/api/guilds/:guildId/logs` | Konfigurasi join/leave log |
| PATCH | `/api/guilds/:guildId/logs` | Ubah `joinChannelId`, `leaveChannelId` |
| GET | `/api/guilds/:guildId/antiphishing` | Enabled, trap channel, total bans |
| PATCH | `/api/guilds/:guildId/antiphishing` | Ubah enabled/channel |
| GET | `/api/guilds/:guildId/self-roles` | Daftar self role + panel |
| POST | `/api/guilds/:guildId/self-roles` | Tambah self role |
| PATCH | `/api/guilds/:guildId/self-roles/:roleId` | Ubah tipe/grup/emoji |
| DELETE | `/api/guilds/:guildId/self-roles/:roleId` | Hapus dari daftar (role Discord **tidak** dihapus) |
| POST | `/api/guilds/:guildId/self-roles/panel` | Kirim panel (single/multi) |
| POST | `/api/guilds/:guildId/builds` | Validasi blueprint + buat Build Code |
| POST | `/api/guilds/:guildId/builds/:code/apply` | Mulai build (async) → `202` + `jobId` |
| GET | `/api/guilds/:guildId/build-jobs/:jobId` | Status & hasil build |
| GET | `/api/guilds/:guildId/audit` | Riwayat aksi web (phase 2) |
| GET | `/api/leaderboard` | Top saldo economy global (phase 2) |

`/api/ai/generate` dan `/api/build` yang sudah ada tetap dipakai. Build Code tetap global
(bisa dibagikan dan dipakai lewat `/setup` di Discord); keamanan apply dijaga oleh
pengecekan permission actor di guild tujuan, bukan pengikatan code ke guild.

**Apply build dari web** bersifat destruktif dan **berjalan async**:
- Body: `{"wipeExisting": boolean, "confirmation": "<nama guild>"}`.
- Wajib mengetik nama guild persis untuk kedua mode.
- Jika `wipeExisting`, semua channel & role dihapus (tanpa pengecualian channel trigger
  karena tidak ada interaksi Discord); gunakan helper cleanup yang sudah ada.
- Build dijalankan dengan `buildServer(guild, blueprint)`.
- Respons langsung `202 {jobId}`; web polling status tiap 2 detik sampai `success`/`failed`.
- Alasan: build satu guild bisa memakan menit karena rate limit Discord, sedangkan request
  Vercel punya batas waktu. Tanpa async, user bisa melihat "gagal" padahal masih berjalan.

## 10. Data Model

Tidak ada perubahan pada tabel fitur yang ada. Dua tabel baru di SQLite bot:

```sql
CREATE TABLE IF NOT EXISTS web_audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_web_audit_guild ON web_audit_log(guild_id, created_at);

CREATE TABLE IF NOT EXISTS build_jobs (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  build_code TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'success', 'failed')),
  wipe_existing INTEGER NOT NULL DEFAULT 0,
  result TEXT,
  error TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_build_jobs_guild ON build_jobs(guild_id, created_at);
```

`web_audit_log` diisi untuk aksi tulis (PATCH config, CRUD self role, apply build).
`build_jobs` menyimpan status build async agar bisa di-poll web.
Blueprint tersimpan tetap di storage website (Postgres/Redis/file JSON).

## 11. Web App

**Lokasi:** repo `kaiworks-bot-website` (Vercel project untuk `kaiworks.my.id`),
bukan folder baru di repo bot.

**Stack (warisan + tambahan):**
- Next.js 15 App Router + React 19 + TypeScript (sudah ada)
- Tailwind CSS 4 + lucide-react (sudah ada)
- zod (sudah ada)
- Auth.js (Discord provider) — baru
- next-intl untuk i18n ID/EN dengan locale di cookie — baru
- Motion (Framer Motion) untuk transisi halus — baru
- Storage: Postgres/Redis/file yang sudah ada untuk blueprint

**Yang dipakai ulang:** `blueprint-editor`, `blueprint-preview`, `editor/*`,
`templates.ts`, `blueprint.ts`, `store*.ts`, `bot.ts`, route `/api/bot/*` dan
`/api/blueprints/*`.

**Routes:**

| Route | Isi |
| --- | --- |
| `/` | Landing: hero, fitur, CTA invite + login |
| `/dashboard` | Daftar server (kartu) + tombol invite bot |
| `/dashboard/[guildId]` | Overview: statistik server, status modul |
| `/dashboard/[guildId]/logs` | Join/leave log |
| `/dashboard/[guildId]/antiphishing` | Anti-phishing |
| `/dashboard/[guildId]/roles` | Self roles + panel |
| `/dashboard/[guildId]/builder` | Blueprint Studio: editor, template, simpan, AI, preview, apply |
| `/leaderboard` | Leaderboard economy global (phase 2) |
| `/dashboard/[guildId]/settings` | Danger zone (phase 2) |

**Layout:** sidebar kiri (guild switcher di atas, nav modul), konten kanan, topbar tipis
berisi breadcrumb, language switcher (ID/EN), dan avatar user.

## 12. Visual Design

- **Tema:** dark-first. Background `#0A0B0D`, surface `#121418`, elevated `#181B20`,
  border `rgba(255,255,255,0.08)`.
- **Aksen:** emas hangat `#D6A756` untuk CTA/aktif; emerald `#3DDC97` untuk sukses;
  merah `#F87171` untuk destructive.
- **Tipografi:** Geist/Inter untuk UI, "Instrument Serif" untuk heading display (hero,
  judul section) agar terasa editorial dan mewah.
- **Detail:** border 1px, radius 14–18px, inner highlight halus, shadow lembut (bukan glow).
  Tanpa gradient ungu, tanpa emoji di label navigasi, tanpa badge "New ✨".
- **Motion:** 150–250ms ease-out, fade + 4–8px slide; hormati `prefers-reduced-motion`.
- **Aksesibilitas:** kontras AA, focus ring jelas, navigasi keyboard, `aria-label` pada ikon.
- **Alternatif arah:** "ivory + emerald" light theme bisa dibuat nanti; versi awal dark.

## 13. Security

- Secret hanya di server: `DISCORD_CLIENT_SECRET`, `AUTH_SECRET`, `BOT_API_TOKEN`.
- Bot API: shared secret + actor permission check + rate limit + zod validation.
- CORS tidak perlu dibuka karena pemanggil adalah server Next.js.
- Cookie session HttpOnly, SameSite=Lax, Secure di production.
- Danger zone: ketik nama guild, tombol destructive, dan audit log.
- Semua aksi tulis bot melalui service yang sudah ada (tidak ada SQL ad-hoc dari web).
- Basic Auth lama (`APP_PASSWORD`) diganti OAuth; variabelnya tidak dipakai lagi.

## 14. Deployment

**Vercel (`kaiworks.my.id`)** — project dari repo `kaiworks-bot-website`
```
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
AUTH_SECRET=
AUTH_URL=https://kaiworks.my.id
BOT_API_URL=https://api.kaiworks.my.id
BOT_API_TOKEN=        # sama dengan API_AUTH_TOKEN bot
DATABASE_URL=         # atau REDIS_URL untuk blueprint
AI_BASE_URL=          # opsional, tetap dipakai generator blueprint
AI_API_KEY=
AI_MODEL=
```

**Discord Developer Portal**
- OAuth2 Redirect: `https://kaiworks.my.id/api/auth/callback/discord`

**Bot API (`api.kaiworks.my.id`)**
- Reverse proxy HTTPS → container port `API_PORT` (3000).
- `.env`: `API_AUTH_TOKEN=<secret kuat>`, `API_PORT=3000`.
- Pastikan firewall hanya membuka lewat proxy.

**`bot.kaiworks.my.id`** setelah panel selesai: redirect ke `https://kaiworks.my.id`
(atau tetap sebagai alias Blueprint Studio selama masa transisi).
Bahasa UI: ID/EN sejak awal (default Indonesia, switcher di topbar).

## 15. Testing & Verification

- Bot API: integration test dengan `supertest` + SQLite in-memory / temp file untuk
  endpoint logs, self-roles, dan authorization (actor tanpa Manage Guild → 403).
- Web: unit test untuk permission guard dan formatter; Vitest.
- Manual end-to-end: login Discord → daftar server → ubah join log → cek bot menulis ke DB →
  buka halaman kembali.
- Build dari web diuji di satu guild uji dengan `wipeExisting: false` dulu.
- `node --check` / `tsc --noEmit` / `next build` sebelum merge.

## 16. Phases

1. **Fase 0 — Fondasi:** Auth.js Discord, next-intl (ID/EN), layout dashboard baru,
   server list, `GET /api/guilds` (perlu `client` di API server), API client web.
2. **Fase 1 — Modul read/write awal:** logs, anti-phishing, daftar self-roles.
3. **Fase 2 — Roles lengkap:** CRUD self-role + kirim panel, audit log.
4. **Fase 3 — Server Builder + Blueprint Studio:** gabungkan builder ke konteks guild,
   template, simpan, AI generate, preview, apply build + danger zone.
5. **Fase 4 — Economy leaderboard, docs, polish, light theme opsional.**

Setiap fase harus bisa jalan sendiri (tidak menunggu fase berikutnya).

## 17. My Calls (bisa dikoreksi)

- Panel dikembangkan dari repo `kaiworks-bot-website` yang sudah ada, bukan dari nol.
- Blueprint tersimpan tetap di storage website (Postgres/Redis), bukan di SQLite bot.
- Auth.js (NextAuth v5) Discord provider, menggantikan Basic Auth.
- Access token Discord disimpan di JWT terenkripsi; daftar guild diambil on-demand.
- Web dan bot memakai shared secret (`API_AUTH_TOKEN`) + `X-Actor-Id`, bukan JWT per-user.
- Rate limit API bot per actor (fallback IP) + cap global.
- Build Code tetap global dan bisa dipakai lewat `/setup`; apply dari web dicek
  permission-nya di guild tujuan.
- Apply build dari web berjalan async (`202` + job id + polling).
- Hapus self-role dari panel hanya melepas pendaftarannya; role Discord tidak dihapus.
- Leaderboard economy global di `/leaderboard`, bukan di halaman guild.
- AI blueprint selalu di-preview (dan bisa diedit) sebelum apply.
- Dark-first "obsidian + gold"; light theme nanti.
- Build dari web memakai typed confirmation dan default `wipeExisting: false`.
- API bot memakai subdomain `api.kaiworks.my.id`.
- Bahasa UI: ID/EN sejak awal memakai next-intl, locale di cookie, tanpa prefix di URL.

## 18. Open Questions

Tidak ada yang menghalangi. Detail kecil yang bisa diputuskan saat implementasi:
- Apakah `bot.kaiworks.my.id` nanti di-redirect atau dimatikan setelah panel stabil.
