import fs from "node:fs";
import path from "node:path";
import { envJevApiKey } from "./env-file.js";
import { teamLeadDirectory } from "./team-lead.js";

const FILE_NAME = "jev.json";

/**
 * TypeSafe key for the hooks, per user. Lives next to manager.json, never in a repo,
 * because harness.json is committed. The compiled hooks read this same file
 * (readJevSettings in hooks.ts). An env key is never copied into the file.
 */
export type JevSettings = {
  apiKey?: string;
};

/** What the canvas sees. The key itself never leaves the server. */
export type JevSettingsView = {
  hasKey: boolean;
  keyHint?: string;
  /** True when the key came from TYPESAFE_API_KEY / JEV_API_KEY, not jev.json. */
  fromEnv?: boolean;
};

export function jevSettingsPath(): string {
  return path.join(teamLeadDirectory(), FILE_NAME);
}

function readStoredJevSettings(): JevSettings {
  const file = jevSettingsPath();
  if (!fs.existsSync(file)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { apiKey?: unknown };
    const apiKey = typeof parsed.apiKey === "string" && parsed.apiKey.trim() ? parsed.apiKey.trim() : undefined;
    return apiKey ? { apiKey } : {};
  } catch {
    return {};
  }
}

export function viewJevSettings(stored: JevSettings = readStoredJevSettings()): JevSettingsView {
  const envKey = envJevApiKey();
  const apiKey = stored.apiKey || envKey;
  const fromEnv = !stored.apiKey && Boolean(envKey);
  return {
    hasKey: Boolean(apiKey),
    ...(apiKey ? { keyHint: apiKey.slice(-4) } : {}),
    ...(fromEnv ? { fromEnv: true } : {}),
  };
}

/**
 * `apiKey`: a string replaces the stored key, null clears it, undefined keeps it.
 * The env key is never copied into jev.json.
 */
export function updateJevSettings(input: { apiKey?: string | null }): JevSettings {
  const current = readStoredJevSettings();
  let apiKey = current.apiKey;
  if (input.apiKey === null) apiKey = undefined;
  else if (typeof input.apiKey === "string" && input.apiKey.trim()) apiKey = input.apiKey.trim();
  const file = jevSettingsPath();
  if (!apiKey) {
    fs.rmSync(file, { force: true });
    return {};
  }
  const next: JevSettings = { apiKey };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // The hooks are plain node and cannot reach the OS keychain, so the key sits
  // in a user-only file, the same way ~/.aws/credentials does.
  fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  return next;
}
