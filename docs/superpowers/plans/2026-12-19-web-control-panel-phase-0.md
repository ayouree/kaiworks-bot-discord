# KaiWorks Web Control Panel — Phase 0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fase 0 panel web KaiWorks: login Discord, i18n ID/EN, shell dashboard, daftar server, dan endpoint guild di API bot.

**Architecture:** Website Next.js yang sudah ada (`kaiworks-bot-website`) dikembangkan menjadi panel dengan Auth.js Discord OAuth dan next-intl. API bot Express (`kaiworks-bot-discord`) menerima instance Discord client dan mengekspos daftar guild lewat `GET /api/guilds`. Bot tetap satu-satunya penulis SQLite.

**Tech Stack:** Next.js 15, React 19, TypeScript, Tailwind CSS 4, Auth.js (next-auth v5 beta), next-intl, zod, Vitest; bot: Node.js ESM, Express 5, discord.js 14, `node:test`.

**Spec:** `C:\Users\Administrator\Documents\GitHub\kaiworks-bot-discord\docs\superpowers\specs\2026-12-19-web-control-panel-design.md`

**Repos:**
- Bot: `C:\Users\Administrator\Documents\GitHub\kaiworks-bot-discord`
- Website: `C:\Users\Administrator\Documents\GitHub\kaiworks-bot-website`

## Global Constraints

- TypeScript `strict`; hindari `any` (pakai `unknown` + validasi).
- `BOT_API_TOKEN`, `DISCORD_CLIENT_SECRET`, `AUTH_SECRET`, dan Discord `accessToken` tidak boleh pernah dikirim ke client component atau tersimpan di browser.
- Semua string UI baru lewat next-intl (`messages/id.json` dan `messages/en.json`), tidak ada teks hardcode. Teks literal di snippet berfungsi sebagai placeholder: implementer wajib memindahkannya ke key i18n di kedua bahasa.
- Visual: dark "obsidian" + aksen emas; tanpa gradient ungu/glow berlebihan.
- Otorisasi server: user harus punya `Manage Guild` (bit `0x20`) di guild, atau owner guild.
- Bot tetap satu-satunya proses yang menulis SQLite bot.
- Bentuk response API bot: `{success: true, data: ...}` atau `{success: false, error: "..."}`.
- Alias import website: `@/*` → `src/*`.
- Jangan memakai Next.js fetch cache untuk response Discord yang terautentikasi (rawan bocor antar user). Cache hanya per-request atau in-memory yang di-key per user.
- Halaman `/`, `/blueprints/[id]`, dan API blueprint lama harus tetap berfungsi selama Fase 0.

## Review Focus

1. User ada di lebih dari 200 server: daftar guild Discord harus dipaginasi (`limit=200&after=...`), bukan satu request.
2. User adalah owner server tetapi field `permissions` kosong/`"0"`: tetap harus dianggap boleh mengelola.
3. Access token Discord kedaluwarsa/dicabut: tampilkan ajakan login ulang, bukan error 500.
4. API bot mati atau bot offline: halaman dashboard menampilkan status error yang bisa di-retry, bukan crash.
5. Bot keluar dari guild saat halaman terbuka: endpoint guild membalas 404 dan web menanganinya dengan `notFound()`.

---

## Task 1: Bot API — expose guild list & guild detail

**Repo:** bot (`kaiworks-bot-discord`)

**Files:**
- Modify: `index.js`
- Modify: `api/server.js`
- Modify: `package.json`
- Test: `api/__tests__/guilds.test.js`

**Interfaces:**
- Consumes: `apiAuth` middleware yang sudah ada.
- Produces:
  - `startApiServer(client)` menerima instance `discord.js` Client.
  - `GET /api/guilds` → `{success: true, data: {guilds: Array<{id: string, name: string, icon: string | null, memberCount: number}>}}`
  - `GET /api/guilds/:guildId` → `{success: true, data: {guild: {id, name, icon, memberCount, ownerId, counts: {channels, text, voice, categories, roles}}}}` atau 404 `{success: false, error: "Guild tidak ditemukan."}`

- [ ] **Step 1: Tulis failing test**

Buat `api/__tests__/guilds.test.js`:

```js
import test, {after, before} from "node:test";
import assert from "node:assert/strict";

process.env.API_AUTH_TOKEN = "test-token";

const {default: app} = await import("../server.js");

function fakeGuild(id, name, memberCount) {
  return {
    id,
    name,
    icon: id === "222" ? "abc" : null,
    memberCount,
    ownerId: "owner-1",
    channels: {
      cache: new Map([
        ["c1", {id: "c1", type: 0}],
        ["c2", {id: "c2", type: 2}],
        ["c3", {id: "c3", type: 4}],
      ]),
    },
    roles: {cache: new Map([["r1", {id: "r1"}], ["r2", {id: "r2"}]])},
  };
}

app.locals.client = {
  guilds: {
    cache: new Map([
      ["111", fakeGuild("111", "Alpha", 10)],
      ["222", fakeGuild("222", "Beta", 25)],
    ]),
  },
};

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test("GET /api/guilds mengembalikan daftar guild", async () => {
  const res = await fetch(`${baseUrl}/api/guilds`, {
    headers: {Authorization: "Bearer test-token"},
  });

  assert.equal(res.status, 200);

  const body = await res.json();

  assert.equal(body.success, true);
  assert.deepEqual(body.data.guilds, [
    {id: "111", name: "Alpha", icon: null, memberCount: 10},
    {id: "222", name: "Beta", icon: "abc", memberCount: 25},
  ]);
});

test("GET /api/guilds/:id mengembalikan detail guild", async () => {
  const res = await fetch(`${baseUrl}/api/guilds/111`, {
    headers: {Authorization: "Bearer test-token"},
  });

  assert.equal(res.status, 200);

  const body = await res.json();

  assert.deepEqual(body.data.guild.counts, {
    channels: 3,
    text: 1,
    voice: 1,
    categories: 1,
    roles: 2,
  });
});

test("GET /api/guilds/:id untuk guild yang tidak dikenal membalas 404", async () => {
  const res = await fetch(`${baseUrl}/api/guilds/999`, {
    headers: {Authorization: "Bearer test-token"},
  });

  assert.equal(res.status, 404);
});

test("GET /api/guilds tanpa token ditolak", async () => {
  const res = await fetch(`${baseUrl}/api/guilds`);

  assert.equal(res.status, 401);
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test`
Expected: FAIL karena route `/api/guilds` belum ada (404) dan `npm test` belum didefinisikan.

