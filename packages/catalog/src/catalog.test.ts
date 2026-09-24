import { describe, expect, it } from "vitest";
import { composeSeat, seatPrompt } from "./compose.js";
import {
  applyAgentReply,
  answerInterview,
  interviewAgentPrompt,
  managerVisiblePrompt,
  seatVisiblePrompt,
  startInterview,
  type InterviewAgentReply,
  type InterviewState,
} from "./interview.js";
import { CATALOG_CHIPS, CLAUDE_CODE_TOOLS, FUNCTIONS, JOBS, METADATA, chipById, toolOptions } from "./chips.js";
import { FUNCTION_BRIEFS, JOB_BRIEFS } from "./prompts.js";
import {
  TEAMS,
  assertTeamsValid,
  composeTeam,
  inferJobChipFromTitle,
  jobsToSkipForManager,
  recommendedTeams,
  teamById,
} from "./teams.js";
import type { Manager } from "@quorum/schema";

describe("catalog", () => {
  it("ships dozens of unique jobs and functions with default prompts", () => {
    expect(JOBS.length).toBeGreaterThanOrEqual(40);
    expect(FUNCTIONS.length).toBeGreaterThanOrEqual(40);
    expect(METADATA.length).toBeGreaterThanOrEqual(20);
    const ids = CATALOG_CHIPS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(CATALOG_CHIPS.every((c) => c.promptTemplate.trim().length > 0)).toBe(true);
    expect(CATALOG_CHIPS.every((c) => !c.promptTemplate.startsWith("STUB PROMPT"))).toBe(true);
    expect(chipById("qa")?.promptTemplate).toMatch(/happy path/i);
    expect(chipById("frontend")?.promptTemplate).toMatch(/You are the Frontend Engineer coworker\. You own/);
    expect(chipById("a11y")?.promptTemplate).toContain("gold-path");
    expect(chipById("frontend")?.kind).toBe("job");
    expect(chipById("sre")?.kind).toBe("job");
    expect(chipById("performance")?.kind).toBe("function");
    expect(chipById("auth")?.kind).toBe("function");
    expect([...JOBS.map((j) => j.id)].sort()).toEqual(Object.keys(JOB_BRIEFS).sort());
    expect(JOBS.every((j) => /You are the .+ coworker\. You /.test(j.promptTemplate))).toBe(true);
    expect(JOBS.every((j) => j.promptTemplate.includes("When this change is in your seat"))).toBe(true);
    const customFunctions = new Set(["a11y", "hipaa", "legal", "gdpr", "soc2", "pci", "licenses"]);
    expect(
      FUNCTIONS.filter((f) => !customFunctions.has(f.id))
        .map((f) => f.id)
        .sort(),
    ).toEqual(Object.keys(FUNCTION_BRIEFS).sort());
    expect(
      FUNCTIONS.filter((f) => !customFunctions.has(f.id)).every((f) =>
        f.promptTemplate.includes("Skip with one line"),
      ),
    ).toBe(true);
  });

  it("lists Claude Code tools first, then catalog extras, then unknown seat tools", () => {
    const options = toolOptions(["axe", "custom-linter"]);
    expect(options.slice(0, CLAUDE_CODE_TOOLS.length)).toEqual([...CLAUDE_CODE_TOOLS]);
    expect(options).toContain("axe");
    expect(options).toContain("manual checklist");
    expect(options.at(-1)).toBe("custom-linter");
  });

  it("marks a11y as a gold-path function chip, not the whole catalog", () => {
    expect(chipById("a11y")?.goldPath).toBe(true);
    expect(chipById("a11y")?.toolRequired).toBe(true);
    expect(FUNCTIONS.filter((c) => c.goldPath)).toHaveLength(1);
  });

  it("composes an a11y coworker from designer + a11y", () => {
    const seat = composeSeat({
      id: "a11y-1",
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
      jobChip: "qa",
      functionChips: ["tests"],
    });
    expect(seat.name).toBe("QA");
  });

  it("labels HIPAA as flag-for-you, never approved", () => {
    const seat = composeSeat({
      id: "sec-1",
      jobChip: "security",
      functionChips: ["hipaa"],
    });
    expect(chipById("hipaa")?.flagForYou).toBe(true);
    expect(seatPrompt(seat)).toMatch(/not approved/i);
  });
});

