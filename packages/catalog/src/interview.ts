import { distinctManagerTitle, type Manager, type Occupation, type Seat, type Weight } from "@quorum/schema";
import { chipById } from "./chips.js";
import { seatPrompt } from "./compose.js";

export const INTERVIEW_MAX_TURNS = 6;

export type InterviewSubject =
  | { kind: "manager" }
  | {
      kind: "seat";
      name: string;
      jobChip: string;
      functionChips: string[];
      metadataChips: string[];
    };

export type InterviewChoice = {
  id: string;
  label: string;
};

export type InterviewResult = {
  prompt: string;
  manager?: Pick<Manager, "title" | "brief" | "prompt">;
  project?: { occupation?: Occupation };
  seat?: { whenToConsider?: string; weight?: Weight };
};

type RoleChoice = InterviewChoice & {
  title?: string;
  occupation?: Occupation;
};

type RoleFact = {
  value: string;
  label: string;
  title?: string;
  occupation?: Occupation;
};

export type InterviewState = {
  subject: InterviewSubject;
  turnCount: number;
  maxTurns: number;
  role?: RoleFact;
  history: Array<{ agentText: string; choiceLabel: string }>;
  current: { agentText: string; options: InterviewChoice[] } | null;
  status: "asking" | "thinking" | "complete";
  result?: InterviewResult;
};

export type InterviewAgentBrief = {
  done: string;
  decideVsDelegate: string;
  conflictPolicy: string;
  voice: string;
  nonNegotiables: string[];
};

export type InterviewAgentReply = {
  done: boolean;
  question: string;
  options: InterviewChoice[];
  prompt: string;
  title: string;
  occupation: Occupation;
  brief: InterviewAgentBrief;
  whenToConsider: string;
  weight: Weight;
};

const OCCUPATIONS: readonly Occupation[] = ["frontend", "engineering", "other"];
const WEIGHTS: readonly Weight[] = ["consider", "stronglyConsider"];

export const INTERVIEW_AGENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    done: { type: "boolean" },
    question: { type: "string" },
    options: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          id: { type: "string" },
          label: { type: "string" },
        },
        required: ["id", "label"],
      },
    },
    prompt: { type: "string" },
    title: { type: "string" },
    occupation: { type: "string", enum: [...OCCUPATIONS] },
    brief: {
      type: "object",
      additionalProperties: false,
      properties: {
        done: { type: "string" },
        decideVsDelegate: { type: "string" },
        conflictPolicy: { type: "string" },
        voice: { type: "string" },
        nonNegotiables: { type: "array", items: { type: "string" } },
      },
      required: ["done", "decideVsDelegate", "conflictPolicy", "voice", "nonNegotiables"],
    },
    whenToConsider: { type: "string" },
    weight: { type: "string", enum: [...WEIGHTS] },
  },
  required: [
    "done",
    "question",
    "options",
    "prompt",
    "title",
    "occupation",
    "brief",
    "whenToConsider",
    "weight",
  ],
} as const;

export function managerVisiblePrompt(manager: Manager): string {
  if (manager.prompt?.trim()) return manager.prompt.trim();
  const b = manager.brief;
  const lines: string[] = [];
  const title = distinctManagerTitle(manager.title);
  if (title) lines.push(`Title: ${title}`);
  if (b.done.trim()) lines.push(`Done looks like: ${b.done.trim()}`);
  if (b.decideVsDelegate.trim()) lines.push(`Decide vs delegate: ${b.decideVsDelegate.trim()}`);
  if (b.conflictPolicy.trim()) lines.push(`Conflict policy: ${b.conflictPolicy.trim()}`);
  if (b.voice.trim()) lines.push(`Voice: ${b.voice.trim()}`);
  if (b.nonNegotiables.length > 0) {
    lines.push(`Never skip:\n${b.nonNegotiables.map((n) => `- ${n}`).join("\n")}`);
  }
  return lines.join("\n\n");
}

export function seatVisiblePrompt(seat: Seat): string {
  return seatPrompt(seat).trim();
}

export function startInterview(subject: InterviewSubject): InterviewState {
  const base: InterviewState = {
    subject,
    turnCount: 0,
    maxTurns: INTERVIEW_MAX_TURNS,
    history: [],
    current: null,
    status: "thinking",
  };
  if (subject.kind === "seat") return base;
  return {
    ...base,
    status: "asking",
    current: {
      agentText: "Which best fits your job title?",
      options: roleChoices().map(({ id, label }) => ({ id, label })),
    },
  };
}

