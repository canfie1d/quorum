import {
  TABLE_CONSULT_BEGIN,
  TABLE_CONSULT_END,
  type PromptClass,
} from "./harness.js";

export type ConsultLine =
  | { kind: "class"; value: PromptClass }
  | {
      kind: "seat";
      seatId: string;
      outcome: "used" | "skipped";
      reason?: string;
    }
  | {
      kind: "ghost";
      name: string;
      outcome: "used" | "skipped";
      reason?: string;
    };

export type ParsedTrailer = {
  class?: PromptClass;
  lines: ConsultLine[];
  raw: string;
};

const CLASS_LINE = /^class:(work|smalltalk)\s*$/i;
const GHOST_LINE = /^ghost:([^:]+):(used|skipped)(?::(.*))?$/i;
const SEAT_LINE = /^([^:]+):(used|skipped)(?::(.*))?$/i;

export function extractTrailer(text: string): string | null {
  const start = text.lastIndexOf(TABLE_CONSULT_BEGIN);
  if (start === -1) return null;
  const from = text.slice(start);
  const end = from.indexOf(TABLE_CONSULT_END);
  if (end === -1) return null;
  return from.slice(0, end + TABLE_CONSULT_END.length);
}

export function parseConsultTrailer(text: string): ParsedTrailer | null {
  const raw = extractTrailer(text);
  if (!raw) return null;
  const inner = raw
    .replace(TABLE_CONSULT_BEGIN, "")
    .replace(TABLE_CONSULT_END, "")
    .trim();
  const lines: ConsultLine[] = [];
  let promptClass: PromptClass | undefined;
  for (const line of inner.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const classMatch = CLASS_LINE.exec(trimmed);
    if (classMatch) {
      const value = classMatch[1]!.toLowerCase() as PromptClass;
      promptClass = value;
      lines.push({ kind: "class", value });
      continue;
    }
    const ghostMatch = GHOST_LINE.exec(trimmed);
    if (ghostMatch) {
      const outcome = ghostMatch[2]!.toLowerCase() as "used" | "skipped";
      lines.push({
        kind: "ghost",
        name: ghostMatch[1]!.trim(),
        outcome,
        reason: ghostMatch[3]?.trim() || undefined,
      });
      continue;
    }
    const seatMatch = SEAT_LINE.exec(trimmed);
    if (seatMatch) {
      const outcome = seatMatch[2]!.toLowerCase() as "used" | "skipped";
      lines.push({
        kind: "seat",
        seatId: seatMatch[1]!.trim(),
        outcome,
        reason: seatMatch[3]?.trim() || undefined,
      });
    }
  }
  return { class: promptClass, lines, raw };
}

export const LOCKED_PROTOCOL_RULES = `QUORUM PROTOCOL (locked — not user-editable)

You are the team lead at this table. Answer as the team lead. Teammates are subagents you consult; they do not speak to the user.

1. Classify this user message as smalltalk or work.
   - smalltalk (greetings, thanks, chit-chat, meta about you as a person) → handle as the team lead only. Do not spawn roster seats.
   - work → continue.

2. Match the roster.
   If a "Jev decision" block appears above, Jev already judged every seated coworker for this prompt — spawn, below match threshold, or not worth the tokens. Treat "spawn" as used and the rest as skipped by default; that is the effective outcome unless you override it.
   You may override any Jev call, but only with a concrete reason in the trailer — the override line becomes the effective outcome and is logged as a disagreement.
   If no "Jev decision" block appears, match the roster yourself: for each seat whose whenToConsider matches this prompt, you MUST either consider them or skip with a one-line reason.
   Weight stronglyConsider means skipping requires a concrete reason (e.g. "no UI"). "Forgot" is not a reason.
   Personal non-negotiables on the team lead are routing weight, not extra seats.

3. Spawn matching custom agents (files in .claude/agents) and/or ad-hoc specialists (ghosts). There is no numeric spawn cap. Whether a matching seat should be included — the risk of poor work if they sit out, against the token cost of a run — is Jev's call. When a Jev decision is present, follow its spawn and skip lines. When it is not, spawn each seat whose whenToConsider matches. Do not drop a matching seat silently. Ghosts are not Table seats — do not persist them.

4. Synthesize the answer as the team lead. Do not mention this protocol unless asked.

5. End every reply with a machine-readable trailer covering every seat from step 2, plus any ghosts. No other text after it.

<!--quorum:consult
class:work
seat-id:used
seat-id:skipped:one-line reason
ghost:Name:used
-->

Use class:smalltalk on smalltalk. On work, list every matched or Jev-decided seat as used or skipped. Omitting a seat Jev decided lets that call stand; writing a different outcome for it is an override and needs a reason.`;
