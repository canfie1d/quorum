import fs from "node:fs";
import path from "node:path";
import { teamLeadDirectory } from "./team-lead.js";

const FILE_NAME = "jev.json";

export type JevMode = "local" | "hosted";

/**
 * Which Jev the hooks ask, per user. Lives next to manager.json, never in a repo,
 * because harness.json is committed and a teammate without a key would silently lose Jev.
 * The compiled hooks read this same file (readJevSettings in hooks.ts).
 */
export type JevSettings = {
  mode: JevMode;
  apiKey?: string;
};

/** What the canvas sees. The key itself never leaves the server. */
export type JevSettingsView = {
  mode: JevMode;
  hasKey: boolean;
  keyHint?: string;
};

export function jevSettingsPath(): string {
  return path.join(teamLeadDirectory(), FILE_NAME);
}

export function readJevSettings(): JevSettings {
  const file = jevSettingsPath();
  if (!fs.existsSync(file)) return { mode: "local" };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { mode?: unknown; apiKey?: unknown };
    const apiKey = typeof parsed.apiKey === "string" && parsed.apiKey.trim() ? parsed.apiKey.trim() : undefined;
    return { mode: parsed.mode === "hosted" ? "hosted" : "local", ...(apiKey ? { apiKey } : {}) };
  } catch {
    return { mode: "local" };
  }
}

export function viewJevSettings(settings: JevSettings = readJevSettings()): JevSettingsView {
  return {
    mode: settings.mode,
    hasKey: Boolean(settings.apiKey),
    ...(settings.apiKey ? { keyHint: settings.apiKey.slice(-4) } : {}),
  };
}

export class JevSettingsError extends Error {}

/**
 * `apiKey`: a string replaces the stored key, null clears it, undefined keeps it.
 * Hosted without a key is refused so the hooks never fall back without saying why.
 */
export function updateJevSettings(input: { mode: JevMode; apiKey?: string | null }): JevSettings {
  const current = readJevSettings();
  let apiKey = current.apiKey;
  if (input.apiKey === null) apiKey = undefined;
  else if (typeof input.apiKey === "string" && input.apiKey.trim()) apiKey = input.apiKey.trim();
  if (input.mode === "hosted" && !apiKey) {
    throw new JevSettingsError("Hosted Jev needs a TypeSafe API key.");
  }
  const next: JevSettings = { mode: input.mode, ...(apiKey ? { apiKey } : {}) };
  const file = jevSettingsPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // The hooks are plain node and cannot reach the OS keychain, so the key sits
  // in a user-only file, the same way ~/.aws/credentials does.
  fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  return next;
}