- [ ] **Step 3: Implementasi**

Di `package.json` tambahkan script:

```json
"test": "node --test"
```

Di `api/server.js`:

```js
import {ChannelType} from "discord.js";
```

Tambahkan setelah route `/api/health`:

```js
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
```

Ubah:

```js
export function startApiServer() {
```

menjadi:

```js
export function startApiServer(client) {
  app.locals.client = client;
```

dan di `index.js` ubah `startApiServer();` menjadi `startApiServer(client);`.

- [ ] **Step 4: Jalankan test, pastikan lulus**

Run: `npm test`
Expected: PASS semua test `guilds.test.js`.

- [ ] **Step 5: Commit**

```bash
git add index.js api/server.js api/__tests__/guilds.test.js package.json
git commit -m "feat(api): expose bot guild list and detail endpoints"
```

---

## Task 2: Website tooling + i18n foundation (ID/EN)

**Repo:** website (`kaiworks-bot-website`)

**Files:**
- Modify: `package.json`
- Modify: `next.config.mjs`
- Create: `vitest.config.ts`
- Create: `src/i18n/locale.ts`
- Create: `src/i18n/locale.test.ts`
- Create: `src/i18n/request.ts`
- Create: `messages/id.json`
- Create: `messages/en.json`
- Create: `src/components/language-switcher.tsx`
- Modify: `src/app/layout.tsx`

**Interfaces:**
- Produces:
  - `type Locale = "id" | "en"`, `LOCALES`, `DEFAULT_LOCALE`, `LOCALE_COOKIE = "NEXT_LOCALE"`, `resolveLocale(value?: string | null): Locale`
  - `LanguageSwitcher` (client component, tanpa props)
  - `npm test` (Vitest) dan `npm run typecheck`

- [ ] **Step 1: Pasang dependency & tooling**

Run: `npm install next-intl && npm install -D vitest`

Tambahkan script di `package.json`:

```json
"test": "vitest run",
"test:watch": "vitest",
"typecheck": "tsc --noEmit"
```

Buat `vitest.config.ts`:

```ts
import {fileURLToPath} from "node:url";
import {defineConfig} from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
```

- [ ] **Step 2: Tulis failing test**

Buat `src/i18n/locale.test.ts`:

```ts
import {describe, expect, it} from "vitest";
import {resolveLocale} from "./locale";

describe("resolveLocale", () => {
  it("mengembalikan locale yang didukung", () => {
    expect(resolveLocale("id")).toBe("id");
    expect(resolveLocale("en")).toBe("en");
  });

  it("fallback ke Indonesia untuk nilai kosong atau tidak dikenal", () => {
    expect(resolveLocale(undefined)).toBe("id");
    expect(resolveLocale(null)).toBe("id");
    expect(resolveLocale("fr")).toBe("id");
  });
});
```

- [ ] **Step 3: Jalankan test, pastikan gagal**

Run: `npm test`
Expected: FAIL karena `./locale` belum ada.

- [ ] **Step 4: Implementasi i18n**

`src/i18n/locale.ts`:

```ts
export const LOCALES = ["id", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "id";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export function resolveLocale(value?: string | null): Locale {
  return LOCALES.includes(value as Locale) ? (value as Locale) : DEFAULT_LOCALE;
}
```

`src/i18n/request.ts`:

```ts
import {cookies} from "next/headers";
import {getRequestConfig} from "next-intl/server";
import {LOCALE_COOKIE, resolveLocale} from "./locale";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const locale = resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value);

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
```

`next.config.mjs`:

```js
import createNextIntlPlugin from "next-intl/plugin";

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/ai/generate": ["./prompts/**/*"],
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
```

`messages/id.json`:

```json
{
  "common": {
    "loading": "Memuat...",
    "error": "Terjadi kesalahan.",
    "retry": "Coba lagi"
  },
  "nav": {
    "dashboard": "Dashboard",
    "overview": "Overview",
    "blueprint": "Blueprint Studio",
    "logout": "Keluar"
  },
  "dashboard": {
    "title": "Server kamu",
    "subtitle": "Pilih server untuk mulai mengatur KaiWorks.",
    "manage": "Kelola",
    "invite": "Undang bot",
    "empty": "Kamu belum punya server yang bisa dikelola.",
    "noBot": "Bot belum ada di server ini.",
    "sessionExpired": "Sesi Discord sudah kedaluwarsa.",
    "relogin": "Login ulang"
  },
  "overview": {
    "subtitle": "Ringkasan server kamu.",
    "apiDown": "Tidak bisa menghubungi bot saat ini.",
    "retry": "Coba lagi"
  }
}
```

