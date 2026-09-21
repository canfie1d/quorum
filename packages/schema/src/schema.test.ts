import { describe, expect, it } from "vitest";
import { emptyHarness, parseHarness } from "./harness.js";
import { parseConsultTrailer } from "./protocol.js";
import { heuristicPromptClass, parseRunsJsonl, promptIntents } from "./runs.js";
import { computeHealth } from "./health.js";
import { computeResults, detectReminders } from "./analytics.js";

describe("harness schema", () => {
  it("parses an empty harness", () => {
    const h = emptyHarness("2026-09-21T12:00:00.000Z");
    expect(h.version).toBe(1);
    expect(h.seats).toEqual([]);
    expect(parseHarness(h).manager.title).toBe("");
  });
});

describe("trailer parser", () => {
  it("parses used/skipped/ghost lines", () => {
    const text = `Here is the change.
<!--table:consult
class:work
a11y:skipped:no UI
qa:used
ghost:Perf:used
-->`;
    const parsed = parseConsultTrailer(text);
    expect(parsed?.class).toBe("work");
    expect(parsed?.lines).toEqual([
      { kind: "class", value: "work" },
      { kind: "seat", seatId: "a11y", outcome: "skipped", reason: "no UI" },
      { kind: "seat", seatId: "qa", outcome: "used" },
      { kind: "ghost", name: "Perf", outcome: "used" },
    ]);
  });
});

describe("prompt heuristics", () => {
  it("classifies smalltalk vs work and UI intent", () => {
    expect(heuristicPromptClass("hi")).toBe("smalltalk");
    expect(heuristicPromptClass("Move the submit button on the checkout page")).toBe("work");
    expect(promptIntents("update Button.tsx styles")).toContain("a11y");
    expect(promptIntents("add French copy for the header")).toContain("i18n");
  });
});

describe("health", () => {
  it("marks frontend without a11y as gaps", () => {
    const harness = emptyHarness("2026-09-21T12:00:00.000Z");
    harness.manager.title = "Lead";
    harness.manager.brief.done = "Shipped and accessible.";
    harness.manager.brief.decideVsDelegate = "I decide product; teammates do craft.";
    harness.manager.brief.conflictPolicy = "User harm wins.";
    harness.manager.brief.voice = "Direct.";
    harness.project.occupation = "frontend";
    harness.seats.push({
      id: "qa",
      name: "QA",
      placement: "seated",
      jobChip: "qa",
      functionChips: ["tests"],
      metadataChips: [],
      whenToConsider: "When behavior changes.",
      weight: "consider",
      tools: ["manual checklist"],
      promptMode: "template",
    });
    const report = computeHealth(harness, { protocolFiles: { claudeMd: true, agents: true, skill: true, hooks: true } });
    expect(report.status).toBe("gaps");
    expect(report.reasons.some((r) => r.code === "frontend_without_a11y")).toBe(true);
  });
});

describe("analytics", () => {
  it("counts coverage and reminders", () => {
    const harness = emptyHarness("2026-09-21T12:00:00.000Z");
    harness.seatsActivatedAt = "2026-09-21T13:00:00.000Z";
    harness.seats.push({
      id: "a11y-1",
      name: "A11y",
      placement: "seated",
      jobChip: "designer",
      functionChips: ["a11y"],
      metadataChips: [],
      whenToConsider: "UI changes",
      weight: "stronglyConsider",
      tools: ["axe"],
      promptMode: "template",
    });
    const runs = parseRunsJsonl(`
{"type":"prompt_class","ts":"2026-09-21T14:00:00.000Z","runId":"r1","class":"work","promptExcerpt":"restyle Button.tsx"}
{"type":"consult","ts":"2026-09-21T14:00:01.000Z","runId":"r1","seatId":"a11y-1","outcome":"used"}
{"type":"prompt_class","ts":"2026-09-21T15:00:00.000Z","runId":"r2","class":"work","promptExcerpt":"fix the layout"}
{"type":"consult","ts":"2026-09-21T15:00:01.000Z","runId":"r2","seatId":"a11y-1","outcome":"skipped","reason":"no UI"}
`);
    const results = computeResults(harness, runs, new Date("2026-09-21T16:00:00.000Z"));
    expect(results.coverage[0]?.applicable).toBe(2);
    expect(results.coverage[0]?.considered).toBe(1);
    const reminders = detectReminders({
      harness,
      previousRuns: runs,
      currentPrompt: "wait, did a11y get a look?",
      runId: "r3",
      ts: "2026-09-21T16:00:00.000Z",
    });
    expect(reminders[0]?.seatId).toBe("a11y-1");
  });
});
