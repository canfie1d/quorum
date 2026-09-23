import { describe, expect, it } from "vitest";
import { emptyHarness, parseHarness, type Seat } from "./harness.js";
import { isProtocolMiss, mergeDecisionWithTrailer, rankSeats, type JevDecision } from "./jev.js";

const FLOORS = { considerFloor: 0.55, stronglyConsiderFloor: 0.35 };

function seat(id: string, weight: Seat["weight"] = "consider"): Seat {
  return {
    id,
    name: id,
    jobChip: "qa",
    functionChips: [],
    metadataChips: [],
    whenToConsider: `When ${id} work happens.`,
    weight,
    tools: [],
    promptMode: "template",
  };
}

describe("rankSeats", () => {
  it("spawns a stronglyConsider seat past its lower floor", () => {
    const seats = [seat("a11y", "stronglyConsider")];
    const decisions = rankSeats(seats, { a11y: 0.4 }, FLOORS);
    expect(decisions).toEqual([{ seatId: "a11y", p: 0.4, outcome: "spawn" }]);
  });

  it("skips below the consider floor with a concrete reason", () => {
    const seats = [seat("qa")];
    const decisions = rankSeats(seats, { qa: 0.2 }, FLOORS);
    expect(decisions[0]).toMatchObject({ outcome: "skip", reason: "below match threshold" });
  });

  it("spawns every matching seat when no worth answer invented a cap", () => {
    const seats = ["a", "b", "c", "d"].map((id) => seat(id, "stronglyConsider"));
    const probabilities = { a: 0.9, b: 0.8, c: 0.7, d: 0.6 };
    const decisions = rankSeats(seats, probabilities, FLOORS);
    expect(decisions.every((d) => d.outcome === "spawn")).toBe(true);
  });

  it("skips a match when Jev says the tokens are not worth the risk of poor work", () => {
    const seats = ["a", "b", "c", "d"].map((id) => seat(id, "stronglyConsider"));
    const probabilities = { a: 0.9, b: 0.8, c: 0.7, d: 0.6 };
    const decisions = rankSeats(seats, probabilities, FLOORS, { a: 0.9, b: 0.5, c: 0.49, d: 0.1 });
    expect(decisions.filter((d) => d.outcome === "spawn").map((d) => d.seatId)).toEqual(["a", "b"]);
    expect(decisions.filter((d) => d.reason === "not worth the tokens").map((d) => d.seatId)).toEqual(["c", "d"]);
  });

  it("keeps a below-floor seat skipped even when the worth answer is high", () => {
    const seats = [seat("qa")];
    const decisions = rankSeats(seats, { qa: 0.2 }, FLOORS, { qa: 0.99 });
    expect(decisions[0]).toMatchObject({ outcome: "skip", reason: "below match threshold" });
  });
});

describe("mergeDecisionWithTrailer", () => {
  const decision: JevDecision = {
    class: "work",
    seats: [
      { seatId: "a11y", p: 0.82, outcome: "spawn" },
      { seatId: "qa", p: 0.12, outcome: "skip", reason: "below match threshold" },
    ],
    fallback: false,
  };

  it("lets Jev stand when the trailer omits a decided seat", () => {
    const { effective, overrides } = mergeDecisionWithTrailer(decision, []);
    expect(overrides).toEqual([]);
    expect(effective).toEqual([
      { seatId: "a11y", outcome: "used", reason: undefined, source: "jev" },
      { seatId: "qa", outcome: "skipped", reason: "below match threshold", source: "jev" },
    ]);
  });

  it("records a disagreeing trailer line as an override and honors it as effective", () => {
    const { effective, overrides } = mergeDecisionWithTrailer(decision, [
      { kind: "seat", seatId: "a11y", outcome: "skipped", reason: "no UI" },
    ]);
    expect(overrides).toEqual([{ seatId: "a11y", from: "used", to: "skipped" }]);
    expect(effective.find((e) => e.seatId === "a11y")).toEqual({
      seatId: "a11y",
      outcome: "skipped",
      reason: "no UI",
      source: "trailer",
    });
  });

  it("reproduces trailer-only behavior when Jev never ran", () => {
    const { effective, overrides } = mergeDecisionWithTrailer(null, [
      { kind: "seat", seatId: "a11y", outcome: "skipped", reason: "no UI" },
      { kind: "seat", seatId: "qa", outcome: "used" },
    ]);
    expect(overrides).toEqual([]);
    expect(effective).toEqual([
      { seatId: "a11y", outcome: "skipped", reason: "no UI", source: "trailer" },
      { seatId: "qa", outcome: "used", reason: undefined, source: "trailer" },
    ]);
  });
});

describe("isProtocolMiss", () => {
  it("is never a miss on smalltalk", () => {
    expect(isProtocolMiss({ promptClass: "smalltalk", hasTrailer: false, hasDecision: false })).toBe(false);
  });

  it("is a miss on work when neither the trailer nor Jev accounted for the roster", () => {
    expect(isProtocolMiss({ promptClass: "work", hasTrailer: false, hasDecision: false })).toBe(true);
  });

  it("is not a miss when Jev ran even without a trailer", () => {
    expect(isProtocolMiss({ promptClass: "work", hasTrailer: false, hasDecision: true })).toBe(false);
  });

  it("is not a miss when the trailer is present, decision or not", () => {
    expect(isProtocolMiss({ promptClass: "work", hasTrailer: true, hasDecision: false })).toBe(false);
    expect(isProtocolMiss({ promptClass: "work", hasTrailer: true, hasDecision: true })).toBe(false);
  });
});

describe("harness jev config", () => {
  it("defaults to disabled with documented floors and no spawn cap", () => {
    const harness = emptyHarness();
    expect(harness.jev).toEqual({
      enabled: false,
      considerFloor: 0.55,
      stronglyConsiderFloor: 0.35,
    });
  });

  it("drops a legacy spawn cap instead of enforcing it", () => {
    const parsed = parseHarness({
      ...emptyHarness(),
      jev: { enabled: true, spawnCap: 3 },
    });
    expect(parsed.jev.enabled).toBe(true);
    expect(parsed.jev).not.toHaveProperty("spawnCap");
  });

  it("accepts an open-source System One endpoint and model", () => {
    const parsed = parseHarness({
      ...emptyHarness(),
      jev: {
        enabled: true,
        endpoint: "http://127.0.0.1:8000/v1/systemone",
        model: "jev-latest",
      },
    });
    expect(parsed.jev.enabled).toBe(true);
    expect(parsed.jev.endpoint).toBe("http://127.0.0.1:8000/v1/systemone");
    expect(parsed.jev.model).toBe("jev-latest");
  });
});
