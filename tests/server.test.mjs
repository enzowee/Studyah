import { test, expect, vi } from "vitest";
import { buildServer } from "../server/server.mjs";
import { selectExcerpts, combineCards, quizSets } from "../src/lib/ai";
test("quiz sets cover distinct concepts across pages within the request budget", () => {
  const cards = Array.from({ length: 25 }, (_, i) => ({
    question: "Concept " + i + "?",
    answer: "Definition " + i,
    page: i + 1,
  }));
  expect(quizSets([cards[0], cards[0]])[0]).toHaveLength(1);
  const groups = quizSets(cards.slice().reverse());
  expect(groups.map((g) => g.length)).toEqual([13, 12]);
  expect(groups.flat().map((e) => e.page)).toEqual(cards.map((c) => c.page));
  const large = quizSets(
    cards.map((c) => ({ ...c, answer: "a".repeat(1200) })),
  );
  expect(large.flat()).toHaveLength(25);
  expect(
    large.every((g) => g.reduce((n, e) => n + e.text.length, 0) <= 4000),
  ).toBe(true);
});
import { once } from "node:events";
function browserToken(response) {
  return response.headers
    .getSetCookie()
    .find((line) => line.startsWith("studyah-device-"))
    ?.split(";")[0];
}

test("one bounded request covers excerpts across a long PDF", () => {
  const pages = Array(300).fill("Notes ".repeat(1000));
  const excerpts = selectExcerpts(pages);
  expect(excerpts).toHaveLength(8);
  expect(excerpts.at(-1).page).toBe(300);
  expect(excerpts.reduce((n, p) => n + p.text.length, 0)).toBe(4000);
  expect(
    combineCards([{ question: "What is ATP?" }], [{ question: "what is ATP" }]),
  ).toHaveLength(1);
});

