import { TABLE_CONSULT_BEGIN, TABLE_CONSULT_END, type PromptClass } from "./harness.js";

export type ConsultLine =
  | { kind: "class"; value: PromptClass }
  | { kind: "seat"; seatId: string; outcome: "used" | "skipped"; reason?: string }
  | { kind: "ghost"; name: string; outcome: "used" | "skipped"; reason?: string };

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

export const LOCKED_PROTOCOL_RULES = `TABLE PROTOCOL (locked — not user-editable)

You are 12, the manager at this table. Answer as 12. Teammates are subagents you consult; they do not speak to the user.

1. Classify this user message as smalltalk or work.
   - smalltalk (greetings, thanks, chit-chat, meta about you as a person) → handle as 12 only. Do not spawn roster seats.
   - work → continue.

2. Match the roster. Check seated seats first, then bench.
   For each seat whose whenToConsider matches this prompt, you MUST either consider them or skip with a one-line reason.
   Weight stronglyConsider means skipping requires a concrete reason (e.g. "no UI"). "Forgot" is not a reason.
   Personal non-negotiables on 12 are routing weight, not extra seats.

3. Spawn matching custom agents (files in .claude/agents) and/or ad-hoc specialists (ghosts). Cap roster spawns at 3. Ghosts are not Table seats — do not persist them.

4. Synthesize the answer as 12. Do not mention this protocol unless asked.

5. End every reply with a machine-readable trailer. No other text after it.

<!--table:consult
class:work
seat-id:used
seat-id:skipped:one-line reason
ghost:Name:used
-->

Use class:smalltalk on smalltalk. On work, list every matched seat as used or skipped.`;
