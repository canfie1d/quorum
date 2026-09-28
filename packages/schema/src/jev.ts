import type { PromptClass, Seat } from "./harness.js";
import type { ConsultLine } from "./protocol.js";
import type {
  ConsultOutcome,
  JevSeatDecision,
  JevSeatOutcome,
} from "./runs.js";

/** Quorum's roster decider policy. Pure functions — no network, mirrored as plain JS in the compiled hooks. */

/** A matching seat spawns when Jev's "should this coworker be included" probability is at least this. */
export const JEV_WORTH_FLOOR = 0.5;
export const DEFAULT_CONSIDER_FLOOR = 0.55;
export const DEFAULT_STRONGLY_CONSIDER_FLOOR = 0.35;

export type JevFloors = {
  considerFloor: number;
  stronglyConsiderFloor: number;
};

export type JevDecision = {
  class?: PromptClass;
  classConfidence?: number;
  seats: JevSeatDecision[];
  model?: string;
  latencyMs?: number;
  fallback: boolean;
};

export function floorForSeat(seat: Seat, floors: JevFloors): number {
  return seat.weight === "stronglyConsider" ?
      floors.stronglyConsiderFloor
    : floors.considerFloor;
}

/**
 * Decide each seated coworker. There is no numeric spawn cap.
 *
 * Seats below their match floor skip with "below match threshold". Seats above
 * the floor spawn only when Jev says the coworker should be included: the risk
 * of poor work if they sit out is worth the token cost (`worth` ≥ `JEV_WORTH_FLOOR`).
 * A missing worth answer does not invent a cap — the seat spawns. Every seated coworker gets a line.
 */
export function rankSeats(
  seats: Seat[],
  probabilities: Record<string, number>,
  floors: JevFloors,
  worth: Record<string, number> = {},
): JevSeatDecision[] {
  return seats.map((seat) => {
    const p = probabilities[seat.id] ?? 0;
    if (p < floorForSeat(seat, floors)) {
      return {
        seatId: seat.id,
        p,
        outcome: "skip" as const,
        reason: "below match threshold",
      };
    }
    const worthP = worth[seat.id];
    if (worthP != null && worthP < JEV_WORTH_FLOOR) {
      return {
        seatId: seat.id,
        p,
        outcome: "skip" as const,
        reason: "not worth the tokens",
      };
    }
    return { seatId: seat.id, p, outcome: "spawn" as const };
  });
}

export function jevOutcomeToConsult(outcome: JevSeatOutcome): ConsultOutcome {
  return outcome === "spawn" ? "used" : "skipped";
}

export type EffectiveConsult = {
  seatId: string;
  outcome: ConsultOutcome;
  reason?: string;
  source: "jev" | "trailer";
};

export type ConsultOverride = {
  seatId: string;
  from: ConsultOutcome;
  to: ConsultOutcome;
};

export type MergedConsult = {
  effective: EffectiveConsult[];
  overrides: ConsultOverride[];
};

/**
 * Merge Jev's decision (if any) with the trailer the team lead wrote.
 *
 * - A trailer line that disagrees with Jev's call is an override: the trailer wins
 *   as the effective outcome, and the disagreement is reported separately.
 * - A trailer line that agrees just confirms Jev's call.
 * - A Jev-decided seat with no trailer line at all: Jev stands as the effective outcome.
 * - A trailer line for a seat Jev never decided (Jev disabled, or seat added after Jev ran)
 *   passes through untouched — this reproduces the pre-Jev, trailer-only behavior.
 */
export function mergeDecisionWithTrailer(
  decision: JevDecision | null | undefined,
  trailerLines: ConsultLine[],
): MergedConsult {
  const trailerBySeat = new Map<
    string,
    { outcome: ConsultOutcome; reason?: string }
  >();
  for (const line of trailerLines) {
    if (line.kind === "seat")
      trailerBySeat.set(line.seatId, {
        outcome: line.outcome,
        reason: line.reason,
      });
  }

  const effective: EffectiveConsult[] = [];
  const overrides: ConsultOverride[] = [];
  const seen = new Set<string>();

  for (const seat of decision?.seats ?? []) {
    seen.add(seat.seatId);
    const jevOutcome = jevOutcomeToConsult(seat.outcome);
    const trailer = trailerBySeat.get(seat.seatId);
    if (trailer && trailer.outcome !== jevOutcome) {
      overrides.push({
        seatId: seat.seatId,
        from: jevOutcome,
        to: trailer.outcome,
      });
      effective.push({
        seatId: seat.seatId,
        outcome: trailer.outcome,
        reason: trailer.reason,
        source: "trailer",
      });
    } else if (trailer) {
      effective.push({
        seatId: seat.seatId,
        outcome: trailer.outcome,
        reason: trailer.reason ?? seat.reason,
        source: "trailer",
      });
    } else {
      effective.push({
        seatId: seat.seatId,
        outcome: jevOutcome,
        reason: seat.reason,
        source: "jev",
      });
    }
  }

  for (const [seatId, trailer] of trailerBySeat) {
    if (seen.has(seatId)) continue;
    effective.push({
      seatId,
      outcome: trailer.outcome,
      reason: trailer.reason,
      source: "trailer",
    });
  }

  return { effective, overrides };
}

/**
 * A protocol miss is the team lead skipping the whole consider/skip step — not simply
 * letting a Jev call stand. It only fires on work prompts where neither the trailer
 * nor a Jev decision showed up to account for the roster.
 */
export function isProtocolMiss(args: {
  promptClass: PromptClass;
  hasTrailer: boolean;
  hasDecision: boolean;
}): boolean {
  if (args.promptClass !== "work") return false;
  if (args.hasTrailer) return false;
  if (args.hasDecision) return false;
  return true;
}