test("Google verification, concurrent caps, daily reset, logout and upstream failure", async ({
  onTestFinished,
}) => {
  let clock = Date.UTC(2026, 11, 1, 15, 59, 59);
  const env = {
    DB_PATH: ":memory:",
    GOOGLE_CLIENT_ID: "test-google",
    GROQ_API_KEY: "secret-key",
    AI_DAILY_LIMIT: 2,
    AI_SITE_DAILY_LIMIT: 3,
  };
  const verifyGoogle = vi.fn(async (token) => {
    if (token === "bad") throw Error();
    return {
      sub: token,
      email: token + "@example.org",
      email_verified: token !== "unverified",
    };
  });
  const request = vi.fn(async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              cards: [
                {
                  page: 1,
                  question: "What does “Lesson 2” mean?",
                  answer: "Biology",
                  distractors: ["Physics", "Chemistry", "Math"],
                },
                {
                  question: "What is ATP?",
                  answer: "Adenosine triphosphate",
                  distractors: ["ADP", "AMP", "DNA"],
                  page: 1,
                },
                { page: 300, question: "wrong", answer: "wrong" },
              ],
            }),
          },
        },
      ],
    }),
  );
  const app = buildServer({ env, verifyGoogle, request, now: () => clock });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    app.locals.db.close();
  });
  const call = (path, data, cookie = "") =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Flipnote": "1",
        cookie,
      },
      body: JSON.stringify(data),
    });
  const devices = new Map();
  async function login(credential) {
    const r = await call("login", { credential }, devices.get(credential));
    if (browserToken(r)) devices.set(credential, browserToken(r));
    const cookie = r.headers.get("set-cookie");
    expect(cookie).toContain("HttpOnly");
    return { cookie: cookie.split(";")[0], ...(await r.json()) };
  }
  const excerpts = [
    { page: 1, text: "ATP stands for adenosine triphosphate." },
  ];
  const run = (user) =>
    call("generate", { account: user.account, excerpts }, user.cookie);
  expect((await call("login", { credential: "bad" })).status).toBe(401);
  expect(verifyGoogle).toHaveBeenCalledWith("bad", "test-google");
  expect((await call("generate", { excerpts })).status).toBe(401);
  const first = await login("a");
  expect((await call("library-key", { account: first.account })).status).toBe(
    401,
  );
  expect(
    (await call("library-key", { account: "other" }, first.cookie)).status,
  ).toBe(401);
  const libraryKey = await (
    await call("library-key", { account: first.account }, first.cookie)
  ).json();
  expect(libraryKey.material).toBeTruthy();
  expect(first.needsSetup).toBe(true);
  const prefs = { account: first.account, displayName: "Alex", avatar: "blue" };
  expect((await call("profile", prefs)).status).toBe(401);
  expect(
    (await call("profile", { ...prefs, displayName: " " }, first.cookie))
      .status,
  ).toBe(400);
  expect(
    (await call("profile", { ...prefs, account: "other" }, first.cookie))
      .status,
  ).toBe(401);
  const completed = await (await call("profile", prefs, first.cookie)).json();
  expect(completed.needsSetup).toBe(false);
  expect(completed.remaining).toBe(first.remaining);
  expect((await login("a")).profile).toEqual({
    displayName: "Alex",
    avatar: "blue",
  });
  expect(first.resetAt).toBe(Date.UTC(2026, 11, 1, 16));
  expect(first.email).toBe("a@example.org");
  expect(first.verified).toBe(true);
  expect((await (await call("session")).json()).remaining).toBe(0);
  expect((await call("login", { credential: "unverified" })).status).toBe(401);
  expect((await call("change-password", {}, first.cookie)).status).toBe(403);
  app.locals.db
    .prepare("DELETE FROM verified_emails WHERE account=?")
    .run(first.account);
  expect((await run(first)).status).toBe(403);
  expect(request).not.toHaveBeenCalled();
  await login("a");
  expect(JSON.stringify(first)).not.toContain("secret-key");
  expect(
    (await call("generate", { account: "foreign", excerpts }, first.cookie))
      .status,
  ).toBe(401);
  expect(
    (
      await call(
        "generate",
        { account: first.account, excerpts: [] },
        first.cookie,
      )
    ).status,
  ).toBe(400);
  const quiz = (format, count = 1) =>
    call(
      "generate",
      {
        account: first.account,
        excerpts: Array.from({ length: count }, (_, i) => ({
          page: 1,
          text: "Concept " + i,
        })),
        format,
      },
      first.cookie,
    );
  expect((await quiz("unknown")).status).toBe(400);
  expect((await quiz("choice", 17)).status).toBe(400);
  const responses = await Promise.all([
    quiz("choice", 13),
    quiz("identify"),
    run(first),
  ]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 429]);
  expect((await responses.find((r) => r.ok).json()).cards).toHaveLength(1);
  expect(request).toHaveBeenCalledTimes(2);
  const prompts = request.mock.calls.map(
    ([, opts]) => JSON.parse(opts.body).messages[0].content,
  );
  expect(prompts.some((p) => p.includes("distractors"))).toBe(true);
  expect(prompts.some((p) => p.includes("identification"))).toBe(true);
  expect(prompts.some((p) => p.includes("up to 13 concise"))).toBe(true);
  expect(prompts.some((p) => p.includes("up to 1 concise"))).toBe(true);
  expect(request.mock.calls[0][1].headers.Authorization).toBe(
    "Bearer secret-key",
  );
  await call("logout", {}, first.cookie);
  expect((await run(first)).status).toBe(401);
  expect((await login("a")).remaining).toBe(0);
  const second = await login("b");
  expect(
    (
      await (
        await call("library-key", { account: second.account }, second.cookie)
      ).json()
    ).material,
  ).not.toBe(libraryKey.material);
  expect(second.remaining).toBe(2);
  request.mockResolvedValueOnce(new Response("", { status: 429 }));
  expect((await run(second)).status).toBe(503);
  expect((await run(second)).status).toBe(429);
  clock += 999;
  expect((await run(second)).status).toBe(429);
  clock += 1;
  expect((await login("a")).remaining).toBe(2);
  expect((await run(second)).status).toBe(200);
  clock += 7 * 86400000;
  expect((await run(second)).status).toBe(401);
});