export function answerInterview(state: InterviewState, choiceId: string): InterviewState {
  if (state.status !== "asking" || !state.current) return state;
  const picked = state.current.options.find((opt) => opt.id === choiceId);
  if (!picked) return state;

  const role = state.turnCount === 0 ? roleChoices().find((opt) => opt.id === choiceId) : undefined;
  const turnCount = state.turnCount + 1;
  return {
    ...state,
    turnCount,
    role: role
      ? {
          value: role.id,
          label: role.label,
          title: role.title,
          occupation: role.occupation,
        }
      : state.role,
    history: [...state.history, { agentText: state.current.agentText, choiceLabel: picked.label }],
    current: null,
    status: "thinking",
  };
}

export function interviewAgentPrompt(state: InterviewState): { system: string; user: string } {
  const remaining = Math.max(0, state.maxTurns - state.turnCount);
  const seat = state.subject.kind === "seat" ? seatContext(state.subject) : null;
  const lines = [
    seat
      ? `Seat: ${seat.name}, the ${seat.jobName}. ${seat.description}`.trim()
      : "Seat: the user's own chair, the team lead.",
    seat && seat.functionNames.length > 0 ? `Functions: ${seat.functionNames.join(", ")}` : "",
    `Questions remaining: ${remaining}`,
    state.role
      ? `Job title they chose: ${state.role.label}${state.role.title ? ` (title: ${state.role.title})` : ""}`
      : "",
    state.role?.occupation ? `Occupation hint: ${state.role.occupation}` : "Occupation hint: none",
    "",
    state.history.length === 0
      ? "No answers yet. Ask the first question about this job."
      : state.history.map((turn) => `Interviewer: ${turn.agentText}\nPerson: ${turn.choiceLabel}`).join("\n\n"),
    remaining === 0 ? "\nNo questions remain. Set done to true and write the prompt." : "",
  ];
  return { system: AGENT_SYSTEM, user: lines.filter((line) => line !== "").join("\n") };
}

export function applyAgentReply(state: InterviewState, reply: unknown): InterviewState {
  if (state.status !== "thinking") return state;
  const parsed = parseReply(reply);
  const remaining = state.maxTurns - state.turnCount;
  if (!parsed.done && remaining <= 0) {
    throw new Error("The interviewer asked another question after the last turn.");
  }
  if (!parsed.done) {
    const options = parsed.options
      .map((opt) => ({ id: opt.id.trim(), label: opt.label.trim() }))
      .filter((opt) => opt.id && opt.label);
    if (!parsed.question.trim() || options.length < 2) {
      throw new Error("The interviewer didn't ask a question.");
    }
    return {
      ...state,
      status: "asking",
      current: { agentText: parsed.question.trim(), options },
    };
  }

  const prompt = parsed.prompt.trim();
  if (!prompt) throw new Error("The interviewer finished without a prompt.");
  return {
    ...state,
    status: "complete",
    current: null,
    result: resultFromReply(state, parsed, prompt),
  };
}

function resultFromReply(state: InterviewState, reply: InterviewAgentReply, prompt: string): InterviewResult {
  if (state.subject.kind === "seat") {
    return {
      prompt,
      seat: {
        whenToConsider: reply.whenToConsider.trim() || undefined,
        weight: reply.weight,
      },
    };
  }
  const title = jobTitle(state.role?.title) || jobTitle(reply.title);
  const occupation = occupationFor(state, reply.occupation);
  const brief = {
    done: reply.brief.done.trim(),
    decideVsDelegate: reply.brief.decideVsDelegate.trim(),
    conflictPolicy: reply.brief.conflictPolicy.trim(),
    voice: reply.brief.voice.trim(),
    nonNegotiables: reply.brief.nonNegotiables.map((item) => item.trim()).filter(Boolean),
  };
  return {
    prompt,
    manager: { title, brief, prompt },
    project: occupation ? { occupation } : undefined,
  };
}

function occupationFor(state: InterviewState, fromAgent: Occupation): Occupation | undefined {
  if (state.role?.value === "role/other") return fromAgent;
  if (state.role?.occupation) return state.role.occupation;
  return fromAgent;
}

function jobTitle(title: string | undefined): string {
  const distinct = distinctManagerTitle(title);
  if (distinct.toLowerCase() === "other") return "";
  return distinct;
}

