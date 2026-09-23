import { agentFilename, compileHarness } from "@table/compiler";
import {
  computeResults,
  managerPersonaText,
  rosterFocus,
  type PromptClassEvent,
  type RosterFocus,
} from "@table/schema";
import { readHarness, readRuns } from "./fs-store.js";

const WORK_EXCERPT_WINDOW = 40;

export function checkTableLoad(root: string): RosterFocus {
  const harness = readHarness(root);
  const runs = readRuns(root);
  const compiled = compileHarness(harness);
  const skill = compiled.find((f) => f.path === ".claude/skills/table-roster/SKILL.md")?.contents ?? "";
  const agents: Record<string, string> = {};
  for (const seat of harness.seats) {
    const file = compiled.find((f) => f.path === `.claude/agents/${agentFilename(seat)}`);
    if (file) agents[seat.id] = file.contents;
  }
  const workExcerpts = runs
    .filter((e): e is PromptClassEvent => e.type === "prompt_class" && e.class === "work")
    .slice(-WORK_EXCERPT_WINDOW)
    .map((e) => e.promptExcerpt)
    .filter((excerpt) => excerpt.trim().length > 0);
  return rosterFocus({
    seats: harness.seats,
    stats: computeResults(harness, runs).seats,
    compiled: { skill, agents },
    workExcerpts,
    managerBrief: harness.manager.prompt?.trim() || managerPersonaText(harness.manager),
  });
}
