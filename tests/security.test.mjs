import { test, expect, vi } from "vitest";
import { once } from "node:events";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, unlinkSync, rmdirSync } from "node:fs";
import { buildServer } from "../server/server.mjs";
import { checkConfig } from "../server/security.mjs";
import "fake-indexeddb/auto";
import { get, set, createStore } from "idb-keyval";
import { getDeck, listDecks, saveDeck } from "../src/lib/library.js";

async function listen(app, done) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  done(() => {
    server.close();
    if (app.locals.db.isOpen) app.locals.db.close();
  });
  return "http://127.0.0.1:" + server.address().port;
}

test("production refuses unsafe settings", () => {
  const config = {
    NODE_ENV: "production",
    PUBLIC_ORIGIN: "https://study.example.org",
    TRUSTED_PROXY: "127.0.0.1",
    DB_PATH: resolve("data/accounts.sqlite"),
  };
  expect(() => checkConfig(config)).not.toThrow();
  for (const bad of [
    { DEBUG: "*" },
    { PUBLIC_ORIGIN: "http://localhost" },
    { DB_PATH: resolve("dist/db.sqlite") },
    { TRUSTED_PROXY: "true" },
    { TRUSTED_PROXY: "" },
    { AI_DAILY_LIMIT: "-5" },
    { VITE_GROQ_API_KEY: "forbidden" },
    { GROQ_API_KEY: "test" },
  ])
    expect(() => checkConfig({ ...config, ...bad })).toThrow();
});

test("production only serves the configured HTTPS origin and sets hardened cookies", async ({
  onTestFinished,
}) => {
  const dir = mkdtempSync(join(tmpdir(), "studyah-"));
  const file = join(dir, "test.sqlite");
  const origin = "https://study.example.org";
  const env = {
    NODE_ENV: "production",
    PUBLIC_ORIGIN: origin,
    DB_PATH: file,
    TRUSTED_PROXY: "127.0.0.1",
    GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com",
  };
  const app = buildServer({
    env,
    verifyGoogle: async () => ({
      email: "student@example.org",
      email_verified: true,
      sub: "one",
    }),
  });
  const base = await listen(app, onTestFinished);
  // The proxy fixture supplies the public Host header.
  const { request } = await import("node:http");
  const call = (proto, from) =>
    new Promise((resolve, reject) => {
      const req = request(
        base + "/api/login",
        {
          method: "POST",
          headers: {
            Host: "study.example.org",
            Origin: from,
            "Content-Type": "application/json",
            "X-Flipnote": "1",
            "X-Forwarded-Proto": proto,
          },
        },
        (res) => {
          res.resume();
          resolve(res);
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify({ credential: "fixture" }));
    });
  try {
    expect((await call("http", origin)).statusCode).toBe(403);
    expect(
      (await call("https", "https://elsewhere.example.org")).statusCode,
    ).toBe(403);
    const response = await call("https", origin);
    expect(response.statusCode).toBe(200);
    const cookie = response.headers["set-cookie"][0];
    for (const part of [
      "__Host-studyah=",
      "SameSite=Strict",
      "Secure",
      "HttpOnly",
      "Path=/",
    ])
      expect(cookie).toContain(part);
    expect(response.headers["strict-transport-security"]).toContain("max-age=");
  } finally {
    app.locals.db.close();
    unlinkSync(file);
    rmdirSync(dir);
  }
});

test("browser protections, API limits, request validation and non-public paths", async ({
  onTestFinished,
}) => {
  const base = await listen(
    buildServer({ env: { DB_PATH: ":memory:" } }),
    onTestFinished,
  );
  const r = await fetch(base);
  expect(r.headers.get("content-security-policy")).toContain(
    "frame-ancestors 'none'",
  );
  expect(r.headers.get("x-frame-options")).toBe("DENY");
  expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  expect(r.headers.has("x-powered-by")).toBe(false);
  for (const path of [
    "/.env",
    "/accounts.sqlite",
    "/server.mjs",
    "/server/server.mjs",
    "/shared/password.mjs",
    "/admin",
    "/api/admin",
  ])
    expect((await fetch(base + path)).status).toBe(404);
  const post = (headers, body = "{}") =>
    fetch(base + "/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Flipnote": "1",
        ...headers,
      },
      body,
    });
  const cross = await post({ Origin: "https://other.example.org" });
  expect(cross.status).toBe(403);
  expect(cross.headers.has("access-control-allow-origin")).toBe(false);
  expect((await post({ "X-Flipnote": "" })).status).toBe(403);
  const bad = await post({}, "{");
  expect(bad.status).toBe(400);
  expect(await bad.text()).not.toContain("SyntaxError");
  expect(
    (await post({}, JSON.stringify({ text: "a".repeat(40000) }))).status,
  ).toBe(413);
  let last;
  for (let i = 0; i < 21; i++) last = await post({});
  expect(last.status).toBe(429);
  expect(last.headers.get("retry-after")).toBeTruthy();
});

