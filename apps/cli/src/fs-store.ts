import fs from "node:fs";
import path from "node:path";
import {
  emptyHarness,
  parseHarness,
  parseRunsJsonl,
  serializeRunEvent,
  type Harness,
  type RunEvent,
} from "@quorum/schema";

export const HARNESS_REL = ".quorum/harness.json";
export const RUNS_REL = ".quorum/runs.jsonl";
export const INSTRUCTIONS_REL = ".quorum/instructions.md";

export function resolveRepo(input?: string): string {
  return path.resolve(input || process.cwd());
}

export function harnessPath(root: string): string {
  return path.join(root, HARNESS_REL);
}

export function runsPath(root: string): string {
  return path.join(root, RUNS_REL);
}

export function readHarness(root: string): Harness {
  const file = harnessPath(root);
  if (!fs.existsSync(file)) return emptyHarness();
  return parseHarness(JSON.parse(fs.readFileSync(file, "utf8")));
}

export function readInstructions(root: string): string {
  const file = path.join(root, INSTRUCTIONS_REL);
  if (!fs.existsSync(file)) return "";
  return fs.readFileSync(file, "utf8").replace(/\s+$/, "");
}

export function writeInstructions(root: string, text: string): void {
  const file = path.join(root, INSTRUCTIONS_REL);
  const body = text.replace(/\s+$/, "");
  if (!body) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${body}\n`);
}

export function writeHarness(root: string, harness: Harness): void {
  const file = harnessPath(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const next = { ...harness, updatedAt: new Date().toISOString() };
  fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
}

export function initHarness(root: string, force = false): Harness {
  const file = harnessPath(root);
  if (fs.existsSync(file) && !force) {
    return readHarness(root);
  }
  const harness = emptyHarness();
  writeHarness(root, harness);
  return readHarness(root);
}

export function readRuns(root: string): RunEvent[] {
  const file = runsPath(root);
  if (!fs.existsSync(file)) return [];
  return parseRunsJsonl(fs.readFileSync(file, "utf8"));
}

export function appendRun(root: string, event: RunEvent): void {
  const file = runsPath(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${serializeRunEvent(event)}\n`);
}

export function repoLooksLikeGit(root: string): boolean {
  return fs.existsSync(path.join(root, ".git")) || fs.existsSync(path.join(root, "package.json"));
}
