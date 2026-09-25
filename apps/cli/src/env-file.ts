import fs from "node:fs";
import path from "node:path";

/**
 * Fill missing Jev keys from the nearest `.env`, walking up from `start` and
 * stopping at the git root. Does not override a key already in the environment.
 * Mirrors loadProjectEnv in the compiled hooks.
 */
export function loadJevEnv(start = process.cwd()): void {
  let dir = path.resolve(start);
  for (let i = 0; i < 20; i++) {
    const file = path.join(dir, ".env");
    if (fs.existsSync(file)) applyJevEnvFile(fs.readFileSync(file, "utf8"));
    if (envJevApiKey() || fs.existsSync(path.join(dir, ".git"))) return;
    const parent = path.dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

export function applyJevEnvFile(text: string): void {
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    let key = line.slice(0, eq).trim();
    if (key.startsWith("export ")) key = key.slice("export ".length).trim();
    if (key !== "TYPESAFE_API_KEY" && key !== "JEV_API_KEY") continue;
    if (process.env[key]?.trim()) continue;
    const value = unquote(line.slice(eq + 1).trim());
    if (value) process.env[key] = value;
  }
}

export function envJevApiKey(): string | undefined {
  const key = (
    process.env.TYPESAFE_API_KEY ||
    process.env.JEV_API_KEY ||
    ""
  ).trim();
  return key || undefined;
}

function unquote(value: string): string {
  if (value.length >= 2) {
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.endsWith(quote))
      return value.slice(1, -1);
  }
  return value;
}
