import type { Harness, HealthStatus, Seat } from "./harness.js";
import { seatChipIds } from "./harness.js";
import {
  promptIntents,
  type ConsultEvent,
  type PromptClassEvent,
  type RunEvent,
  type SkipFeedbackEvent,
} from "./runs.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Health stays unproven until this many work prompts have been classified. */
export const WORK_PROMPTS_TO_PROVE = 10;

export type SeatStats = {
  seatId: string;
  name: string;
  considered: number;
  skipped: number;
  skipMarkedWrong: number;
};

export type CoverageSlice = {
  chipId: string;
  label: string;
  applicable: number;
  considered: number;
};

export type ResultsProof = {
  workPrompts: number;
  needed: number;
  remaining: number;
  enough: boolean;
  trailers: number;
  trailerRate: number;
  misses: number;
  missRate: number;
  protocolOk: boolean;
};

export type ResultsReport = {
  windowDays: number;
  workPrompts: number;
  protocolMisses: number;
  reminderRate: { reminders: number; opportunities: number };
  coverage: CoverageSlice[];
  baselineCoverage: CoverageSlice[];
  afterCoverage: CoverageSlice[];
  seats: SeatStats[];
  proof: ResultsProof;
  pendingSkipFeedback: Array<{
    runId: string;
    seatId: string;
    reason?: string;
    ts: string;
  }>;
};

export function computeRunProof(runs: RunEvent[]): ResultsProof {
  const work = runs.filter((e): e is PromptClassEvent => e.type === "prompt_class" && e.class === "work");
  const workPromptCount = work.length;
  const workRunIds = new Set(work.map((e) => e.runId));
  const consults = runs.filter((e): e is ConsultEvent => e.type === "consult");
  const trailers = new Set(
    consults.filter((c) => workRunIds.has(c.runId)).map((c) => c.runId),
  ).size;
  const misses = runs.filter((e) => e.type === "protocol_miss" && workRunIds.has(e.runId)).length;
  const missRate = workPromptCount === 0 ? 1 : misses / workPromptCount;
  const trailerRate = workPromptCount === 0 ? 0 : trailers / workPromptCount;
  return {
    workPrompts: workPromptCount,
    needed: WORK_PROMPTS_TO_PROVE,
    remaining: Math.max(0, WORK_PROMPTS_TO_PROVE - workPromptCount),
    enough: workPromptCount >= WORK_PROMPTS_TO_PROVE,
    trailers,
    trailerRate,
    misses,
    missRate,
    protocolOk: trailers > workPromptCount * 0.6 && missRate < 0.3,
  };
}