describe("seat interview", () => {
  it("asks which job title fits, including other, and not about the project", () => {
    const started = startInterview({ kind: "manager" });
    expect(started.current?.agentText).toBe("Which best fits your job title?");
    expect(started.current?.options.some((o) => o.label === "Team lead")).toBe(true);
    expect(started.current?.options.some((o) => o.label === "Other")).toBe(true);
    const blob = interviewText(started).toLowerCase();
    expect(blob).not.toMatch(/\bbuilding\b/);
    expect(blob).not.toMatch(/\bproject\b/);
  });

  it("writes a manager prompt from the agent's reply", () => {
    const started = startInterview({ kind: "manager" });
    const role = started.current?.options.find((o) => o.id.endsWith("product-lead"))?.id;
    const thinking = answerInterview(started, role!);
    expect(thinking.status).toBe("thinking");
    expect(thinking.current).toBeNull();
    const done = applyAgentReply(
      thinking,
      agentReply({
        done: true,
        prompt: "You are the team lead of this table. Your title is Product lead.\n\nDone looks like: the call is made.",
        title: "Product lead",
        occupation: "other",
        brief: { ...emptyAgentBrief(), done: "The call is made." },
      }),
    );
    expect(done.status).toBe("complete");
    expect(done.result?.manager?.title).toBe("Product lead");
    expect(done.result?.prompt).toMatch(/team lead of this table/i);
    expect(done.result?.prompt).toMatch(/product lead/i);
    expect(done.result?.project?.occupation).toBe("other");
  });

  it("lets the manager sit as team lead without a second title", () => {
    const started = startInterview({ kind: "manager" });
    const role = started.current?.options.find((o) => o.id.endsWith("team-lead"))?.id;
    const thinking = answerInterview(started, role!);
    const done = applyAgentReply(
      thinking,
      agentReply({
        done: true,
        prompt: "You are the team lead of this table.\n\nDone looks like: you signed off.",
        title: "Team lead",
      }),
    );
    expect(done.result?.manager?.title).toBe("");
    expect(done.result?.prompt).toMatch(/^You are the team lead of this table\./);
    expect(done.result?.prompt).not.toMatch(/your title is/i);
  });

  it("asks the agent for the next question after Other, instead of a fixed follow-up", () => {
    const started = startInterview({ kind: "manager" });
    const role = started.current?.options.find((o) => o.label === "Other")?.id;
    const thinking = answerInterview(started, role!);
    const brief = interviewAgentPrompt(thinking);
    expect(brief.user).toMatch(/Other/);
    expect(brief.system).toMatch(/which title is closest/i);
    expect(brief.system).not.toMatch(/when a change is done/i);
    const asked = applyAgentReply(
      thinking,
      agentReply({
        done: false,
        question: "Which title is closest?",
        options: [
          { id: "data", label: "Data scientist" },
          { id: "research", label: "Researcher" },
        ],
      }),
    );
    expect(asked.status).toBe("asking");
    expect(asked.current?.agentText).toBe("Which title is closest?");
    expect(asked.current?.agentText).not.toMatch(/got it — other/i);
  });

  it("sends a coworker seat to the agent and keeps the reply off the team lead", () => {
    const seat = {
      kind: "seat" as const,
      name: "A11y",
      jobChip: "designer",
      functionChips: ["a11y"],
      metadataChips: [],
    };
    const started = startInterview(seat);
    expect(started.status).toBe("thinking");
    expect(started.current).toBeNull();
    expect(interviewAgentPrompt(started).user.toLowerCase()).toMatch(/a11y/);
    const done = applyAgentReply(
      started,
      agentReply({
        done: true,
        prompt: "You are A11y, the designer. Report findings to the team lead.",
        whenToConsider: "When the change has a user interface.",
        weight: "stronglyConsider",
      }),
    );
    expect(done.result?.prompt.toLowerCase()).toMatch(/a11y|designer/);
    expect(done.result?.manager).toBeUndefined();
    expect(done.result?.seat?.weight).toBe("stronglyConsider");
  });

  it("shows the catalog default prompt until a seat is forked", () => {
    expect(managerVisiblePrompt({ title: "", prompt: "", brief: emptyBrief() })).toBe("");
    expect(managerVisiblePrompt({ title: "Team lead", prompt: "", brief: emptyBrief() })).toBe("");
    expect(
      seatVisiblePrompt(
        composeSeat({ id: "qa-1", jobChip: "qa", functionChips: ["tests"] }),
      ),
    ).toMatch(/You are the QA coworker/);
  });
});