test("signed-in decks encrypt locally and migrate only for the authenticated owner", async () => {
  const store = createStore("flipnote", "decks");
  const deck = {
    id: "first",
    owner: "account",
    title: "My notes",
    cards: [{ question: "Term", answer: "Definition" }],
  };
  await set(deck.id, deck, store);
  const key = crypto.getRandomValues(new Uint8Array(32));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ material: Buffer.from(key).toString("base64") }),
    ),
  );
  try {
    expect(await listDecks()).toEqual([]);
    await expect(getDeck(deck.id, "another")).rejects.toThrow();
    expect((await listDecks(deck.owner))[0].title).toBe(deck.title);
    expect((await get(deck.id, store)).cards).toBeUndefined();
    await saveDeck({ ...deck, title: "Edited" });
    expect((await getDeck(deck.id, deck.owner)).title).toBe("Edited");
    await expect(saveDeck({ ...deck, owner: null })).rejects.toThrow();
    fetch.mockResolvedValue(new Response("", { status: 401 }));
    await expect(getDeck(deck.id, deck.owner)).rejects.toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});
test("monthly AI and daily mail ceilings stop outbound calls and reset in PHT", async ({
  onTestFinished,
}) => {
  let clock = Date.UTC(2026, 0, 30, 12);
  const request = vi.fn(async () => new Response("", { status: 503 }));
  const sendCode = vi.fn();
  const app = buildServer({
    env: {
      DB_PATH: ":memory:",
      AI_MONTHLY_LIMIT: "1",
      MAIL_DAILY_LIMIT: "1",
      GROQ_API_KEY: "fixture",
      GOOGLE_CLIENT_ID: "fixture",
    },
    now: () => clock,
    request,
    sendCode,
    verifyGoogle: async () => ({
      sub: "student",
      email: "student@example.org",
      email_verified: true,
    }),
  });
  const base = await listen(app, onTestFinished);
  const post = (path, body, cookie = "") =>
    fetch(base + "/api/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Flipnote": "1",
        cookie,
      },
      body: JSON.stringify(body),
    });
  const login = await post("login", { credential: "test" });
  const { account } = await login.json();
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const run = () =>
    post(
      "generate",
      { account, excerpts: [{ page: 1, text: "study note" }] },
      cookie,
    );
  const signup = () =>
    post("register", {
      identifier: "user@example.org",
      password: "Study with a long passphrase",
    });
  expect((await signup()).status).toBe(202);
  expect((await signup()).status).toBe(429);
  expect(sendCode).toHaveBeenCalledTimes(1);
  expect((await run()).status).toBe(503);
  clock += 86400000;
  expect((await signup()).status).toBe(202);
  expect((await run()).status).toBe(429);
  expect(request).toHaveBeenCalledTimes(1);
  clock += 86400000;
  expect((await run()).status).toBe(503);
  expect(request).toHaveBeenCalledTimes(2);
}, 15000);