export function proofCaption(status: HealthStatus, proof: ResultsProof): string {
  switch (status) {
    case "draft":
      return "Hire coworkers, then use the table. Work prompts after that prove whether the protocol fires.";
    case "unproven":
      if (!proof.enough) {
        if (proof.workPrompts === 0) {
          return `No work prompts yet. ${proof.needed} are needed before coverage and reminder rate count as results.`;
        }
        return `${proof.workPrompts} of ${proof.needed} work prompts. Coverage and reminder rate stay unproven until then.`;
      }
      return "Enough work prompts, but consult trailers are not showing up enough to call this working.";
    case "working":
      return "The protocol is firing on work. Coverage is when a hired concern was considered on the prompts it should.";
    case "decorative":
      return "Work is happening, and some chairs never get a look.";
    case "gaps":
      return "Something in the setup or matching still needs a fix.";
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function inLastDays(ts: string, days: number, now: Date): boolean {
  return now.getTime() - new Date(ts).getTime() <= days * DAY_MS;
}

function workEvents(runs: RunEvent[], now: Date, days: number): PromptClassEvent[] {
  return runs.filter((e): e is PromptClassEvent => {
    if (e.type !== "prompt_class" || e.class !== "work") return false;
    return inLastDays(e.ts, days, now);
  });
}

function seatsForChip(harness: Harness, chipId: string): Seat[] {
  return harness.seats.filter((s) => seatChipIds(s).includes(chipId));
}

function consultUsedForChip(
  runs: RunEvent[],
  runId: string,
  harness: Harness,
  chipId: string,
): boolean {
  const seatIds = new Set(seatsForChip(harness, chipId).map((s) => s.id));
  seatIds.add(chipId);
  return runs.some(
    (r) =>
      r.type === "consult" &&
      r.runId === runId &&
      r.outcome === "used" &&
      seatIds.has(r.seatId),
  );
}

function coverageSlice(
  harness: Harness,
  runs: RunEvent[],
  chipId: string,
  label: string,
  predicate: (ev: PromptClassEvent) => boolean,
): CoverageSlice {
  const applicableEvents = runs.filter((e): e is PromptClassEvent => {
    if (e.type !== "prompt_class" || e.class !== "work") return false;
    if (!predicate(e)) return false;
    return promptIntents(e.promptExcerpt).includes(chipId);
  });
  const considered = applicableEvents.filter((ev) =>
    consultUsedForChip(runs, ev.runId, harness, chipId),
  ).length;
  return { chipId, label, applicable: applicableEvents.length, considered };
}

export function computeResults(
  harness: Harness,
  runs: RunEvent[],
  now = new Date(),
  windowDays = 7,
): ResultsReport {
  const recentWork = workEvents(runs, now, windowDays);
  const recentRunIds = new Set(recentWork.map((e) => e.runId));
  const protocolMisses = runs.filter(
    (e) => e.type === "protocol_miss" && inLastDays(e.ts, windowDays, now),
  ).length;

  const hiredConcerns = new Set<string>();
  for (const seat of harness.seats) {
    for (const id of seatChipIds(seat)) hiredConcerns.add(id);
  }

  const coverageChips: Array<{ id: string; label: string }> = [];
  if (hiredConcerns.has("a11y")) coverageChips.push({ id: "a11y", label: "a11y on UI-ish prompts" });
  if (hiredConcerns.has("i18n")) coverageChips.push({ id: "i18n", label: "i18n on copy/locale prompts" });

  const afterIso = harness.seatsActivatedAt;
  const baselineAt = harness.baselineAt;

  const coverage = coverageChips.map((c) =>
    coverageSlice(harness, runs, c.id, c.label, (ev) => inLastDays(ev.ts, windowDays, now)),
  );
  const baselineCoverage = coverageChips.map((c) =>
    coverageSlice(harness, runs, c.id, c.label, (ev) => {
      if (!baselineAt) return false;
      if (afterIso) return ev.ts >= baselineAt && ev.ts < afterIso;
      return ev.ts >= baselineAt && !harness.seatsActivatedAt;
    }),
  );
  const afterCoverage = coverageChips.map((c) =>
    coverageSlice(harness, runs, c.id, c.label, (ev) => {
      if (!afterIso) return false;
      return ev.ts >= afterIso;
    }),
  );

  const skipEvents = runs.filter((e): e is ConsultEvent => {
    return e.type === "consult" && e.outcome === "skipped" && recentRunIds.has(e.runId);
  });

  let reminders = 0;
  const skipOpportunities = skipEvents.length;
  const reminderEvents = runs.filter((e) => e.type === "reminder" && inLastDays(e.ts, windowDays, now));
  reminders = reminderEvents.length;

  const skipFeedback = runs.filter((e): e is SkipFeedbackEvent => e.type === "skip_feedback");
  const seats: SeatStats[] = harness.seats.map((seat) => {
    const considered = runs.filter(
      (e) =>
        e.type === "consult" &&
        e.seatId === seat.id &&
        e.outcome === "used" &&
        inLastDays(e.ts, windowDays, now),
    ).length;
    const skipped = runs.filter(
      (e) =>
        e.type === "consult" &&
        e.seatId === seat.id &&
        e.outcome === "skipped" &&
        inLastDays(e.ts, windowDays, now),
    ).length;
    const skipMarkedWrong = skipFeedback.filter(
      (e) => e.seatId === seat.id && e.markedWrong && inLastDays(e.ts, windowDays, now),
    ).length;
    return { seatId: seat.id, name: seat.name, considered, skipped, skipMarkedWrong };
  });

  const feedbackKeys = new Set(skipFeedback.map((e) => `${e.runId}:${e.seatId}`));
  const latestWork = [...recentWork].sort((a, b) => (a.ts < b.ts ? 1 : -1))[0];
  const pendingSkipFeedback: ResultsReport["pendingSkipFeedback"] = [];
  if (latestWork) {
    const skips = runs.filter(
      (e): e is ConsultEvent =>
        e.type === "consult" && e.runId === latestWork.runId && e.outcome === "skipped",
    );
    for (const skip of skips) {
      if (feedbackKeys.has(`${skip.runId}:${skip.seatId}`)) continue;
      pendingSkipFeedback.push({
        runId: skip.runId,
        seatId: skip.seatId,
        reason: skip.reason,
        ts: skip.ts,
      });
    }
  }

  return {
    windowDays,
    workPrompts: recentWork.length,
    protocolMisses,
    reminderRate: { reminders, opportunities: skipOpportunities },
    coverage,
    baselineCoverage,
    afterCoverage,
    seats,
    proof: computeRunProof(runs),
    pendingSkipFeedback,
  };
}

export type SeatJevMeta = {
  p?: number;
  overridden?: boolean;
};

export type SessionLighting = {
  sessionId?: string;
  litSeatIds: string[];
  skippedSeatIds: string[];
  ghosts: Array<{ name: string }>;
  seatJevMeta: Record<string, SeatJevMeta>;
};

export function computeSessionLighting(runs: RunEvent[]): SessionLighting {
  const withSession = runs.filter((e) => "sessionId" in e && e.sessionId);
  const last = withSession.at(-1);
  const sessionId = last && "sessionId" in last ? last.sessionId : undefined;
  const scoped = sessionId
    ? runs.filter((e) => "sessionId" in e && e.sessionId === sessionId)
    : runs.slice(-40);

  const lit = new Set<string>();
  const skipped = new Set<string>();
  const ghosts: Array<{ name: string }> = [];
  const ghostNames = new Set<string>();
  const seatJevMeta: Record<string, SeatJevMeta> = {};

  for (const event of scoped) {
    if (event.type === "jev_decision") {
      for (const seat of event.seats) {
        seatJevMeta[seat.seatId] = { ...seatJevMeta[seat.seatId], p: seat.p };
      }
    }
    if (event.type === "consult_override") {
      seatJevMeta[event.seatId] = { ...seatJevMeta[event.seatId], overridden: true };
    }
    if (event.type === "consult") {
      if (event.outcome === "used") {
        lit.add(event.seatId);
        skipped.delete(event.seatId);
      } else if (!lit.has(event.seatId)) {
        skipped.add(event.seatId);
      }
    }
    if (event.type === "spawn" && event.kind === "ghost" && !ghostNames.has(event.name)) {
      ghostNames.add(event.name);
      ghosts.push({ name: event.name });
    }
  }

  return {
    sessionId,
    litSeatIds: [...lit],
    skippedSeatIds: [...skipped],
    ghosts,
    seatJevMeta,
  };
}

export function detectReminders(args: {
  harness: Harness;
  previousRuns: RunEvent[];
  currentPrompt: string;
  runId: string;
  ts: string;
  sessionId?: string;
}): Array<Extract<RunEvent, { type: "reminder" }>> {
  const { harness, previousRuns, currentPrompt, runId, ts, sessionId } = args;
  const lower = currentPrompt.toLowerCase();
  const reminders: Array<Extract<RunEvent, { type: "reminder" }>> = [];
  const previousSkips = previousRuns.filter(
    (e): e is ConsultEvent => e.type === "consult" && e.outcome === "skipped",
  );
  const seen = new Set<string>();
  for (const skip of previousSkips) {
    if (seen.has(skip.seatId)) continue;
    const seat = harness.seats.find((s) => s.id === skip.seatId);
    if (!seat) continue;
    const needles = [seat.name, ...seatChipIds(seat)].map((s) => s.toLowerCase());
    if (needles.some((n) => n.length > 1 && lower.includes(n))) {
      seen.add(skip.seatId);
      reminders.push({
        type: "reminder",
        ts,
        runId,
        sessionId,
        seatId: skip.seatId,
        concern: seat.name,
      });
    }
  }
  return reminders;
}