describe("preformed teams", () => {
  it("ships complementary supporting tables with valid chips", () => {
    expect(() => assertTeamsValid()).not.toThrow();
    expect(TEAMS.length).toBeGreaterThanOrEqual(10);
    const ids = TEAMS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of TEAMS) {
      expect(item.seats.length).toBeGreaterThan(0);
    }
  });

  it("infers the manager's job from title and ranks the matching supporting table first", () => {
    expect(inferJobChipFromTitle("Frontend engineer")).toBe("frontend");
    expect(inferJobChipFromTitle("Product lead")).toBe("product-manager");
    expect(inferJobChipFromTitle("Staff engineer")).toBe("staff-engineer");
    const frontend = recommendedTeams({ title: "Frontend engineer", occupation: "frontend" });
    expect(frontend[0]?.team.id).toBe("frontend");
    expect(frontend[0]?.team.seats.some((s) => s.jobChip === "frontend")).toBe(false);
    const product = recommendedTeams({ title: "Product lead", occupation: "other" });
    expect(product[0]?.team.id).toBe("product");
    expect(product[0]?.team.seats.some((s) => s.jobChip === "product-manager")).toBe(false);
    expect(recommendedTeams({ occupation: "engineering" })[0]?.team.id).toBe("backend");
  });

  it("skips the manager's own job and seats already at the table", () => {
    const team = teamById("data");
    expect(team).toBeTruthy();
    const composed = composeTeam(team!, {
      skipJobChips: jobsToSkipForManager("Data engineer", "engineering"),
      existingJobChips: ["privacy-officer"],
    });
    const skipped = composed.filter((s) => s.skipped);
    expect(skipped.map((s) => s.seat.jobChip).sort()).toEqual(["data-engineer", "privacy-officer"]);
    expect(composed.filter((s) => !s.skipped).every((s) => s.seat.jobChip !== "data-engineer")).toBe(true);
  });
});

function emptyBrief(): Manager["brief"] {
  return {
    done: "",
    decideVsDelegate: "",
    conflictPolicy: "",
    voice: "",
    nonNegotiables: [],
  };
}

function interviewText(state: InterviewState): string {
  const parts = [
    state.current?.agentText,
    ...(state.current?.options.map((o) => o.label) ?? []),
    ...state.history.flatMap((turn) => [turn.agentText, turn.choiceLabel]),
  ];
  return parts.filter(Boolean).join(" ");
}

function emptyAgentBrief(): InterviewAgentReply["brief"] {
  return {
    done: "",
    decideVsDelegate: "",
    conflictPolicy: "",
    voice: "",
    nonNegotiables: [],
  };
}

function agentReply(patch: Partial<InterviewAgentReply>): InterviewAgentReply {
  return {
    done: false,
    question: "",
    options: [],
    prompt: "",
    title: "",
    occupation: "other",
    whenToConsider: "",
    weight: "consider",
    ...patch,
    brief: { ...emptyAgentBrief(), ...patch.brief },
  };
}
