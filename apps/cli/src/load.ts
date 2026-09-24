import { agentFilename, compileHarness } from "@quorum/compiler";
import {
  computeResults,
  rosterFocus,
  type PromptClassEvent,
  type RosterFocus,
} from "@quorum/schema";
import { readHarness, readInstructions, readRuns } from "./fs-store.js";

const WORK_EXCERPT_WINDOW = 40;

export function checkTableLoad(root: string): RosterFocus {
  const harness = readHarness(root);
  const runs = readRuns(root);
  const compiled = compileHarness(harness);
  const agents: Record<string, string> = {};
  for (const seat of harness.seats) {
    const file = compiled.find(
      (f) => f.path === `.claude/agents/${agentFilename(seat)}`,
    );
    if (file) agents[seat.id] = file.contents;
  }
  const workExcerpts = runs
    .filter(
      (e): e is PromptClassEvent =>
        e.type === "prompt_class" && e.class === "work",
    )
    .slice(-WORK_EXCERPT_WINDOW)
    .map((e) => e.promptExcerpt)
    .filter((excerpt) => excerpt.trim().length > 0);
  return rosterFocus({
    seats: harness.seats,
    stats: computeResults(harness, runs).seats,
    compiled: { agents },
    workExcerpts,
    managerBrief: readInstructions(root),
  });
}
