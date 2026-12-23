# 🛠️ KaiWorks

**Your Discord Server Helper** — bot Discord all-in-one untuk membangun struktur server dari blueprint, lengkap dengan economy, minigames, self-roles, moderation logs, TTS, anti-phishing, dan REST API.

![discord.js](https://img.shields.io/badge/discord.js-14-5865F2?logo=discord&logoColor=white)
![Node.js](https://img.shields.io/badge/node.js-18%2B-339933?logo=node.js&logoColor=white)
![SQLite](https://img.shields.io/badge/database-SQLite-003B57?logo=sqlite&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

---

## ✨ Fitur Utama

### 🏗️ Server Builder
- `/setup` — bangun server dari **KaiWorks Build Code** (`KW-XXXXXXXX`).
- `/setup-project` — bangun server dari file **JSON blueprint** hasil AI atau buatan sendiri.
- Preview konfirmasi sebelum build: lihat jumlah category/channel/role yang akan dibuat.
- Opsi **hapus semua channel & role lama** sebelum build (channel tempat command dijalankan selalu dipertahankan, lalu ditanyakan lagi di akhir).
- Safety check otomatis untuk permission berbahaya dan struktur blueprint.
- Build Code berlaku sementara (default **60 menit**) dan disimpan di SQLite.

### 🤖 AI Blueprint Generator
- Blueprint Discord server dibuat otomatis dari deskripsi singkat lewat API `POST /api/ai/generate`.
- Terintegrasi dengan **100milionseek** (API kompatibel OpenAI) menggunakan model `deepseek-v4.1-flash-free`.
- Spesifikasi format blueprint lengkap ada di [`prompt.md`](prompt.md).

### 🎮 Hiburan & Economy
| Command | Fungsi |
| --- | --- |
| `/balance` | Lihat saldo KaiWorks Economy |
| `/daily` | Ambil hadiah harian |
| `/inventory`, `/inv` | Lihat semua item yang dimiliki |
| `/sell-inventory`, `/sell-inv` | Jual seluruh isi inventory |
| `/bgk` | Batu Gunting Kertas melawan bot |
| `/bgk-with` | Batu Gunting Kertas dengan taruhan antar user |
| `/roll-dadu` | Roll dadu melawan bot |
| `/roll-dadu-with` | Roll dadu dengan taruhan antar user |
| `/mancing` | Memancing untuk mendapat ikan & item |
| `/fishing-panel` | Kirim panel fishing sticky (tombol mancing, inventory, jual, saldo) |
| `/fishing-panel-remove` | Hapus panel fishing sticky dari channel |

### 👑 Roles & Moderation
| Command | Fungsi |
| --- | --- |
| `/role-add`, `/role-remove`, `/role-list` | Kelola Self Role |
| `/role-emoji` | Atur emoji untuk Single Role |
| `/role-panel-single`, `/role-panel-multi` | Buat panel reaction role |
| `/join-log`, `/leave-log` | Atur channel log member masuk/keluar |
| `/remove-join`, `/remove-leave` | Nonaktifkan log |
| `/antiphishing setup` | Buat channel jebakan anti-phishing |

### 🧰 Utility
| Command | Fungsi |
| --- | --- |
| `/send` | Kirim pesan (dengan lampiran opsional) ke channel tertentu |
| `/tts` | Atur fitur Text-to-Speech di voice channel |
| `/247 on` / `/247 off` | Jaga bot tetap di voice channel 24/7 |
| `/help` | Lihat seluruh command yang tersedia |

---

## 🚀 Menjalankan Bot

### 1. Requirements
- **Node.js 18+** (disarankan 20 atau lebih baru)
- Bot Discord + token dari [Discord Developer Portal](https://discord.com/developers/applications)
- API key [100milionseek](https://100milionseek.top) untuk fitur AI

### 2. Install
```bash
git clone https://github.com/ayouree/kaiworks-bot-discord.git
cd kaiworks-bot-discord
npm install
```

### 3. Konfigurasi `.env`
Salin contoh konfigurasi:
```bash
cp .env-example .env      # Linux / macOS
```
```powershell
Copy-Item .env-example .env   # Windows PowerShell
```

Lalu isi:

| Variable | Wajib | Default | Keterangan |
| --- | :---: | --- | --- |
| `DISCORD_TOKEN` | ✅ | — | Token bot Discord |
| `CLIENT_ID` | ✅ | — | Application ID, dipakai saat register command |
| `HMS_API_KEY` | ✅ | — | API key 100milionseek untuk fitur AI |
| `HMS_BASE_URL` | ➖ | `https://100milionseek.top/v1` | Base URL API AI (gaya OpenAI) |
| `HMS_MODEL` | ➖ | `deepseek-v4.1-flash-free` | Model AI yang dipakai |
| `BUILD_TTL_MINUTES` | ➖ | `60` | Masa berlaku Build Code (menit) |
| `API_PORT` | ➖ | `3000` | Port REST API |
| `API_AUTH_TOKEN` | ➖ | — | Bearer token untuk `/api/*`. Jika kosong, API terbuka (dengan peringatan di log) |

### 4. Register slash commands
```bash
npm run register
```

### 5. Jalankan bot
```bash
npm start        # production
npm run dev      # development (nodemon)
```

---

## 🔑 Permission & Intent Discord

Saat invite bot ke server, berikan permission berikut:
- **Manage Channels** (wajib untuk server builder)
- **Manage Roles** (untuk membuat role & self-role)
- **Manage Messages**, **Kick Members**, **Ban Members**, **Moderate Members** (moderation)
- **Connect**, **Speak** (TTS)
- **Send Messages**, **Embed Links**, **Attach Files**, **Read Message History**

Di Discord Developer Portal, aktifkan **Server Members Intent** dan **Message Content Intent** (keduanya privileged). Pastikan juga posisi role bot berada di atas role/channel yang ingin dikelola.

---

## 🌐 REST API

API berjalan bersamaan dengan bot di port `API_PORT` (default `3000`).

```http
Authorization: Bearer <API_AUTH_TOKEN>
```

| Method | Endpoint | Body | Fungsi |
| --- | --- | --- | --- |
| `GET` | `/api/health` | — | Cek status API |
| `GET` | `/api/guilds` | — | Daftar server tempat bot berada |
| `GET` | `/api/guilds/:guildId` | — | Detail server + jumlah channel/role |
| `POST` | `/api/build` | `{ "blueprint": { ... } }` | Validasi blueprint & buat Build Code |
| `POST` | `/api/ai/generate` | `{ "serverType": "...", "serverName": "...", "description": "..." }` | Generate blueprint dengan AI lalu buat Build Code |

Contoh:
```bash
curl -X POST http://localhost:3000/api/build \
  -H "Authorization: Bearer $API_AUTH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"blueprint": {"version": 1, "server": {"name": "My Server"}, "roles": [], "categories": []}}'
```

---

## 📄 Blueprint JSON

Blueprint mendeskripsikan role, category, channel, dan permission server:

```json
{
  "version": 1,
  "server": {"name": "My Server"},
  "roles": [
    {
      "name": "Admin",
      "color": "#5865F2",
      "permissions": ["Administrator"],
      "hoist": true,
      "mentionable": false
    }
  ],
  "categories": [
    {
      "name": "GENERAL",
      "channels": [
        {"name": "welcome", "type": "text"},
        {"name": "General VC", "type": "voice"}
      ]
    }
  ]
}
```

Format lengkap, aturan validasi, dan daftar permission yang didukung ada di [`prompt.md`](prompt.md).

---

## 📁 Struktur Project

```
kaiworks-bot-discord/
├── api/                  # Express REST API
│   ├── middleware/       # Autentikasi API
│   ├── routes/
│   └── server.js
├── builders/             # Pembuat role, category, channel, permission
├── commands/             # Slash commands
│   ├── economy/
│   ├── minigames/
│   ├── moderation/
│   ├── roles/
│   ├── security/
│   ├── utility/
│   └── voice/
├── config/               # Konfigurasi bot
├── database/             # SQLite, migration, cleanup service
├── events/               # Event handler Discord
├── handlers/             # Loader command & event
├── schemas/              # Validasi blueprint, item, inventory, user
├── services/             # Logika bisnis (AI, build, economy, dll.)
├── utils/                # Helper (safety, cleanup, embed, logger, dll.)
├── index.js              # Entry point bot
├── registerCommands.js   # Register slash commands
└── prompt.md             # Spesifikasi blueprint untuk AI
```

---

## 🧱 Tech Stack

- [discord.js](https://discord.js.org) v14
- Node.js (ES Modules)
- Express 5
- SQLite (`better-sqlite3`)
- 100milionseek (OpenAI-compatible chat completions)

---

## 📜 License

Dirilis di bawah [MIT License](LICENSE).

---

<p align="center">
  Dibuat dengan ❤️ oleh <strong>4Youree</strong>
  <br />
  <sub>KaiWorks v2.0.0</sub>
</p>
