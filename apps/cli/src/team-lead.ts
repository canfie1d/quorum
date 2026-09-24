import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { managerBriefIsFilled, ManagerSchema, type Manager } from "@quorum/schema";
import { harnessPath, readHarness, writeHarness } from "./fs-store.js";

const FILE_NAME = "manager.json";

/** User-level seat. Override in tests so a developer machine is never read. */
export function teamLeadDirectory(): string {
  const override = process.env.QUORUM_LEAD_DIR?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), ".quorum");
}

function teamLeadPath(): string {
  return path.join(teamLeadDirectory(), FILE_NAME);
}

export function readRememberedTeamLead(): Manager | null {
  const file = teamLeadPath();
  if (!fs.existsSync(file)) return null;
  try {
    const manager = ManagerSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    return managerBriefIsFilled(manager) ? manager : null;
  } catch {
    return null;
  }
}

export function rememberTeamLead(manager: Manager): void {
  const parsed = ManagerSchema.parse(manager);
  if (!managerBriefIsFilled(parsed)) return;
  const file = teamLeadPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(parsed, null, 2)}\n`);
}

function sameTeamLead(a: Manager, b: Manager): boolean {
  return JSON.stringify(ManagerSchema.parse(a)) === JSON.stringify(ManagerSchema.parse(b));
}

/**
 * The team lead sits with the user, not the directory. Coworkers stay in the
 * project harness. A new project with an empty seat is filled from the last
 * seat the user saved, so choosing another folder does not start the interview over.
 *
 * A project that already has its own team lead is left as-is. The first filled
 * seat Quorum sees is remembered when nothing is stored yet.
 * Returns true when this project's harness changed.
 */
export function installRememberedTeamLead(root: string): boolean {
  if (!fs.existsSync(harnessPath(root))) return false;
  const current = readHarness(root);
  const remembered = readRememberedTeamLead();
  if (!remembered) {
    if (managerBriefIsFilled(current.manager)) rememberTeamLead(current.manager);
    return false;
  }
  if (managerBriefIsFilled(current.manager) || sameTeamLead(current.manager, remembered)) return false;
  writeHarness(root, { ...current, manager: remembered });
  return true;
}
