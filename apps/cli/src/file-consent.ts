import fs from "node:fs";
import path from "node:path";
import { teamLeadDirectory } from "./team-lead.js";

const FILE_NAME = "file-consent.json";

/** Where folder approvals live. Override in tests so a developer machine is never read. */
export function fileConsentDirectory(): string {
  const override = process.env.QUORUM_CONSENT_DIR?.trim();
  if (override) return path.resolve(override);
  return teamLeadDirectory();
}

/** One key per directory. Symlinks collapse to the real folder. */
export function projectConsentKey(root: string): string {
  const resolved = path.resolve(root);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

function consentPath(): string {
  return path.join(fileConsentDirectory(), FILE_NAME);
}

function readGrants(): Record<string, string> {
  const file = consentPath();
  if (!fs.existsSync(file)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const grants: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string") grants[key] = value;
    }
    return grants;
  } catch {
    return {};
  }
}

export function hasFileConsent(root: string): boolean {
  return typeof readGrants()[projectConsentKey(root)] === "string";
}

/** Remember a yes for this folder. A later yes for the same folder is a no-op. */
export function grantFileConsent(root: string): string {
  const key = projectConsentKey(root);
  const grants = readGrants();
  if (grants[key]) return key;
  grants[key] = new Date().toISOString();
  const file = consentPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(grants, null, 2)}\n`);
  return key;
}