`messages/en.json` memakai key yang sama dengan terjemahan Inggris (mis. `"title": "Your servers"`).

Setelah Task 6 dan 7, tambahkan juga key `dashboard.sessionExpired`, `dashboard.relogin`, `overview.subtitle`, `overview.apiDown`, dan `overview.retry` di kedua file bahasa.

`src/components/language-switcher.tsx`:

```tsx
"use client";

import {useLocale} from "next-intl";
import {useRouter} from "next/navigation";
import {LOCALE_COOKIE, LOCALES, type Locale} from "@/i18n/locale";
import {cn} from "@/lib/utils";

const LABELS: Record<Locale, string> = {id: "ID", en: "EN"};

export function LanguageSwitcher() {
  const locale = useLocale();
  const router = useRouter();

  function change(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }

  return (
    <div className="flex items-center rounded-md border border-white/8 p-0.5">
      {LOCALES.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => change(item)}
          className={cn(
            "rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors",
            locale === item
              ? "bg-white/10 text-ink-100"
              : "text-ink-400 hover:text-ink-100",
          )}
          aria-pressed={locale === item}
        >
          {LABELS[item]}
        </button>
      ))}
    </div>
  );
}
```

`src/app/layout.tsx`: jadikan `async`, bungkus dengan provider:

```tsx
import {NextIntlClientProvider} from "next-intl";
import {getLocale, getMessages} from "next-intl/server";

export default async function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh bg-ink-900 text-ink-100 antialiased">
        <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
```

Untuk Fase 0, header/footer lama tetap di root layout (ditambah `LanguageSwitcher` di kanan header). Task 6 memindahkannya ke route group `(studio)` bersama halaman lama, agar dashboard punya shell sendiri tanpa header ganda.

