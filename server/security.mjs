import { rateLimit } from "express-rate-limit";
import { isAbsolute, resolve, relative, sep } from "node:path";
import { isIP } from "node:net";

const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const policy = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "frame-src https://accounts.google.com/gsi/",
  "connect-src 'self' https://accounts.google.com/gsi/",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "img-src 'self' data: blob: https://accounts.google.com",
].join("; ");

export function checkConfig(env) {
  const production = env.NODE_ENV === "production";
  if (
    env.NODE_ENV &&
    !["production", "test", "development"].includes(env.NODE_ENV)
  )
    throw Error("Unexpected NODE_ENV");
  if (
    !production &&
    env.HOST &&
    !localHosts.has(env.HOST) &&
    env.HOST !== "::1"
  )
    throw Error("Development must bind to loopback.");
  for (const [name, max] of Object.entries({
    PORT: 65535,
    SMTP_PORT: 65535,
    AI_DAILY_LIMIT: 1000,
    AI_SITE_DAILY_LIMIT: 10000,
    AI_MONTHLY_LIMIT: 300000,
    MAIL_DAILY_LIMIT: 10000,
  })) {
    if (
      env[name] !== undefined &&
      (!/^\d+$/.test(env[name]) ||
        +env[name] > max ||
        (!+env[name] && name.endsWith("PORT")))
    )
      throw Error("Invalid setting: " + name);
  }
  for (const name of Object.keys(env)) {
    if (/^VITE_.*(KEY|TOKEN|PASS|SECRET|CREDENTIAL|SMTP)/i.test(name))
      throw Error("Keep credentials out of VITE_ variables.");
  }
  if (env.DB_PATH) {
    const rel = relative(resolve("dist"), resolve(env.DB_PATH));
    if (!isAbsolute(rel) && !rel.startsWith(".." + sep) && rel !== "..")
      throw Error("Keep the database outside dist.");
  }
  for (const name of ["TLS_CERT_FILE", "TLS_KEY_FILE"]) {
    if (!env[name]) continue;
    const rel = relative(resolve("dist"), resolve(env[name]));
    if (
      !isAbsolute(env[name]) ||
      (!isAbsolute(rel) && !rel.startsWith(".." + sep))
    )
      throw Error("Use absolute TLS paths outside dist.");
  }
  if (!production) return;
  let url;
  try {
    url = new URL(env.PUBLIC_ORIGIN);
  } catch {
    throw Error("Set PUBLIC_ORIGIN to the production HTTPS origin.");
  }
  if (
    url.protocol !== "https:" ||
    url.origin !== env.PUBLIC_ORIGIN ||
    localHosts.has(url.hostname) ||
    !url.hostname.includes(".") ||
    url.hostname.endsWith(".localhost") ||
    isIP(url.hostname)
  )
    throw Error(
      "Use the exact public HTTPS origin, without path or trailing slash.",
    );
  if (!env.DB_PATH || !isAbsolute(env.DB_PATH))
    throw Error("Provide an absolute persistent DB_PATH.");
  if (env.DEBUG || env.NODE_DEBUG || env.NODE_TLS_REJECT_UNAUTHORIZED === "0")
    throw Error("Disable debugging and enable TLS validation.");
  if (
    env.TRUSTED_PROXY &&
    (!isIP(env.TRUSTED_PROXY) || ["0.0.0.0", "::"].includes(env.TRUSTED_PROXY))
  )
    throw Error("Specify one trusted proxy IP.");
  if (!env.TRUSTED_PROXY && !(env.TLS_CERT_FILE && env.TLS_KEY_FILE))
    throw Error("Configure a trusted TLS proxy or TLS certificate and key.");
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASS))
    throw Error("Incomplete SMTP settings.");
  if (env.GROQ_API_KEY && (!env.AI_SITE_DAILY_LIMIT || !env.AI_MONTHLY_LIMIT))
    throw Error("Set explicit Groq site limits in production.");
  for (const name of [
    "GOOGLE_CLIENT_ID",
    "SMTP_USER",
    "SMTP_PASS",
    "GROQ_API_KEY",
  ]) {
    const value = env[name];
    if (
      value &&
      (/^(test|example|placeholder|changeme|your[-_ ])/i.test(value) ||
        value.trim() !== value)
    )
      throw Error("Check production setting: " + name);
  }
  if (
    env.GOOGLE_CLIENT_ID &&
    !env.GOOGLE_CLIENT_ID.endsWith(".apps.googleusercontent.com")
  )
    throw Error("Invalid Google client ID.");
  if (env.GROQ_API_KEY && !env.GROQ_API_KEY.startsWith("gsk_"))
    throw Error("Invalid Groq configuration.");
}

function limiter(limit, windowMs = 60000) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Please try again later." },
  });
}

export function protect(app, env) {
  const production = env.NODE_ENV === "production";
  if (production && env.TRUSTED_PROXY)
    app.set("trust proxy", env.TRUSTED_PROXY);
  app.disable("x-powered-by");
  app.set("query parser", false);
  app.use((req, res, next) => {
    // Only the explicitly trusted TLS terminator may supply forwarding metadata.
    delete req.headers.forwarded;
    if (
      !production ||
      !env.TRUSTED_PROXY ||
      !app.get("trust proxy fn")(req.socket.remoteAddress, 0)
    ) {
      delete req.headers["x-forwarded-for"];
      delete req.headers["x-forwarded-host"];
      delete req.headers["x-forwarded-proto"];
    }
    res.set({
      "Content-Security-Policy":
        policy + (production ? "; upgrade-insecure-requests" : ""),
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy":
        "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    if (production && !req.secure)
      return res.status(403).send("HTTPS required");
    if (production) res.set("Strict-Transport-Security", "max-age=31536000");
    const expected = production
      ? env.PUBLIC_ORIGIN
      : "http://" + req.headers.host;
    if (
      production
        ? req.headers.host !== new URL(expected).host
        : !localHosts.has(req.hostname)
    )
      return res.sendStatus(403);
    if (req.get("Origin") && req.get("Origin") !== expected)
      return res.sendStatus(403);
    next();
  });
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      const site = req.get("Sec-Fetch-Site");
      if (site && !["none", "same-origin"].includes(site))
        return res.sendStatus(403);
      if (production && req.method === "POST" && !req.get("Origin"))
        return res.sendStatus(403);
      if (!["GET", "POST", "HEAD"].includes(req.method))
        return res.sendStatus(405);
      next();
    },
    limiter(120),
  );
  app.use(
    [
      "/api/login",
      "/api/register",
      "/api/password",
      "/api/change-password",
      "/api/verify",
      "/api/resend",
    ],
    limiter(60, 600000),
  );
  app.use("/api/generate", limiter(20));
}
