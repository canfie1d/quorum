import { describe, expect, it } from "vitest";
import { composeSeat, seatPrompt } from "./compose.js";
import { answersToManager, suggestSeats, type InterviewAnswers } from "./interview.js";
import { CATALOG_CHIPS, FUNCTIONS, JOBS, METADATA, chipById } from "./chips.js";

describe("catalog", () => {
  it("ships dozens of unique jobs and functions with stub prompts", () => {
    expect(JOBS.length).toBeGreaterThanOrEqual(40);
    expect(FUNCTIONS.length).toBeGreaterThanOrEqual(40);
    expect(METADATA.length).toBeGreaterThanOrEqual(20);
    const ids = CATALOG_CHIPS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const stubs = CATALOG_CHIPS.filter((c) => !["a11y", "hipaa", "legal", "gdpr", "soc2", "pci", "licenses"].includes(c.id));
    expect(stubs.every((c) => c.promptTemplate.startsWith("STUB PROMPT"))).toBe(true);
    expect(chipById("frontend")?.kind).toBe("job");
    expect(chipById("sre")?.kind).toBe("job");
    expect(chipById("performance")?.kind).toBe("function");
    expect(chipById("auth")?.kind).toBe("function");
  });

  it("marks a11y as a gold-path function chip, not the whole catalog", () => {
    expect(chipById("a11y")?.goldPath).toBe(true);
    expect(chipById("a11y")?.toolRequired).toBe(true);
    expect(FUNCTIONS.filter((c) => c.goldPath)).toHaveLength(1);
  });

  it("composes an a11y coworker from designer + a11y", () => {
    const seat = composeSeat({
      id: "a11y-1",
      placement: "seated",
      jobChip: "designer",
      functionChips: ["a11y"],
    });
    expect(seat.name).toBe("A11y");
    expect(seat.weight).toBe("stronglyConsider");
    expect(seat.whenToConsider.toLowerCase()).toContain("ui");
    expect(seat.tools.some((t) => /axe|checklist/i.test(t))).toBe(true);
    expect(seatPrompt(seat)).toContain("gold-path");
  });

  it("names a QA + tests seat after the job, not the function", () => {
    const seat = composeSeat({
      id: "qa-1",
      placement: "seated",
      jobChip: "qa",
      functionChips: ["tests"],
    });
    expect(seat.name).toBe("QA");
  });

  it("labels HIPAA as flag-for-you, never approved", () => {
    const seat = composeSeat({
      id: "sec-1",
      placement: "bench",
      jobChip: "security",
      functionChips: ["hipaa"],
    });
    expect(chipById("hipaa")?.flagForYou).toBe(true);
    expect(seatPrompt(seat)).toMatch(/not approved/i);
  });
});

describe("interview suggestions", () => {
  it("writes a manager brief and suggests a11y without auto-hiring", () => {
    const answers: InterviewAnswers = {
      product: "A checkout UI",
      title: "Product lead",
      occupation: "frontend",
      done: "Accessible, reviewed, shipped.",
      decideVsDelegate: "I decide scope; craft is delegated.",
      conflictPolicy: "User harm wins.",
      voice: "Direct.",
      nonNegotiables: ["never skip a11y on UI"],
    };
    const manager = answersToManager(answers);
    expect(manager.title).toBe("Product lead");
    expect(manager.brief.nonNegotiables[0]).toMatch(/a11y/);
    const suggestions = suggestSeats(answers);
    expect(suggestions.some((s) => s.goldPath && s.seat.functionChips.includes("a11y"))).toBe(true);
    expect(suggestions.every((s) => s.seat.id.startsWith("suggest-"))).toBe(true);
  });
});
