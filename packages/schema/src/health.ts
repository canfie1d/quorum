import {
  harnessHasChip,
  harnessLooksFrontend,
  managerBriefIsFilled,
  seatedSeats,
  type Harness,
  type HealthStatus,
  type Seat,
} from "./harness.js";
import { promptIntents, type RunEvent } from "./runs.js";

export type ProtocolFiles = {
  claudeMd: boolean;
  agents: boolean;
  skill: boolean;
  hooks: boolean;
};

export type HealthReason = {
  code: string;
  detail: string;
};

export type HealthReport = {
  status: HealthStatus;
  reasons: HealthReason[];
  static: HealthReason[];
  runtime: HealthReason[];
  workPromptCount: number;
};

const WORK_PROMPTS_FOR_RUNTIME = 10;

export function toolRequiredMissing(
  seat: Seat,
  toolRequiredChipIds: Set<string>,
): string[] {
  const needed = [seat.jobChip, ...seat.functionChips].filter((id) =>
    toolRequiredChipIds.has(id),
  );
  if (needed.length === 0) return [];
  if (seat.tools.length > 0) return [];
  return needed;
}

export function computeHealth(
  harness: Harness,
  ctx: {
    protocolFiles?: ProtocolFiles;
    runs?: RunEvent[];
    toolRequiredChipIds?: string[];
  } = {},
): HealthReport {
  const staticReasons: HealthReason[] = [];
  const runtimeReasons: HealthReason[] = [];
  const seated = seatedSeats(harness);
  const runs = ctx.runs ?? [];
  const toolRequired = new Set(ctx.toolRequiredChipIds ?? ["a11y"]);

  if (!managerBriefIsFilled(harness.manager)) {
    staticReasons.push({
      code: "manager_thin",
      detail: "12 has a title-only or empty brief. Fill done / decide / voice so the harness is a manager, not a label.",
    });
  }

  if (seated.length === 0 && harness.seats.length === 0) {
    staticReasons.push({
      code: "no_seats",
      detail: "No coworkers hired. Sit someone — a11y is the gold path for frontend.",
    });
  }

  for (const seat of seated) {
    if (!seat.whenToConsider.trim()) {
      staticReasons.push({
        code: "missing_when",
        detail: `${seat.name} is seated without whenToConsider.`,
      });
    }
    const missingTools = toolRequiredMissing(seat, toolRequired);
    if (missingTools.length > 0) {
      staticReasons.push({
        code: "missing_tools",
        detail: `${seat.name} has tool-required chips (${missingTools.join(", ")}) but no tools.`,
      });
    }
  }

  if (harnessLooksFrontend(harness) && !harnessHasChip(harness, "a11y")) {
    staticReasons.push({
      code: "frontend_without_a11y",
      detail: "Frontend project without an a11y chip. That's a gap, not a style choice.",
    });
  }

  const files = ctx.protocolFiles;
  if (files) {
    if (!files.claudeMd) {
      staticReasons.push({ code: "missing_claude_md", detail: "CLAUDE.md Table block not compiled." });
    }
    if (!files.skill) {
      staticReasons.push({ code: "missing_skill", detail: "table-roster Skill not compiled." });
    }
    if (!files.hooks) {
      staticReasons.push({ code: "missing_hooks", detail: "UserPromptSubmit / Stop hooks not compiled." });
    }
    if (harness.seats.length > 0 && !files.agents) {
      staticReasons.push({ code: "missing_agents", detail: "Seated/bench agent files not compiled." });
    }
  }

  const workClasses = runs.filter((e) => e.type === "prompt_class" && e.class === "work");
  const workPromptCount = workClasses.length;
  const consults = runs.filter((e) => e.type === "consult");
  const misses = runs.filter((e) => e.type === "protocol_miss");
  const skipWrong = runs.filter((e) => e.type === "skip_feedback" && e.markedWrong);
  const smalltalk = runs.filter((e) => e.type === "prompt_class" && e.class === "smalltalk");
  const smalltalkRunIds = new Set(smalltalk.map((e) => e.runId));

  if (workPromptCount >= WORK_PROMPTS_FOR_RUNTIME) {
    for (const seat of seated) {
      const considered = consults.some((c) => c.seatId === seat.id && c.outcome === "used");
      if (!considered) {
        runtimeReasons.push({
          code: "dead_seat",
          detail: `${seat.name} has never been considered — decorative chair.`,
        });
      }
    }

    for (const seat of seated) {
      const firesOnSmalltalk = consults.some(
        (c) => c.seatId === seat.id && c.outcome === "used" && smalltalkRunIds.has(c.runId),
      );
      if (firesOnSmalltalk) {
        runtimeReasons.push({
          code: "hyperactive",
          detail: `${seat.name} fired on smalltalk. That's a gap in matching.`,
        });
      }
    }

    if (skipWrong.length >= 2) {
      runtimeReasons.push({
        code: "skip_wrong",
        detail: `Skip marked wrong ${skipWrong.length} times. 12 is dropping concerns.`,
      });
    }

    const workRunIds = new Set(workClasses.map((e) => e.runId));
    const workWithTrailer = new Set(
      consults.filter((c) => workRunIds.has(c.runId)).map((c) => c.runId),
    );
    const missRate = workPromptCount === 0 ? 1 : misses.filter((m) => workRunIds.has(m.runId)).length / workPromptCount;
    if (workWithTrailer.size > workPromptCount * 0.6 && missRate < 0.3) {
      runtimeReasons.push({
        code: "protocol_present",
        detail: "Consult trailers are showing up on work prompts.",
      });
    }
  }

  const reasons = [...staticReasons, ...runtimeReasons.filter((r) => r.code !== "protocol_present")];
  const status = pickStatus({
    harness,
    staticReasons,
    runtimeReasons,
    workPromptCount,
    seatedCount: seated.length,
  });

  return { status, reasons, static: staticReasons, runtime: runtimeReasons, workPromptCount };
}