- [ ] **Step 5: Jalankan test & typecheck**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json next.config.mjs vitest.config.ts src/i18n messages src/components/language-switcher.tsx src/app/layout.tsx
git commit -m "feat(web): add next-intl ID/EN foundation and vitest"
```

---

## Task 3: Discord OAuth dengan Auth.js

**Repo:** website

**Files:**
- Modify: `package.json`
- Create: `src/auth.ts`
- Create: `src/types/next-auth.d.ts`
- Create: `src/app/api/auth/[...nextauth]/route.ts`
- Create: `src/app/login/page.tsx`
- Modify: `src/middleware.ts`
- Modify: `.env.example`

**Interfaces:**
- Produces:
  - `const {handlers, signIn, signOut, auth} = NextAuth(...)` dari `@/auth`
  - `session.discordId: string`, `session.accessToken: string` (server-only)
  - Route `/api/auth/*`, halaman `/login`

- [ ] **Step 1: Pasang dependency**

Run: `npm install next-auth@beta`

- [ ] **Step 2: Implementasi auth**

`src/auth.ts`:

```ts
import NextAuth from "next-auth";
import Discord from "next-auth/providers/discord";

const clientId = process.env.DISCORD_CLIENT_ID;
const clientSecret = process.env.DISCORD_CLIENT_SECRET;

if (!clientId || !clientSecret) {
  throw new Error(
    "DISCORD_CLIENT_ID dan DISCORD_CLIENT_SECRET wajib diisi di environment.",
  );
}

export const {handlers, signIn, signOut, auth} = NextAuth({
  providers: [
    Discord({
      clientId,
      clientSecret,
      authorization: {params: {scope: "identify guilds"}},
    }),
  ],
  callbacks: {
    async jwt({token, account, user}) {
      if (account?.access_token) token.accessToken = account.access_token;
      if (user?.id) token.discordId = user.id;
      return token;
    },
    async session({session, token}) {
      session.discordId = token.discordId as string;
      session.accessToken = token.accessToken as string;
      return session;
    },
  },
});
```

`src/types/next-auth.d.ts`:

```ts
import type {DefaultSession} from "next-auth";

declare module "next-auth" {
  interface Session extends DefaultSession {
    discordId: string;
    accessToken: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    discordId?: string;
    accessToken?: string;
  }
}
```

`src/app/api/auth/[...nextauth]/route.ts`:

```ts
import {handlers} from "@/auth";

export const {GET, POST} = handlers;
```

`src/app/login/page.tsx`:

```tsx
import {redirect} from "next/navigation";
import {auth, signIn} from "@/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{expired?: string}>;
}) {
  const {expired} = await searchParams;

  if (!expired && (await auth())) redirect("/dashboard");

  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-6">
      <h1 className="text-[28px] font-medium tracking-tight">Masuk ke KaiWorks</h1>
      <p className="mt-2 text-center text-sm text-ink-300">
        {expired
          ? "Sesi Discord sudah kedaluwarsa. Login ulang untuk melanjutkan."
          : "Login dengan Discord untuk mengatur bot di server yang kamu kelola."}
      </p>
      <form
        className="mt-8"
        action={async () => {
          "use server";
          await signIn("discord", {redirectTo: "/dashboard"});
        }}
      >
        <button
          type="submit"
          className="h-10 rounded-lg bg-[#5865F2] px-5 text-sm font-medium text-white transition-opacity hover:opacity-90"
        >
          Login with Discord
        </button>
      </form>
    </main>
  );
}
```

`src/middleware.ts` (ganti Basic Auth):

```ts
import {NextResponse} from "next/server";
import {auth} from "@/auth";

export default auth((req) => {
  const {pathname} = req.nextUrl;

  if (pathname.startsWith("/api/auth")) return;

  if (req.auth) return;

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({error: "Tidak diizinkan."}, {status: 401});
  }

  const url = new URL("/login", req.nextUrl);
  url.searchParams.set("next", pathname);

  return NextResponse.redirect(url);
});

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
};
```

`.env.example` tambahkan:

```
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
AUTH_SECRET=
AUTH_URL=http://localhost:3001
```

- [ ] **Step 3: Verifikasi manual**

Run: `npm run dev`, buka `http://localhost:3001/dashboard`.
Expected: redirect ke `/login`; klik tombol → consent Discord → kembali ke `/dashboard`.
Tanpa `DISCORD_CLIENT_ID`/`DISCORD_CLIENT_SECRET` app harus menampilkan error konfigurasi yang jelas, bukan crash misterius.

- [ ] **Step 4: Typecheck & build**

Run: `npm run typecheck && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json src/auth.ts src/types/next-auth.d.ts "src/app/api/auth/[...nextauth]/route.ts" src/app/login/page.tsx src/middleware.ts .env.example
git commit -m "feat(web): add Discord OAuth login with Auth.js"
```

---

## Task 4: Discord guild access layer

**Repo:** website

**Files:**
- Create: `src/lib/discord.ts`
- Test: `src/lib/discord.test.ts`

**Interfaces:**
- Produces:
  - `const MANAGE_GUILD: bigint`
  - `interface DiscordGuild {id: string; name: string; icon: string | null; owner?: boolean; permissions?: string}`
  - `class DiscordAuthError extends Error`
  - `hasManageGuild(guild: DiscordGuild): boolean`
  - `fetchUserGuilds(accessToken: string, fetchImpl?: typeof fetch): Promise<DiscordGuild[]>`
  - `guildIconUrl(guild: {id: string; icon: string | null}, size?: number): string | null`
  - `interface ServerSummary {id: string; name: string; icon: string | null; memberCount: number | null; botPresent: boolean}`
  - `mergeServerLists(userGuilds: DiscordGuild[], botGuilds: Array<{id: string; memberCount: number}>): ServerSummary[]`

- [ ] **Step 1: Tulis failing test**

`src/lib/discord.test.ts`:

```ts
import {describe, expect, it, vi} from "vitest";
import {DiscordAuthError, fetchUserGuilds, guildIconUrl, hasManageGuild, mergeServerLists} from "./discord";

describe("hasManageGuild", () => {
  it("mengizinkan owner walau permissions kosong", () => {
    expect(hasManageGuild({id: "1", name: "A", icon: null, owner: true, permissions: "0"})).toBe(true);
  });

  it("mengecek bit Manage Guild (0x20)", () => {
    expect(hasManageGuild({id: "1", name: "A", icon: null, permissions: "32"})).toBe(true);
    expect(hasManageGuild({id: "1", name: "A", icon: null, permissions: "8"})).toBe(false);
    expect(hasManageGuild({id: "1", name: "A", icon: null})).toBe(false);
  });
});

describe("fetchUserGuilds", () => {
  it("memaginasi daftar guild sampai halaman terakhir", async () => {
    const page1 = Array.from({length: 200}, (_, i) => ({id: String(i + 1).padStart(18, "0"), name: `G${i}`, icon: null}));
    const page2 = [{id: "999999999999999999", name: "Last", icon: null}];

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(page1), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify(page2), {status: 200}));

    const guilds = await fetchUserGuilds("token", fetchImpl);

    expect(guilds).toHaveLength(201);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][0]).toContain(`after=${page1[199].id}`);
  });

  it("melempar DiscordAuthError saat token ditolak", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("unauthorized", {status: 401}));
    await expect(fetchUserGuilds("expired", fetchImpl)).rejects.toBeInstanceOf(DiscordAuthError);
  });
});

describe("guildIconUrl", () => {
  it("mengembalikan null tanpa icon dan CDN URL dengan icon", () => {
    expect(guildIconUrl({id: "1", icon: null})).toBeNull();
    expect(guildIconUrl({id: "1", icon: "abc"}, 64)).toBe("https://cdn.discordapp.com/icons/1/abc.png?size=64");
    expect(guildIconUrl({id: "1", icon: "a_abc"})).toContain("a_abc.gif");
  });
});

describe("mergeServerLists", () => {
  it("hanya menampilkan guild yang bisa dikelola dan menandai bot hadir", () => {
    const result = mergeServerLists(
      [
        {id: "1", name: "Alpha", icon: null, permissions: "32"},
        {id: "2", name: "Beta", icon: null, permissions: "0"},
        {id: "3", name: "Gamma", icon: null, owner: true, permissions: "0"},
      ],
      [{id: "1", memberCount: 10}],
    );

    expect(result).toEqual([
      {id: "1", name: "Alpha", icon: null, memberCount: 10, botPresent: true},
      {id: "3", name: "Gamma", icon: null, memberCount: null, botPresent: false},
    ]);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- src/lib/discord.test.ts`
Expected: FAIL karena `./discord` belum ada.

- [ ] **Step 3: Implementasi `src/lib/discord.ts`**

```ts
export const MANAGE_GUILD = 1n << 5n;

export interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  owner?: boolean;
  permissions?: string;
}

export class DiscordAuthError extends Error {
  constructor() {
    super("Sesi Discord sudah tidak berlaku. Silakan login ulang.");
    this.name = "DiscordAuthError";
  }
}

export function hasManageGuild(guild: DiscordGuild): boolean {
  if (guild.owner) return true;
  try {
    return (BigInt(guild.permissions ?? "0") & MANAGE_GUILD) === MANAGE_GUILD;
  } catch {
    return false;
  }
}

const DISCORD_API = "https://discord.com/api/v10";
const PAGE_SIZE = 200;

export async function fetchUserGuilds(
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DiscordGuild[]> {
  const guilds: DiscordGuild[] = [];
  let after = "0";

  for (;;) {
    const res = await fetchImpl(
      `${DISCORD_API}/users/@me/guilds?limit=${PAGE_SIZE}&after=${after}`,
      {
        headers: {Authorization: `Bearer ${accessToken}`},
        cache: "no-store",
      },
    );

    if (res.status === 401) throw new DiscordAuthError();
    if (!res.ok) throw new Error(`Discord API error (${res.status})`);

    const page = (await res.json()) as DiscordGuild[];
    guilds.push(...page);

    if (page.length < PAGE_SIZE) break;
    after = page[page.length - 1].id;
  }

  return guilds;
}

export function guildIconUrl(
  guild: {id: string; icon: string | null},
  size = 128,
): string | null {
  if (!guild.icon) return null;
  const ext = guild.icon.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.${ext}?size=${size}`;
}

export interface ServerSummary {
  id: string;
  name: string;
  icon: string | null;
  memberCount: number | null;
  botPresent: boolean;
}

export function mergeServerLists(
  userGuilds: DiscordGuild[],
  botGuilds: Array<{id: string; memberCount: number}>,
): ServerSummary[] {
  const botMap = new Map(botGuilds.map((guild) => [guild.id, guild]));

  return userGuilds
    .filter(hasManageGuild)
    .map((guild) => {
      const bot = botMap.get(guild.id);
      return {
        id: guild.id,
        name: guild.name,
        icon: guild.icon,
        memberCount: bot?.memberCount ?? null,
        botPresent: Boolean(bot),
      };
    })
    .sort(
      (a, b) =>
        Number(b.botPresent) - Number(a.botPresent) ||
        a.name.localeCompare(b.name),
    );
}
```

- [ ] **Step 4: Jalankan test, pastikan lulus**

Run: `npm test -- src/lib/discord.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/discord.ts src/lib/discord.test.ts
git commit -m "feat(web): add Discord guild access helpers"
```

---

## Task 5: Bot API client untuk guild

**Repo:** website

**Files:**
- Modify: `src/lib/bot.ts`
- Test: `src/lib/bot.test.ts`

**Interfaces:**
- Consumes: `botApiBase()` dan `botAuthHeaders()` yang sudah ada.
- Produces:
  - `interface BotGuild {id: string; name: string; icon: string | null; memberCount: number}`
  - `fetchBotGuilds(actorId: string, fetchImpl?: typeof fetch): Promise<BotGuild[]>`
  - `interface BotGuildDetail extends BotGuild {ownerId: string; counts: {channels: number; text: number; voice: number; categories: number; roles: number}}`
  - `fetchBotGuild(guildId: string, actorId: string, fetchImpl?: typeof fetch): Promise<BotGuildDetail>`

- [ ] **Step 1: Tulis failing test**

`src/lib/bot.test.ts`:

```ts
import {afterEach, describe, expect, it, vi} from "vitest";
import {BotApiError, fetchBotGuilds, fetchBotGuild} from "./bot";

afterEach(() => vi.unstubAllEnvs());

describe("fetchBotGuilds", () => {
  it("memanggil API bot dengan token dan actor", async () => {
    vi.stubEnv("BOT_API_URL", "https://api.example.com/");
    vi.stubEnv("BOT_API_TOKEN", "secret");

    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({success: true, data: {guilds: [{id: "1", name: "A", icon: null, memberCount: 3}]}}),
        {status: 200},
      ),
    );

    const guilds = await fetchBotGuilds("user-1", fetchImpl);

    expect(guilds).toEqual([{id: "1", name: "A", icon: null, memberCount: 3}]);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.example.com/api/guilds",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer secret",
          "X-Actor-Id": "user-1",
        }),
      }),
    );
  });

  it("melempar error saat API membalas gagal", async () => {
    vi.stubEnv("BOT_API_URL", "https://api.example.com");
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({success: false, error: "Bot client belum siap."}), {status: 503}),
    );

    await expect(fetchBotGuilds("user-1", fetchImpl)).rejects.toMatchObject({
      name: "BotApiError",
      status: 503,
    });
  });
});

describe("fetchBotGuild", () => {
  it("mengembalikan detail guild", async () => {
    vi.stubEnv("BOT_API_URL", "https://api.example.com");
    const detail = {id: "1", name: "A", icon: null, memberCount: 3, ownerId: "o", counts: {channels: 1, text: 1, voice: 0, categories: 0, roles: 2}};
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({success: true, data: {guild: detail}}), {status: 200}),
    );

    await expect(fetchBotGuild("1", "user-1", fetchImpl)).resolves.toEqual(detail);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- src/lib/bot.test.ts`
Expected: FAIL karena fungsi belum ada.

- [ ] **Step 3: Implementasi di `src/lib/bot.ts`**

Tambahkan:

```ts
export interface BotGuild {
  id: string;
  name: string;
  icon: string | null;
  memberCount: number;
}

export interface BotGuildDetail extends BotGuild {
  ownerId: string;
  counts: {
    channels: number;
    text: number;
    voice: number;
    categories: number;
    roles: number;
  };
}

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  error?: string;
}

export class BotApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "BotApiError";
    this.status = status;
  }
}

async function botFetch<T>(
  path: string,
  actorId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const res = await fetchImpl(`${botApiBase()}${path}`, {
    headers: {
      ...botAuthHeaders(),
      "X-Actor-Id": actorId,
    },
    cache: "no-store",
  });

  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!res.ok || !body?.success || body.data === undefined) {
    throw new BotApiError(
      body?.error ?? `API bot error (${res.status}).`,
      res.status,
    );
  }

  return body.data;
}

export async function fetchBotGuilds(
  actorId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BotGuild[]> {
  const data = await botFetch<{guilds: BotGuild[]}>("/api/guilds", actorId, fetchImpl);
  return data.guilds;
}

export async function fetchBotGuild(
  guildId: string,
  actorId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BotGuildDetail> {
  const data = await botFetch<{guild: BotGuildDetail}>(
    `/api/guilds/${encodeURIComponent(guildId)}`,
    actorId,
    fetchImpl,
  );
  return data.guild;
}
```

- [ ] **Step 4: Jalankan test, pastikan lulus**

Run: `npm test -- src/lib/bot.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/bot.ts src/lib/bot.test.ts
git commit -m "feat(web): add guild endpoints to bot API client"
```

---

## Task 6: Dashboard shell + server list page

**Repo:** website

**Files:**
- Create: `src/app/dashboard/layout.tsx`
- Create: `src/app/dashboard/page.tsx`
- Create: `src/components/app-shell.tsx`
- Create: `src/components/server-card.tsx`
- Modify: `src/components/brand.tsx`
- Modify: `src/app/layout.tsx` (metadata + font display)
- Modify: `src/app/globals.css` (token emas + font display)

**Interfaces:**
- Consumes: `auth()` (Task 3), `fetchUserGuilds`/`mergeServerLists`/`guildIconUrl` (Task 4), `fetchBotGuilds` (Task 5), `LanguageSwitcher` (Task 2).
- Produces: route `/dashboard` yang menampilkan server user.

- [ ] **Step 1: Tambah token visual**

Di `src/app/globals.css` dalam `@theme` tambahkan:

```css
--color-gold-300: #e8c98a;
--color-gold-400: #d6a756;
--color-gold-500: #b98a3e;
--font-display: var(--font-instrument-serif), Georgia, "Times New Roman", serif;
```

Di `src/app/layout.tsx` tambahkan font:

```tsx
import {Instrument_Serif} from "next/font/google";

const instrumentSerif = Instrument_Serif({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-instrument-serif",
});
```

dan sertakan `instrumentSerif.variable` pada `className` `<html>`.

- [ ] **Step 2: Implementasi shell**

Pisahkan dulu chrome lama dari dashboard: pindahkan `src/app/page.tsx` ke
`src/app/(studio)/page.tsx`, `src/app/blueprints/[id]/page.tsx` ke
`src/app/(studio)/blueprints/[id]/page.tsx`, lalu pindahkan `<header>`/`<footer>` dari
`src/app/layout.tsx` ke `src/app/(studio)/layout.tsx` baru. Root layout hanya berisi
`html`, `body`, dan provider. URL tidak berubah.

`src/components/brand.tsx`:

```tsx
import Image from "next/image";
import Link from "next/link";

export function Brand({compact = false}: {compact?: boolean}) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5">
      <Image src="/logo.png" alt="" width={28} height={28} priority className="h-7 w-7 object-contain" aria-hidden />
      <span className="text-[15px] font-semibold tracking-tight text-ink-100">KaiWorks</span>
      {!compact ? <span className="hidden text-[12px] text-ink-400 sm:inline">Control Panel</span> : null}
    </Link>
  );
}
```

`src/components/app-shell.tsx` (server component, tanpa state):

```tsx
import Link from "next/link";
import type {ReactNode} from "react";
import {LayoutDashboard, Palette} from "lucide-react";
import {useTranslations} from "next-intl";
import {Brand} from "@/components/brand";
import {LanguageSwitcher} from "@/components/language-switcher";

export function AppShell({
  children,
  user,
}: {
  children: ReactNode;
  user: {name: string; image?: string | null};
}) {
  const t = useTranslations("nav");

  const items = [
    {href: "/dashboard", label: t("dashboard"), icon: LayoutDashboard},
    {href: "/", label: t("blueprint"), icon: Palette},
  ];

  return (
    <div className="flex min-h-dvh bg-ink-950">
      <aside className="hidden w-60 shrink-0 border-r border-white/8 bg-ink-900 p-4 md:flex md:flex-col">
        <Brand compact />
        <nav className="mt-8 flex flex-col gap-1">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-ink-300 transition-colors hover:bg-white/5 hover:text-ink-100"
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto rounded-lg border border-white/8 bg-ink-850 p-3 font-mono text-[11px] text-ink-400">
          KaiWorks v2.0
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-white/8 bg-ink-900/80 px-4 backdrop-blur sm:px-6">
          <div className="md:hidden">
            <Brand compact />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <LanguageSwitcher />
            <div className="flex items-center gap-2">
              {user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.image} alt="" className="h-7 w-7 rounded-full" />
              ) : null}
              <span className="hidden text-[12px] text-ink-300 sm:inline">{user.name}</span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
```

Catatan: `AppShell` memakai hook `useTranslations`, jadi file ini harus tetap server component (hook next-intl bisa dipakai di server component). Tidak perlu `"use client"`. `cn` tidak dipakai di atas; hapus import jika tidak dipakai.

`src/app/dashboard/layout.tsx`:

```tsx
import {redirect} from "next/navigation";
import type {ReactNode} from "react";
import {auth} from "@/auth";
import {AppShell} from "@/components/app-shell";

export default async function DashboardLayout({children}: {children: ReactNode}) {
  const session = await auth();

  if (!session?.user) redirect("/login");

  return (
    <AppShell user={{name: session.user.name ?? "User", image: session.user.image}}>
      {children}
    </AppShell>
  );
}
```

- [ ] **Step 3: Server list page**

`src/components/server-card.tsx`:

```tsx
import Link from "next/link";
import {ArrowRight, Plus} from "lucide-react";
import {guildIconUrl, type ServerSummary} from "@/lib/discord";

export function ServerCard({
  server,
  clientId,
  labels,
}: {
  server: ServerSummary;
  clientId: string;
  labels: {manage: string; invite: string; noBot: string};
}) {
  const icon = guildIconUrl(server);

  const inviteUrl =
    `https://discord.com/oauth2/authorize?client_id=${clientId}` +
    `&scope=bot%20applications.commands&guild_id=${server.id}&disable_guild_select=true`;

  return (
    <article className="flex items-center gap-4 rounded-xl border border-white/8 bg-ink-850 p-4 transition-colors hover:border-white/15">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-700 font-mono text-sm text-ink-300">
        {icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={icon} alt="" className="h-full w-full object-cover" />
        ) : (
          server.name.slice(0, 2).toUpperCase()
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-medium text-ink-100">{server.name}</h3>
        <p className="mt-0.5 font-mono text-[11px] text-ink-400">
          {server.botPresent
            ? server.memberCount !== null
              ? `${server.memberCount} member`
              : "bot online"
            : labels.noBot}
        </p>
      </div>

      {server.botPresent ? (
        <Link
          href={`/dashboard/${server.id}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gold-400/30 bg-gold-400/10 px-3 text-[12px] font-medium text-gold-300 transition-colors hover:bg-gold-400/15"
        >
          {labels.manage}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      ) : (
        <a
          href={inviteUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink-100 px-3 text-[12px] font-medium text-ink-950 transition-opacity hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          {labels.invite}
        </a>
      )}
    </article>
  );
}
```

`src/app/dashboard/page.tsx`:

```tsx
import {getTranslations} from "next-intl/server";
import {auth} from "@/auth";
import {fetchBotGuilds} from "@/lib/bot";
import {DiscordAuthError, fetchUserGuilds, mergeServerLists} from "@/lib/discord";
import {ServerCard} from "@/components/server-card";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.accessToken) {
    return <p className="text-sm text-dc-red">Sesi Discord tidak ditemukan. Login ulang.</p>;
  }

  const t = await getTranslations("dashboard");

  let userGuilds;

  try {
    userGuilds = await fetchUserGuilds(session.accessToken);
  } catch (error) {
    if (error instanceof DiscordAuthError) {
      return (
        <p className="text-sm text-dc-red">
          {t("sessionExpired")}{" "}
          <a className="underline" href="/api/auth/signin">
            {t("relogin")}
          </a>
        </p>
      );
    }

    throw error;
  }

  const botGuilds = await fetchBotGuilds(session.discordId).catch(() => []);

  const servers = mergeServerLists(userGuilds, botGuilds);

  return (
    <div>
      <header>
        <h1 className="font-display text-[30px] leading-none tracking-tight text-ink-100">
          {t("title")}
        </h1>
        <p className="mt-2 text-sm text-ink-300">{t("subtitle")}</p>
      </header>

      <div className="mt-8 grid gap-3">
        {servers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 px-6 py-12 text-center text-sm text-ink-300">
            {t("empty")}
          </p>
        ) : (
          servers.map((server) => (
            <ServerCard
              key={server.id}
              server={server}
              clientId={process.env.DISCORD_CLIENT_ID ?? ""}
              labels={{manage: t("manage"), invite: t("invite"), noBot: t("noBot")}}
            />
          ))
        )}
      </div>
    </div>
  );
}
```

Catatan: `useTranslations` boleh dipakai di server component async? Di next-intl, `useTranslations` adalah hook dan tidak boleh dipanggil setelah `await` di server component? Sebenarnya di server component, hook next-intl bekerja, tapi React melarang hook setelah await? Server components tidak punya rules of hooks yang sama, tetapi next-intl menyarankan `getTranslations` untuk async server components. Gunakan `const t = await getTranslations("dashboard");` dari `next-intl/server` sebelum atau sesudah await (aman). Ubah contoh di atas: import `getTranslations` dan `const t = await getTranslations("dashboard");` di awal.

- [ ] **Step 4: Verifikasi**

Run: `npm run typecheck && npm run build`
Expected: PASS.

Manual: login, `/dashboard` menampilkan server yang dikelola; server tanpa bot punya tombol invite.

- [ ] **Step 5: Commit**

```bash
git add src/app/dashboard src/app/"(studio)" src/components/app-shell.tsx src/components/server-card.tsx src/components/brand.tsx src/app/layout.tsx src/app/globals.css
git commit -m "feat(web): add dashboard shell and server list"
```

---

## Task 7: Guild overview page + access guard

**Repo:** website

**Files:**
- Create: `src/lib/guild-access.ts`
- Test: `src/lib/guild-access.test.ts`
- Create: `src/app/dashboard/[guildId]/layout.tsx`
- Create: `src/app/dashboard/[guildId]/page.tsx`

**Interfaces:**
- Consumes: `fetchUserGuilds`/`hasManageGuild` (Task 4), `fetchBotGuild` (Task 5), `auth()` (Task 3).
- Produces:
  - `findManageableGuild(guilds: DiscordGuild[], guildId: string): DiscordGuild | null`
  - Route `/dashboard/[guildId]`.

- [ ] **Step 1: Tulis failing test**

`src/lib/guild-access.test.ts`:

```ts
import {describe, expect, it} from "vitest";
import {findManageableGuild} from "./guild-access";

const guilds = [
  {id: "1", name: "Alpha", icon: null, permissions: "32"},
  {id: "2", name: "Beta", icon: null, permissions: "0"},
];

describe("findManageableGuild", () => {
  it("menemukan guild yang boleh dikelola", () => {
    expect(findManageableGuild(guilds, "1")?.name).toBe("Alpha");
  });

  it("menolak guild tanpa Manage Guild", () => {
    expect(findManageableGuild(guilds, "2")).toBeNull();
  });

  it("menolak guild yang tidak dikenal", () => {
    expect(findManageableGuild(guilds, "999")).toBeNull();
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test -- src/lib/guild-access.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementasi**

`src/lib/guild-access.ts`:

```ts
import {hasManageGuild, type DiscordGuild} from "./discord";

export function findManageableGuild(
  guilds: DiscordGuild[],
  guildId: string,
): DiscordGuild | null {
  const guild = guilds.find((item) => item.id === guildId);
  return guild && hasManageGuild(guild) ? guild : null;
}
```

`src/app/dashboard/[guildId]/layout.tsx`:

```tsx
import {notFound, redirect} from "next/navigation";
import type {ReactNode} from "react";
import {auth} from "@/auth";
import {DiscordAuthError, fetchUserGuilds} from "@/lib/discord";
import {findManageableGuild} from "@/lib/guild-access";

export default async function GuildLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{guildId: string}>;
}) {
  const {guildId} = await params;
  const session = await auth();

  if (!session?.accessToken) redirect("/login");

  let guilds;

  try {
    guilds = await fetchUserGuilds(session.accessToken);
  } catch (error) {
    if (error instanceof DiscordAuthError) redirect("/login?expired=1");
    throw error;
  }

  if (!findManageableGuild(guilds, guildId)) notFound();

  return children;
}
```

`src/app/dashboard/[guildId]/page.tsx`:

```tsx
import Link from "next/link";
import {notFound, redirect} from "next/navigation";
import {getTranslations} from "next-intl/server";
import {auth} from "@/auth";
import {BotApiError, fetchBotGuild} from "@/lib/bot";

export default async function GuildOverviewPage({params}: {params: Promise<{guildId: string}>}) {
  const {guildId} = await params;
  const session = await auth();
  const t = await getTranslations("overview");

  if (!session?.discordId) redirect("/login");

  let guild;

  try {
    guild = await fetchBotGuild(guildId, session.discordId);
  } catch (error) {
    if (error instanceof BotApiError && error.status === 404) notFound();

    return (
      <div className="rounded-xl border border-white/8 bg-ink-850 p-6">
        <p className="text-sm text-ink-300">{t("apiDown")}</p>
        <Link
          href={`/dashboard/${guildId}`}
          className="mt-3 inline-block text-[13px] text-gold-300 underline"
        >
          {t("retry")}
        </Link>
      </div>
    );
  }

  const stats = [
    [t("member"), guild.memberCount],
    [t("channels"), guild.counts.channels],
    [t("roles"), guild.counts.roles],
    [t("categories"), guild.counts.categories],
  ] as const;

  return (
    <div>
      <h1 className="font-display text-[30px] leading-none tracking-tight">{guild.name}</h1>
      <p className="mt-2 text-sm text-ink-300">{t("subtitle")}</p>

      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/8 bg-ink-850 p-4">
            <div className="font-mono text-[11px] uppercase tracking-wide text-ink-400">{label}</div>
            <div className="mt-2 text-[22px] font-medium text-ink-100">{value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
```

Tambahkan key `overview.subtitle` di `messages/id.json` dan `messages/en.json`.

- [ ] **Step 4: Jalankan test & verifikasi**

Run: `npm test && npm run typecheck && npm run build`
Expected: PASS.

Manual: buka `/dashboard/<guildId>` untuk guild yang dikelola → tampil; guild lain → 404.

- [ ] **Step 5: Commit**

```bash
git add src/lib/guild-access.ts src/lib/guild-access.test.ts "src/app/dashboard/[guildId]"
git commit -m "feat(web): add guild overview with access guard"
```

---

## Task 8: Dokumentasi & polish

**Repo:** website + bot README

**Files:**
- Modify: `kaiworks-bot-website/README.md`
- Modify: `kaiworks-bot-discord/README.md`
- Modify: `.env.example` (kedua repo jika perlu)

- [ ] **Step 1: Update dokumentasi**

Website README: jelaskan panel multi-server, env baru (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `AUTH_SECRET`, `AUTH_URL`, `BOT_API_URL`, `BOT_API_TOKEN`), cara membuat aplikasi Discord OAuth, dan cara menjalankan.

Bot README: tambahkan `GET /api/guilds` dan `GET /api/guilds/:guildId`, serta catatan `startApiServer(client)`.

- [ ] **Step 2: Verifikasi akhir**

Run di website: `npm test && npm run typecheck && npm run build`
Run di bot: `npm test`
Expected: semua PASS.

- [ ] **Step 3: Commit**

```bash
# repo website
git add README.md .env.example
git commit -m "docs(web): document control panel setup"

# repo bot
git add README.md
git commit -m "docs: document guild API endpoints"
```
