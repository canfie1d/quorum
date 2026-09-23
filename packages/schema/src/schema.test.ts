import { describe, expect, it } from "vitest";
import {
  benchSeats,
  distinctManagerTitle,
  emptyHarness,
  managerBriefIsFilled,
  parseHarness,
  TABLE_SEAT_CAPACITY,
  tableSeats,
} from "./harness.js";
import { parseConsultTrailer } from "./protocol.js";
import { heuristicPromptClass, parseRunsJsonl, promptIntents } from "./runs.js";
import { computeHealth } from "./health.js";
import { computeResults, detectReminders, proofCaption, WORK_PROMPTS_TO_PROVE } from "./analytics.js";
import { estimateTokens, hireShift, rosterFocus } from "./focus.js";

describe("harness schema", () => {
  it("parses an empty harness", () => {
    const h = emptyHarness("2026-09-21T12:00:00.000Z");
    expect(h.version).toBe(1);
    expect(h.seats).toEqual([]);
    expect(parseHarness(h).manager.title).toBe("");
  });

  it("treats a written prompt as filling the manager seat", () => {
    const h = emptyHarness("2026-09-21T12:00:00.000Z");
    expect(managerBriefIsFilled(h.manager)).toBe(false);
    h.manager.prompt = "You keep scope. Craft is handed to teammates.";
    expect(managerBriefIsFilled(h.manager)).toBe(true);
  });

  it("does not treat team lead as a second manager title", () => {
    expect(distinctManagerTitle("")).toBe("");
    expect(distinctManagerTitle("Team lead")).toBe("");
    expect(distinctManagerTitle("  team lead  ")).toBe("");
    expect(distinctManagerTitle("Frontend engineer")).toBe("Frontend engineer");
    const h = emptyHarness("2026-09-21T12:00:00.000Z");
    h.manager.title = "Team lead";
    expect(managerBriefIsFilled(h.manager)).toBe(false);
  });

  it("puts overflow coworkers on the bench once the table is full", () => {
    const h = emptyHarness("2026-09-21T12:00:00.000Z");
    h.seats = Array.from({ length: TABLE_SEAT_CAPACITY + 2 }, (_, i) => ({
      id: `seat-${i}`,
      name: `Seat ${i}`,
      jobChip: "qa",
      functionChips: [],
      metadataChips: [],
      whenToConsider: "When tests change.",
      weight: "consider" as const,
      tools: [],
      promptMode: "template" as const,
    }));
    expect(tableSeats(h)).toHaveLength(TABLE_SEAT_CAPACITY);
    expect(benchSeats(h).map((s) => s.id)).toEqual([
      `seat-${TABLE_SEAT_CAPACITY}`,
      `seat-${TABLE_SEAT_CAPACITY + 1}`,
    ]);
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
  it("asks to fill the manager seat before hiring when the table is empty", () => {
    const harness = emptyHarness("2026-09-21T12:00:00.000Z");
    const report = computeHealth(harness);
    expect(report.status).toBe("draft");
    expect(report.reasons.some((r) => r.code === "no_seats")).toBe(true);
    expect(report.reasons.some((r) => r.code === "manager_thin")).toBe(true);
    expect(report.reasons.map((r) => r.detail).join(" ")).not.toMatch(/a11y/i);
  });

  it("marks seated coworkers without whenToConsider as gaps", () => {
    const harness = emptyHarness("2026-09-21T12:00:00.000Z");
    harness.manager.title = "Lead";
    harness.manager.brief.done = "Shipped and reviewed.";
    harness.manager.brief.decideVsDelegate = "I decide product; teammates do craft.";
    harness.manager.brief.conflictPolicy = "User harm wins.";
    harness.manager.brief.voice = "Direct.";
    harness.seats.push({
      id: "qa",
      name: "QA",
      jobChip: "qa",
      functionChips: ["tests"],
      metadataChips: [],
      whenToConsider: "",
      weight: "consider",
      tools: ["manual checklist"],
      promptMode: "template",
    });
    const report = computeHealth(harness, {
      protocolFiles: { claudeMd: true, agents: true, skill: true, hooks: true },
    });
    expect(report.status).toBe("gaps");
    expect(report.reasons.some((r) => r.code === "missing_when")).toBe(true);
  });

  it("stays unproven until enough work prompts even when the table is complete", () => {
    const harness = seatedHarness();
    const runs = workRuns(3, true);
    const report = computeHealth(harness, {
      runs,
      protocolFiles: { claudeMd: true, agents: true, skill: true, hooks: true },
    });
    expect(report.status).toBe("unproven");
    expect(report.workPromptCount).toBe(3);
  });

  it("becomes working once trailers show up on enough work prompts", () => {
    const harness = seatedHarness();
    const runs = workRuns(WORK_PROMPTS_TO_PROVE, true);
    const report = computeHealth(harness, {
      runs,
      protocolFiles: { claudeMd: true, agents: true, skill: true, hooks: true },
    });
    expect(report.status).toBe("working");
  });
});

function loadSeat(
  id: string,
  name: string,
  extra: Partial<{
    whenToConsider: string;
    weight: "consider" | "stronglyConsider";
    tools: string[];
    jobChip: string;
    functionChips: string[];
    promptMode: "template" | "fork";
    promptBody: string;
  }> = {},
) {
  return {
    id,
    name,
    whenToConsider: extra.whenToConsider ?? `When ${name.toLowerCase()} work lands.`,
    weight: extra.weight ?? ("consider" as const),
    tools: extra.tools ?? ["Read"],
    jobChip: extra.jobChip ?? id,
    functionChips: extra.functionChips ?? [],
    metadataChips: [] as string[],
    promptMode: extra.promptMode ?? ("template" as const),
    promptBody: extra.promptBody,
  };
}

function seatedHarness() {
  const harness = emptyHarness("2026-09-21T12:00:00.000Z");
  harness.manager.title = "Lead";
  harness.manager.prompt = "Keep scope. Hand craft to teammates.";
  harness.seats.push(loadSeat("qa", "QA"));
  return harness;
}

function workRuns(count: number, withTrailer: boolean) {
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    const hour = String(10 + i).padStart(2, "0");
    lines.push(
      `{"type":"prompt_class","ts":"2026-09-21T${hour}:00:00.000Z","runId":"r${i}","class":"work","promptExcerpt":"restyle Button.tsx"}`,
    );
    if (withTrailer) {
      lines.push(
        `{"type":"consult","ts":"2026-09-21T${hour}:00:01.000Z","runId":"r${i}","seatId":"qa","outcome":"used"}`,
      );
    }
  }
  return parseRunsJsonl(lines.join("\n"));
}

describe("roster focus", () => {
  it("lets every matching seat run instead of sharing a spawn cap", () => {
    const focus = rosterFocus({
      seats: ["a", "b", "c", "d", "e", "f"].map((id) => loadSeat(id, id.toUpperCase())),
    });
    expect(focus.worstSpawns).toBe(6);
    expect(focus.seats.every((seat) => seat.spawnP === seat.matchP)).toBe(true);
  });

  it("charges a Bash seat more to spawn than a read-only seat", () => {
    const focus = rosterFocus({
      seats: [
        loadSeat("qa", "QA", { tools: ["Read", "Grep", "Glob", "Bash"], jobChip: "qa" }),
        loadSeat("writer", "Writer", { tools: ["Read"], jobChip: "writer" }),
      ],
    });
    const qa = focus.seats.find((s) => s.seatId === "qa")!;
    const writer = focus.seats.find((s) => s.seatId === "writer")!;
    expect(qa.spawnTokens).toBeGreaterThan(writer.spawnTokens);
    expect(qa.toolCount).toBe(4);
    expect(writer.toolCount).toBe(1);
  });

  it("matches stronglyConsider seats more often than consider seats", () => {
    const focus = rosterFocus({
      seats: [
        loadSeat("a11y", "A11y", {
          weight: "stronglyConsider",
          whenToConsider: "When layout or interaction on a UI surface changes.",
          jobChip: "designer",
        }),
        loadSeat("pm", "PM", {
          weight: "consider",
          whenToConsider: "When layout or interaction on a UI surface changes.",
          jobChip: "product-manager",
        }),
      ],
    });
    expect(focus.seats[0]?.matchP).toBeGreaterThan(focus.seats[1]!.matchP);
  });

  it("lets a long forked prompt cost more than a stub", () => {
    const focus = rosterFocus({
      seats: [
        loadSeat("gold", "Gold", {
          promptMode: "fork",
          promptBody: "You are the gold-path coworker.\n".repeat(40),
        }),
        loadSeat("stub", "Stub"),
      ],
      prompts: {
        gold: "You are the gold-path coworker.\n".repeat(40),
        stub: "STUB PROMPT — replace later. You are the Stub job at this table.",
      },
    });
    expect(focus.seats[0]?.stub).toBe(false);
    expect(focus.seats[1]?.stub).toBe(true);
    expect(focus.seats[0]!.spawnTokens).toBeGreaterThan(focus.seats[1]!.spawnTokens);
  });

  it("records overlap without cutting a seat's chance to run", () => {
    const when = "When schemas, indexes, migrations, or query shapes change.";
    const focus = rosterFocus({
      seats: [
        loadSeat("dba", "DBA", { whenToConsider: when, jobChip: "dba" }),
        loadSeat("schema", "Schema", { whenToConsider: when, jobChip: "dba", functionChips: ["schema-design"] }),
        loadSeat("mig", "Migrations", { whenToConsider: when, jobChip: "dba", functionChips: ["migrations"] }),
        loadSeat("sql", "SQL", { whenToConsider: when, jobChip: "dba" }),
        loadSeat("writer", "Writer", {
          whenToConsider: "When UI copy, empty states, or button labels change.",
          jobChip: "writer",
        }),
      ],
    });
    const dba = focus.seats.find((s) => s.seatId === "dba")!;
    const writer = focus.seats.find((s) => s.seatId === "writer")!;
    expect(dba.crowd).toBeGreaterThan(writer.crowd);
    expect(dba.spawnP).toBeCloseTo(dba.matchP);
    expect(writer.spawnP).toBeCloseTo(writer.matchP);
    expect(dba.overlapNames.length).toBeGreaterThan(0);
  });

  it("keeps expected tokens as roster tax plus spawn-weighted agent turns", () => {
    const focus = rosterFocus({
      seats: [loadSeat("qa", "QA", { tools: ["Read", "Bash"], jobChip: "qa" })],
    });
    const qa = focus.seats[0]!;
    expect(qa.expectedTokens).toBeCloseTo(qa.alwaysTokens + qa.spawnP * qa.spawnTokens);
    expect(qa.spawnTokens).toBeCloseTo(qa.fileTokens + qa.findingsTokens + qa.toolTokens);
    expect(focus.alwaysTokens).toBeGreaterThan(qa.alwaysTokens);
    expect(focus.alwaysBreakdown.cards).toBe(qa.alwaysTokens);
    expect(focus.alwaysBreakdown.protocol).toBeGreaterThan(100);
    expect(focus.expectedTokens).toBeCloseTo(focus.alwaysTokens + focus.expectedSpawnTokens);
    expect(focus.worstSpawns).toBe(1);
    expect(focus.worstTokens).toBeGreaterThan(focus.expectedTokens);
  });

  it("charges the locked protocol even with an empty table", () => {
    const focus = rosterFocus({ seats: [] });
    expect(focus.alwaysBreakdown.protocol).toBeGreaterThan(400);
    expect(focus.alwaysTokens).toBe(focus.alwaysBreakdown.protocol + focus.alwaysBreakdown.skillChrome);
    expect(focus.expectedTokens).toBe(focus.alwaysTokens);
    expect(focus.measured).toBe(false);
  });

  it("uses compiled files as the always-on skill and agent-file sizes", () => {
    const skill = "SKILL".repeat(200);
    const agent = "AGENT FILE".repeat(80);
    const focus = rosterFocus({
      seats: [loadSeat("qa", "QA", { tools: ["Read"] })],
      compiled: { skill, agents: { qa: agent } },
    });
    expect(focus.measured).toBe(true);
    expect(focus.alwaysTokens).toBe(estimateTokens(skill));
    expect(focus.seats[0]?.fileTokens).toBe(estimateTokens(agent));
  });

  it("matches work excerpts instead of the job-weight prior", () => {
    const focus = rosterFocus({
      seats: [
        loadSeat("qa", "QA", {
          whenToConsider: "When tests, coverage, or failing specs change.",
          jobChip: "qa",
        }),
        loadSeat("writer", "Writer", {
          whenToConsider: "When UI copy, empty states, or button labels change.",
          jobChip: "writer",
        }),
      ],
      workExcerpts: [
        "add a failing spec for checkout",
        "tests are red after the coverage change",
        "fix the failing spec in checkout",
      ],
    });
    const qa = focus.seats.find((s) => s.seatId === "qa")!;
    const writer = focus.seats.find((s) => s.seatId === "writer")!;
    expect(qa.matchSource).toBe("work");
    expect(qa.matchP).toBeGreaterThan(writer.matchP);
    expect(focus.workSampleCount).toBe(3);
    expect(focus.mixSource).toBe("work");
  });

  it("groups overlapping specialties into a cluster", () => {
    const when = "When schemas, indexes, migrations, or query shapes change.";
    const focus = rosterFocus({
      seats: [
        loadSeat("dba", "DBA", { whenToConsider: when, jobChip: "dba" }),
        loadSeat("schema", "Schema", { whenToConsider: when, jobChip: "dba", functionChips: ["schema-design"] }),
        loadSeat("writer", "Writer", {
          whenToConsider: "When UI copy, empty states, or button labels change.",
          jobChip: "writer",
        }),
      ],
    });
    expect(focus.clusters.length).toBeGreaterThan(0);
    expect(focus.clusters[0]?.names).toEqual(expect.arrayContaining(["DBA", "Schema"]));
    expect(focus.clusters[0]?.names).not.toContain("Writer");
  });

  it("shows how a hire adds roster tax and can raise the worst-case run", () => {
    const current = [
      loadSeat("a", "Architect", { whenToConsider: "When modules or API shapes change.", jobChip: "architect" }),
      loadSeat("b", "Security", { whenToConsider: "When auth or secrets change.", jobChip: "security" }),
      loadSeat("c", "QA", { whenToConsider: "When behavior could break.", jobChip: "qa" }),
    ];
    const incoming = [
      loadSeat("d", "DBA", { whenToConsider: "When schemas change.", jobChip: "dba" }),
      loadSeat("e", "SRE", { whenToConsider: "When production risk changes.", jobChip: "sre" }),
    ];
    const shift = hireShift({ current, incoming });
    expect(shift.hireCount).toBe(2);
    expect(shift.addedAlwaysTokens).toBeGreaterThan(0);
    expect(shift.toExpectedTokens).toBeGreaterThan(shift.fromExpectedTokens);
    expect(shift.fromWorstSpawns).toBe(3);
    expect(shift.toWorstSpawns).toBe(5);
  });

  it("attaches observed consider rates when a seat has consults", () => {
    const focus = rosterFocus({
      seats: [loadSeat("a11y-1", "A11y")],
      stats: [{ seatId: "a11y-1", name: "A11y", considered: 1, skipped: 1, skipMarkedWrong: 0 }],
    });
    expect(focus.seats[0]?.observed).toBe(0.5);
    expect(focus.seats[0]?.matchP).toBe(0.5);
  });
});

describe("analytics", () => {
  it("counts coverage and reminders", () => {
    const harness = emptyHarness("2026-09-21T12:00:00.000Z");
    harness.seatsActivatedAt = "2026-09-21T13:00:00.000Z";
    harness.seats.push({
      id: "a11y-1",
      name: "A11y",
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
    expect(results.proof.workPrompts).toBe(2);
    expect(results.proof.needed).toBe(WORK_PROMPTS_TO_PROVE);
    expect(results.proof.enough).toBe(false);
    expect(results.proof.trailers).toBe(2);
    expect(proofCaption("unproven", results.proof)).toMatch(/2 of 10 work prompts/);
    const reminders = detectReminders({
      harness,
      previousRuns: runs,
      currentPrompt: "wait, did a11y get a look?",
      runId: "r3",
      ts: "2026-09-21T16:00:00.000Z",
    });
    expect(reminders[0]?.seatId).toBe("a11y-1");
  });

  it("marks coverage unproven until the work-prompt bar is met", () => {
    const harness = seatedHarness();
    const early = computeResults(harness, workRuns(3, true));
    expect(early.proof.enough).toBe(false);
    expect(early.proof.remaining).toBe(WORK_PROMPTS_TO_PROVE - 3);
    expect(proofCaption("unproven", early.proof)).toMatch(/stay unproven/);

    const proven = computeResults(harness, workRuns(WORK_PROMPTS_TO_PROVE, true));
    expect(proven.proof.enough).toBe(true);
    expect(proven.proof.protocolOk).toBe(true);
    expect(proven.proof.remaining).toBe(0);

    const silent = computeResults(harness, workRuns(WORK_PROMPTS_TO_PROVE, false));
    expect(silent.proof.enough).toBe(true);
    expect(silent.proof.protocolOk).toBe(false);
    expect(proofCaption("unproven", silent.proof)).toMatch(/consult trailers/);
  });
});