test("email verification gates registration, limits attempts and keeps existing sessions separate", async ({
  onTestFinished,
}) => {
  let time = Date.now();
  const sendCode = vi.fn(async () => {});
  const app = buildServer({
    env: {
      DB_PATH: ":memory:",
      GROQ_API_KEY: "test",
      GOOGLE_CLIENT_ID: "test-google",
    },
    request: async () => new Response("", { status: 429 }),
    verifyGoogle: async () => ({
      sub: "student-sub",
      email: "student@example.org",
      email_verified: true,
    }),
    now: () => time,
    sendCode,
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    app.locals.db.close();
  });
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  const post = (route, body, cookie = "") =>
    fetch(base + route, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Flipnote": "1",
        cookie,
      },
      body: JSON.stringify(body),
    });
  const credentials = {
    identifier: "Student@example.org",
    password: "Abcdefgh",
  };
  for (const identifier of ["", "a@b", "missing-domain@"]) {
    for (const route of ["register", "password"])
      expect((await post(route, { ...credentials, identifier })).status).toBe(
        400,
      );
  }
  expect(
    (await post("register", { ...credentials, password: "too short" })).status,
  ).toBe(400);
  for (const password of ["Abcdefg", "abcdefgh"]) {
    expect((await post("register", { ...credentials, password })).status).toBe(
      400,
    );
  }
  const start = await post("register", credentials);
  expect(start.status).toBe(202);
  expect(start.headers.get("set-cookie")).toBeNull();
  const first = await start.json();
  expect(Object.keys(first)).toEqual(["challenge"]);
  expect(sendCode.mock.calls[0][0]).toBe("student@example.org");
  expect(sendCode.mock.calls[0][1]).toMatch(/^[0-9]{6}$/);
  expect((await post("password", credentials)).status).toBe(401);
  expect((await post("resend", first)).status).toBe(429);
  time += 61000;
  const second = await (await post("resend", first)).json();
  expect(
    (await post("verify", { ...first, code: sendCode.mock.calls[0][1] }))
      .status,
  ).toBe(410);
  const code = sendCode.mock.calls[1][1];
  expect(
    (
      await post("verify", {
        ...second,
        code: code === "000000" ? "999999" : "000000",
      })
    ).status,
  ).toBe(400);
  const verified = await post("verify", { ...second, code });
  const state = await verified.json();
  expect(state.needsSetup).toBe(true);
  expect(state.account).toBeTruthy();
  expect(state.method).toBe("email");
  const cookie = verified.headers.get("set-cookie").split(";")[0];
  const device = browserToken(verified);
  expect(device).toBeTruthy();
  const savedProfile = await (
    await post(
      "profile",
      { account: state.account, displayName: "Dani", avatar: "green" },
      cookie,
    )
  ).json();
  expect(savedProfile.needsSetup).toBe(false);
  expect(
    (await (await post("password", credentials, device)).json()).profile
      .displayName,
  ).toBe("Dani");
  expect(
    (await (await fetch(base + "session", { headers: { cookie } })).json())
      .account,
  ).toBe(state.account);
  expect((await post("verify", { ...second, code })).status).toBe(410);
  expect((await post("register", credentials)).status).toBe(409);
  expect(
    (await post("password", { ...credentials, password: "incorrect" })).status,
  ).toBe(401);
  expect(
    (
      await (
        await post(
          "password",
          {
            ...credentials,
            identifier: "student@example.org",
          },
          device,
        )
      ).json()
    ).account,
  ).toBe(state.account);
  expect(sendCode).toHaveBeenCalledTimes(2);
  const third = await (
    await post("register", { ...credentials, identifier: "other@example.org" })
  ).json();
  for (let i = 0; i < 5; i++)
    expect((await post("verify", { ...third, code: "invalid" })).status).toBe(
      i === 4 ? 410 : 400,
    );
  expect(
    (await post("verify", { ...third, code: sendCode.mock.calls[2][1] }))
      .status,
  ).toBe(410);
  const fourth = await (
    await post("register", { ...credentials, identifier: "other@example.org" })
  ).json();
  time += 600001;
  expect(
    (await post("verify", { ...fourth, code: sendCode.mock.calls[3][1] }))
      .status,
  ).toBe(410);
  sendCode.mockRejectedValueOnce(Error("mail unavailable"));
  expect(
    (await post("register", { ...credentials, identifier: "fail@example.org" }))
      .status,
  ).toBe(503);
  expect(app.locals.db.prepare("SELECT count(*) n FROM accounts").get().n).toBe(
    1,
  );
  expect(state.email).toBe("student@example.org");
  expect(state.verified).toBe(true);
  const challengeResponse = await post("password", credentials);
  expect(challengeResponse.status).toBe(202);
  expect(challengeResponse.headers.get("set-cookie")).toBeNull();
  const challenge = await challengeResponse.json();
  expect(challenge.device).toBe(true);
  const secondBrowser = await post("verify", {
    challenge: challenge.challenge,
    code: sendCode.mock.calls.at(-1)[1],
  });
  const otherDevice = browserToken(secondBrowser);
  expect(otherDevice).toBeTruthy();
  const other = secondBrowser.headers.get("set-cookie").split(";")[0];
  const updated = {
    currentPassword: credentials.password,
    newPassword: "ABCDEFGH",
  };
  expect((await post("change-password", updated)).status).toBe(401);
  expect(
    (
      await post(
        "change-password",
        { ...updated, currentPassword: "wrong" },
        cookie,
      )
    ).status,
  ).toBe(403);
  for (const newPassword of ["Abcdefg", "abcdefgh"]) {
    expect(
      (await post("change-password", { ...updated, newPassword }, cookie))
        .status,
    ).toBe(400);
  }
  const changed = await post("change-password", updated, cookie);
  expect(changed.status).toBe(200);
  const current = changed.headers.get("set-cookie").split(";")[0];
  for (const old of [cookie, other]) {
    expect(
      (
        await (
          await fetch(base + "session", { headers: { cookie: old } })
        ).json()
      ).account,
    ).toBeNull();
  }
  expect((await post("password", credentials)).status).toBe(401);
  expect(
    (
      await post(
        "password",
        { ...credentials, password: updated.newPassword },
        browserToken(changed),
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await post(
        "password",
        { ...credentials, password: updated.newPassword },
        otherDevice,
      )
    ).status,
  ).toBe(202);
  const googleResponse = await post("login", { credential: "google" });
  const google = await googleResponse.json();
  expect(google.account).not.toBe(state.account);
  expect(
    (
      await post(
        "generate",
        { account: state.account, excerpts: [{ page: 1, text: "test" }] },
        current,
      )
    ).status,
  ).toBe(503);
  expect(
    (
      await (
        await post(
          "login",
          { credential: "google" },
          browserToken(googleResponse),
        )
      ).json()
    ).remaining,
  ).toBe(state.remaining - 1);
}, 30000);
test("SMTP configuration can change without restarting", async ({
  onTestFinished,
}) => {
  const env = { DB_PATH: ":memory:" };
  const app = buildServer({ env });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    app.locals.db.close();
  });
  const session = async () =>
    (
      await fetch("http://127.0.0.1:" + server.address().port + "/api/session")
    ).json();
  expect((await session()).emailReady).toBe(false);
  env.SMTP_USER = "sender@example.org";
  env.SMTP_PASS = "test app password";
  const configured = await session();
  expect(configured.emailReady).toBe(true);
  expect(JSON.stringify(configured)).not.toContain(env.SMTP_PASS);
});