function pickStatus(args: {
  harness: Harness;
  staticReasons: HealthReason[];
  runtimeReasons: HealthReason[];
  workPromptCount: number;
  seatedCount: number;
}): HealthStatus {
  const { harness, staticReasons, runtimeReasons, workPromptCount, seatedCount } = args;
  const blockingStatic = staticReasons.filter((r) => r.code !== "no_seats");
  const dead = runtimeReasons.filter((r) => r.code === "dead_seat");
  const gapsRuntime = runtimeReasons.filter((r) =>
    r.code === "hyperactive" || r.code === "skip_wrong",
  );
  const frontendGap = staticReasons.some((r) => r.code === "frontend_without_a11y");

  if (!managerBriefIsFilled(harness.manager) && seatedCount === 0) return "draft";
  if (harness.seats.length === 0) return "draft";
  if (frontendGap || blockingStatic.some((r) => r.code === "missing_when" || r.code === "missing_tools" || r.code.startsWith("missing_"))) {
    return "gaps";
  }
  if (gapsRuntime.length > 0) return "gaps";
  if (workPromptCount >= WORK_PROMPTS_FOR_RUNTIME && seatedCount > 0 && dead.length === seatedCount) {
    return "decorative";
  }
  if (workPromptCount >= WORK_PROMPTS_FOR_RUNTIME && dead.length > 0 && dead.length < seatedCount) {
    return "decorative";
  }
  if (workPromptCount < WORK_PROMPTS_FOR_RUNTIME) return "unproven";
  const protocolOk = runtimeReasons.some((r) => r.code === "protocol_present");
  if (protocolOk && dead.length === 0) return "working";
  if (dead.length > 0) return "decorative";
  return "unproven";
}

export function coverageForChip(args: {
  chipId: string;
  runs: RunEvent[];
  afterIso?: string;
}): { applicable: number; considered: number } {
  const { chipId, runs, afterIso } = args;
  const classEvents = runs.filter((e) => {
    if (e.type !== "prompt_class") return false;
    if (e.class !== "work") return false;
    if (afterIso && e.ts < afterIso) return false;
    return promptIntents(e.promptExcerpt).includes(chipId);
  });
  let considered = 0;
  for (const ev of classEvents) {
    const hit = runs.some(
      (r) =>
        r.type === "consult" &&
        r.runId === ev.runId &&
        r.seatId === chipId &&
        r.outcome === "used",
    );
    // seatId may not equal chipId — caller should pass seat ids too.
    if (hit) considered += 1;
  }
  return { applicable: classEvents.length, considered };
}
