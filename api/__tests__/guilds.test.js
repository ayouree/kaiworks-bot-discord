import test, {after, before} from "node:test";
import assert from "node:assert/strict";

process.env.API_AUTH_TOKEN = "test-token";
process.env.HMS_API_KEY = "test-key";

const {default: app} = await import("../server.js");

const OWNER_ID = "owner-1";

function fakeGuild(id, name, memberCount) {
  return {
    id,
    name,
    icon: id === "222" ? "abc" : null,
    memberCount,
    ownerId: OWNER_ID,
    channels: {
      cache: new Map([
        ["c1", {id: "c1", type: 0}],
        ["c2", {id: "c2", type: 2}],
        ["c3", {id: "c3", type: 4}],
      ]),
    },
    roles: {cache: new Map([["r1", {id: "r1"}], ["r2", {id: "r2"}]])},
    members: {
      cache: new Map(),
      fetch: async (userId) => {
        if (userId === OWNER_ID) {
          return {permissions: {has: () => true}};
        }

        throw new Error("Unknown Member");
      },
    },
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

const authHeaders = {
  Authorization: "Bearer test-token",
  "X-Actor-Id": OWNER_ID,
};

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test("GET /api/guilds mengembalikan daftar guild", async () => {
  const res = await fetch(`${baseUrl}/api/guilds`, {headers: authHeaders});

  assert.equal(res.status, 200);

  const body = await res.json();

  assert.equal(body.success, true);
  assert.deepEqual(body.data.guilds, [
    {id: "111", name: "Alpha", icon: null, memberCount: 10},
    {id: "222", name: "Beta", icon: "abc", memberCount: 25},
  ]);
});

test("GET /api/guilds/:id mengembalikan detail guild", async () => {
  const res = await fetch(`${baseUrl}/api/guilds/111`, {headers: authHeaders});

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
  const res = await fetch(`${baseUrl}/api/guilds/999`, {headers: authHeaders});

  assert.equal(res.status, 404);
});

test("GET /api/guilds tanpa X-Actor-Id ditolak", async () => {
  const res = await fetch(`${baseUrl}/api/guilds`, {
    headers: {Authorization: "Bearer test-token"},
  });

  assert.equal(res.status, 401);
});

test("GET /api/guilds/:id oleh actor tanpa Manage Guild membalas 403", async () => {
  const res = await fetch(`${baseUrl}/api/guilds/111`, {
    headers: {
      Authorization: "Bearer test-token",
      "X-Actor-Id": "stranger",
    },
  });

  assert.equal(res.status, 403);
});

test("GET /api/guilds tanpa token ditolak", async () => {
  const res = await fetch(`${baseUrl}/api/guilds`);

  assert.equal(res.status, 401);
});

test("rate limit per actor membalas 429 setelah 60 request", async () => {
  const headers = {
    Authorization: "Bearer test-token",
    "X-Actor-Id": "rate-limit-user",
  };

  let lastStatus = 0;

  for (let i = 0; i < 61; i++) {
    const res = await fetch(`${baseUrl}/api/health`, {headers});
    lastStatus = res.status;
  }

  assert.equal(lastStatus, 429);
});
