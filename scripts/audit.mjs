// Report paths only. Never print matching credentials.
import { parseEnv } from "node:util";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const env = {
  ...(existsSync(".env") ? parseEnv(readFileSync(".env", "utf8")) : {}),
  ...process.env,
};
const secrets = Object.entries(env)
  .filter(
    ([name, value]) =>
      /^(?:GROQ_API_KEY|SMTP_PASS|GOOGLE_CLIENT_SECRET|ANTHROPIC_API_KEY|SESSION_SECRET|SMTP_USER)$/.test(
        name,
      ) && value.length >= 8,
  )
  .map(([, value]) => value);
const finding =
  /(?:gsk_[A-Za-z0-9]{28,}|sk-(?:ant-)?[\w-]{32,}|gh[pousr]_\w{30,}|github_pat_\w{30,}|AIza[\w-]{35}|AKIA[A-Z0-9]{16}|-----BEGIN [\w ]*PRIVATE KEY-----)/;
const skip = new Set([
  ".git",
  "node_modules",
  ".npm-cache",
  ".venv",
  ".venv312",
  "__pycache__",
  ".env",
]);
let count = 0,
  fail = false;
function scan(path) {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const file = join(path, entry.name);
    if (path === "." && skip.has(entry.name)) continue;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      scan(file);
      continue;
    }
    if (file.startsWith("dist") && !/\.(html|js|mjs|css|woff2)$/.test(file)) {
      console.error("Unexpected build artifact:", file);
      fail = true;
      continue;
    }
    if (
      !/\.(?:html|js|jsx|mjs|cjs|json|css|ts|tsx|md|yaml|yml|example|sh|ps1)$|Dockerfile|Caddyfile/.test(
        file,
      )
    )
      continue;
    count++;
    const content = readFileSync(file, "utf8");
    if (
      finding.test(content) ||
      secrets.some((value) => content.includes(value))
    ) {
      console.error("Possible secret in", file);
      fail = true;
    }
  }
}
scan(".");
console.log(
  "Checked",
  count,
  "source and build files.",
  fail ? "Review findings." : "No matching secrets found.",
);
if (fail) process.exitCode = 1;