test("returning Google accounts require a code on a new browser or after trust expiry", async ({
  onTestFinished,
}) => {
  let time = Date.now();
  const sendCode = vi.fn();
  const app = buildServer({
    env: { DB_PATH: ":memory:", GOOGLE_CLIENT_ID: "fixture" },
    verifyGoogle: async () => ({
      sub: "id",
      email: "member@example.org",
      email_verified: true,
    }),
    sendCode,
    now: () => time,
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    app.locals.db.close();
  });
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  const post = (path, body, cookie = "") =>
    fetch(base + path, {
      method: "POST",
      headers: {
        cookie,
        "Content-Type": "application/json",
        "X-Flipnote": "1",
      },
      body: JSON.stringify(body),
    });
  const login = (cookie) => post("login", { credential: "test" }, cookie);
  const original = await login();
  expect(original.status).toBe(200);
  expect(sendCode).not.toHaveBeenCalled();
  expect(
    (
      await post("register", {
        identifier: "member@example.org",
        password: "Password",
      })
    ).status,
  ).toBe(409);
  const pending = await login();
  expect(pending.status).toBe(202);
  expect(pending.headers.has("set-cookie")).toBe(false);
  const { challenge } = await pending.json();
  expect((await post("verify", { challenge, code: "wrong" })).status).toBe(400);
  const code = sendCode.mock.calls[0][1];
  const confirmed = await post("verify", { challenge, code });
  expect(confirmed.status).toBe(200);
  expect((await post("verify", { challenge, code })).status).toBe(410);
  expect((await login(browserToken(confirmed))).status).toBe(200);
  time += 30 * 86400000;
  expect((await login(browserToken(confirmed))).status).toBe(202);
});