function parseReply(reply: unknown): InterviewAgentReply {
  if (!reply || typeof reply !== "object") throw new Error("The interviewer didn't answer.");
  const row = reply as Record<string, unknown>;
  const occupation = OCCUPATIONS.find((item) => item === row.occupation);
  const weight = WEIGHTS.find((item) => item === row.weight);
  const brief = row.brief;
  if (typeof row.done !== "boolean" || !occupation || !weight || !brief || typeof brief !== "object") {
    throw new Error("The interviewer didn't answer.");
  }
  const card = brief as Record<string, unknown>;
  if (
    typeof row.question !== "string" ||
    typeof row.prompt !== "string" ||
    typeof row.title !== "string" ||
    typeof row.whenToConsider !== "string" ||
    typeof card.done !== "string" ||
    typeof card.decideVsDelegate !== "string" ||
    typeof card.conflictPolicy !== "string" ||
    typeof card.voice !== "string" ||
    !Array.isArray(card.nonNegotiables) ||
    !Array.isArray(row.options)
  ) {
    throw new Error("The interviewer didn't answer.");
  }
  const options = row.options.map((opt) => {
    if (!opt || typeof opt !== "object") throw new Error("The interviewer didn't answer.");
    const choice = opt as Record<string, unknown>;
    if (typeof choice.id !== "string" || typeof choice.label !== "string") {
      throw new Error("The interviewer didn't answer.");
    }
    return { id: choice.id, label: choice.label };
  });
  const nonNegotiables = card.nonNegotiables.map((item) => {
    if (typeof item !== "string") throw new Error("The interviewer didn't answer.");
    return item;
  });
  return {
    done: row.done,
    question: row.question,
    options,
    prompt: row.prompt,
    title: row.title,
    occupation,
    brief: {
      done: card.done,
      decideVsDelegate: card.decideVsDelegate,
      conflictPolicy: card.conflictPolicy,
      voice: card.voice,
      nonNegotiables,
    },
    whenToConsider: row.whenToConsider,
    weight,
  };
}

function roleChoices(): RoleChoice[] {
  return [
    { id: "role/team-lead", label: "Team lead" },
    { id: "role/product-lead", label: "Product lead", title: "Product lead", occupation: "other" },
    { id: "role/founder", label: "Founder", title: "Founder", occupation: "other" },
    {
      id: "role/eng-manager",
      label: "Engineering manager",
      title: "Engineering manager",
      occupation: "engineering",
    },
    { id: "role/tech-lead", label: "Tech lead", title: "Tech lead", occupation: "engineering" },
    { id: "role/designer", label: "Designer", title: "Designer", occupation: "frontend" },
    {
      id: "role/frontend",
      label: "Frontend engineer",
      title: "Frontend engineer",
      occupation: "frontend",
    },
    { id: "role/other", label: "Other", occupation: "other" },
  ];
}

function seatContext(subject: Extract<InterviewSubject, { kind: "seat" }>) {
  const job = chipById(subject.jobChip);
  const functions = subject.functionChips
    .map((id) => chipById(id))
    .filter((chip): chip is NonNullable<typeof chip> => Boolean(chip));
  return {
    name: subject.name,
    jobName: job?.name ?? subject.jobChip,
    description: job?.description ?? "",
    functionNames: functions.map((chip) => chip.name),
  };
}

const AGENT_SYSTEM = `You interview one person to write the prompt for their seat at a table of coding agents. Ask about the job: what done means, what they keep versus hand to teammates, how they should sound, and what must not be skipped. Do not ask what they are building, and do not mention the project.

Every question is multiple choice, with 2 to 4 options. Each option is a specific answer. Write the question only, with no lead-in such as "Got it".

The next question follows their last answer. Do not recite a fixed questionnaire. If they chose Other for a job title, ask which title is closest and offer specific titles. Do not address them as "other".

When you know enough to write the prompt, or when no questions remain, set done to true and write the prompt. When done is true, question is empty and options is empty.

Team lead prompt:
- Start with "You are the team lead of this table."
- Add "Your title is {title}." only for a real job besides team lead. Never use Other or Team lead as that title.
- Then short lines for what done looks like, what they keep versus hand off, conflict, and voice.
- End with "You answer to the user. Teammates consult you. Do not invent a personality beyond this brief."

Coworker prompt:
- They report to the team lead and do not address the user.
- Name the seat and the job. Say when to consider them, what they watch, and what a miss looks like.
- Keep it short enough to sit in the team lead's answer.

Copy an occupation hint when one is given. Otherwise choose frontend, engineering, or other. Fill brief from what they said. whenToConsider and weight describe a coworker; weight is consider or stronglyConsider. Use empty strings when a field does not apply.`;
