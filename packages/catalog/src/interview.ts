import type { Manager, Occupation, Seat } from "@table/schema";
import { composeSeat } from "./compose.js";

export type InterviewAnswers = {
  product: string;
  title: string;
  occupation: Occupation;
  done: string;
  decideVsDelegate: string;
  conflictPolicy: string;
  voice: string;
  nonNegotiables: string[];
};

export const INTERVIEW_QUESTIONS: Array<{
  id: keyof InterviewAnswers | "nonNegotiableText";
  prompt: string;
  hint: string;
  kind: "text" | "occupation" | "list";
}> = [
  {
    id: "product",
    prompt: "What are you building?",
    hint: "One line. The table cares about the work, not the pitch deck.",
    kind: "text",
  },
  {
    id: "title",
    prompt: "What's your job at 12 o'clock?",
    hint: "Product lead, founder, eng manager — how should teammates address the manager brief.",
    kind: "text",
  },
  {
    id: "occupation",
    prompt: "What kind of project is this?",
    hint: "Frontend is the v1 occupation wedge. That pulls a11y into the gap check.",
    kind: "occupation",
  },
  {
    id: "done",
    prompt: "What does done look like for a change?",
    hint: "Shipped, reviewed, accessible, tested — say it in your words.",
    kind: "text",
  },
  {
    id: "decideVsDelegate",
    prompt: "What do you decide vs hand off?",
    hint: "12 answers to the user. Teammates consult. Where's the line on this project?",
    kind: "text",
  },
  {
    id: "conflictPolicy",
    prompt: "If teammates disagree, who wins?",
    hint: "User harm, ship date, taste — pick a conflict policy.",
    kind: "text",
  },
  {
    id: "voice",
    prompt: "How should 12 sound?",
    hint: "Direct, warm, terse, teaching — this is the manager voice, not a brand slogan.",
    kind: "text",
  },
  {
    id: "nonNegotiableText",
    prompt: "What must never be skipped?",
    hint: "These become routing weight (never skip a11y on UI), not a second agent.",
    kind: "list",
  },
];

export function answersToManager(answers: InterviewAnswers): Manager {
  return {
    title: answers.title.trim() || "Manager",
    brief: {
      done: answers.done.trim(),
      decideVsDelegate: answers.decideVsDelegate.trim(),
      conflictPolicy: answers.conflictPolicy.trim(),
      voice: answers.voice.trim(),
      nonNegotiables: answers.nonNegotiables.map((s) => s.trim()).filter(Boolean),
    },
    interviewCompletedAt: new Date().toISOString(),
  };
}

export type SuggestedSeat = {
  seat: Seat;
  why: string;
  goldPath: boolean;
};

function wantsA11y(answers: InterviewAnswers): boolean {
  const blob = `${answers.done} ${answers.nonNegotiables.join(" ")}`.toLowerCase();
  return answers.occupation === "frontend" || /\b(a11y|accessib)/.test(blob);
}

function wantsQa(answers: InterviewAnswers): boolean {
  const blob = `${answers.done} ${answers.nonNegotiables.join(" ")}`.toLowerCase();
  return /\b(test|qa|regression|quality)\b/.test(blob) || answers.occupation === "frontend";
}

function wantsWriter(answers: InterviewAnswers): boolean {
  const blob = `${answers.product} ${answers.done}`.toLowerCase();
  return /\b(copy|content|docs|writer|voice)\b/.test(blob);
}

function wantsSecurity(answers: InterviewAnswers): boolean {
  const blob = `${answers.product} ${answers.done} ${answers.nonNegotiables.join(" ")}`.toLowerCase();
  return /\b(auth|security|payment|secret|hipaa|privacy)\b/.test(blob);
}

function wantsI18n(answers: InterviewAnswers): boolean {
  const blob = `${answers.product} ${answers.done} ${answers.nonNegotiables.join(" ")}`.toLowerCase();
  return /\b(i18n|french|locale|translation|l10n)\b/.test(blob);
}

function stronglyIf(answers: InterviewAnswers, needle: RegExp): "consider" | "stronglyConsider" {
  const blob = answers.nonNegotiables.join(" ").toLowerCase();
  return needle.test(blob) ? "stronglyConsider" : "consider";
}

export function suggestSeats(answers: InterviewAnswers): SuggestedSeat[] {
  const out: SuggestedSeat[] = [];
  const now = Date.now();
  let i = 0;
  const id = () => `suggest-${now}-${i++}`;

  if (wantsA11y(answers)) {
    const weight = stronglyIf(answers, /\ba11y|accessib/);
    out.push({
      goldPath: true,
      why: "Frontend / UI work without a11y is a gap. This is the gold-path chip — sit it.",
      seat: composeSeat({
        id: id(),
        name: "A11y",
        placement: "seated",
        jobChip: "designer",
        functionChips: ["a11y"],
        metadataChips: answers.occupation === "frontend" ? ["stack-react"] : [],
        weight: weight === "consider" ? "stronglyConsider" : weight,
      }),
    });
  }

  if (wantsQa(answers)) {
    out.push({
      goldPath: false,
      why: "Someone should try to break the change before 12 calls it done.",
      seat: composeSeat({
        id: id(),
        placement: "seated",
        jobChip: "qa",
        functionChips: ["tests"],
        weight: stronglyIf(answers, /\btest|qa/),
      }),
    });
  }

  if (wantsWriter(answers)) {
    out.push({
      goldPath: false,
      why: "Copy is in the work. Writer on the bench unless you live in strings.",
      seat: composeSeat({
        id: id(),
        placement: "bench",
        jobChip: "writer",
        functionChips: wantsI18n(answers) ? ["i18n"] : [],
      }),
    });
  } else if (wantsI18n(answers) && out[0]) {
    const first = out[0].seat;
    if (!first.functionChips.includes("i18n")) {
      out[0] = {
        ...out[0],
        seat: composeSeat({
          ...first,
          functionChips: [...first.functionChips, "i18n"],
          metadataChips: [...first.metadataChips, "language-fr"],
        }),
        why: `${out[0].why} i18n added because locale/copy showed up in the brief.`,
      };
    }
  }

  if (wantsSecurity(answers)) {
    const hipaa = /\bhipaa|phi|patient\b/i.test(
      `${answers.product} ${answers.nonNegotiables.join(" ")}`,
    );
    out.push({
      goldPath: false,
      why: hipaa
        ? "HIPAA is a function chip on Security — flagged for you, never approved."
        : "Auth/secrets/payments showed up. Security should at least sit on the bench.",
      seat: composeSeat({
        id: id(),
        placement: "bench",
        jobChip: "security",
        functionChips: hipaa ? ["hipaa"] : [],
      }),
    });
  }

  if (answers.occupation === "engineering" && !out.some((s) => s.seat.jobChip === "architect")) {
    out.push({
      goldPath: false,
      why: "Engineering-shaped work. Architect on the bench for structure, not ceremony.",
      seat: composeSeat({
        id: id(),
        placement: "bench",
        jobChip: "architect",
      }),
    });
  }

  return out;
}
