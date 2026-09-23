import { z } from "zod";
import { PromptClassSchema } from "./harness.js";

export const ConsultOutcomeSchema = z.enum(["used", "skipped"]);
export type ConsultOutcome = z.infer<typeof ConsultOutcomeSchema>;

export const PromptClassEventSchema = z.object({
  type: z.literal("prompt_class"),
  ts: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),
  class: PromptClassSchema,
  promptExcerpt: z.string().default(""),
});
export type PromptClassEvent = z.infer<typeof PromptClassEventSchema>;

export const ConsultEventSchema = z.object({
  type: z.literal("consult"),
  ts: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),
  seatId: z.string(),
  outcome: ConsultOutcomeSchema,
  reason: z.string().optional(),
});
export type ConsultEvent = z.infer<typeof ConsultEventSchema>;

export const JevSeatOutcomeSchema = z.enum(["spawn", "skip"]);
export type JevSeatOutcome = z.infer<typeof JevSeatOutcomeSchema>;

export const JevSeatDecisionSchema = z.object({
  seatId: z.string(),
  p: z.number(),
  outcome: JevSeatOutcomeSchema,
  reason: z.string().optional(),
});
export type JevSeatDecision = z.infer<typeof JevSeatDecisionSchema>;

export const JevDecisionEventSchema = z.object({
  type: z.literal("jev_decision"),
  ts: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),
  class: PromptClassSchema.optional(),
  classConfidence: z.number().optional(),
  seats: z.array(JevSeatDecisionSchema).default([]),
  model: z.string().optional(),
  latencyMs: z.number().optional(),
  fallback: z.boolean().default(false),
});
export type JevDecisionEvent = z.infer<typeof JevDecisionEventSchema>;

export const ConsultOverrideEventSchema = z.object({
  type: z.literal("consult_override"),
  ts: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),
  seatId: z.string(),
  from: ConsultOutcomeSchema,
  to: ConsultOutcomeSchema,
  source: z.literal("trailer"),
});
export type ConsultOverrideEvent = z.infer<typeof ConsultOverrideEventSchema>;

export const SpawnEventSchema = z.object({
  type: z.literal("spawn"),
  ts: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),
  kind: z.enum(["roster", "ghost"]),
  name: z.string(),
});
export type SpawnEvent = z.infer<typeof SpawnEventSchema>;

export const SkipFeedbackEventSchema = z.object({
  type: z.literal("skip_feedback"),
  ts: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),
  seatId: z.string(),
  markedWrong: z.boolean(),
});
export type SkipFeedbackEvent = z.infer<typeof SkipFeedbackEventSchema>;

export const ReminderEventSchema = z.object({
  type: z.literal("reminder"),
  ts: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),
  seatId: z.string(),
  concern: z.string(),
});
export type ReminderEvent = z.infer<typeof ReminderEventSchema>;

export const ProtocolMissEventSchema = z.object({
  type: z.literal("protocol_miss"),
  ts: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),
});
export type ProtocolMissEvent = z.infer<typeof ProtocolMissEventSchema>;

export const RunEventSchema = z.discriminatedUnion("type", [
  PromptClassEventSchema,
  ConsultEventSchema,
  SpawnEventSchema,
  SkipFeedbackEventSchema,
  ReminderEventSchema,
  ProtocolMissEventSchema,
  JevDecisionEventSchema,
  ConsultOverrideEventSchema,
]);
export type RunEvent = z.infer<typeof RunEventSchema>;

export function parseRunLine(line: string): RunEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    const result = RunEventSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function parseRunsJsonl(text: string): RunEvent[] {
  return text
    .split(/\r?\n/)
    .map(parseRunLine)
    .filter((e): e is RunEvent => e !== null);
}

export function serializeRunEvent(event: RunEvent): string {
  return JSON.stringify(event);
}

export function excerptPrompt(prompt: string, max = 200): string {
  return prompt.replace(/\s+/g, " ").trim().slice(0, max);
}

const SMALLTALK_RE =
  /^(hi|hey|hello|thanks|thank you|thx|ok|okay|yo|good morning|good night|how are you)\b/i;

export function heuristicPromptClass(prompt: string): "work" | "smalltalk" {
  const trimmed = prompt.trim();
  if (trimmed.length < 24 && SMALLTALK_RE.test(trimmed)) return "smalltalk";
  return "work";
}

export const UI_INTENT_RE =
  /\b(tsx|jsx|css|html|ui|ux|component|button|page|layout|form|modal|nav|header|footer|style|frontend|accessibility|a11y)\b/i;

export const I18N_INTENT_RE =
  /\b(copy|i18n|l10n|locale|translation|translate|french|fr\b|spanish|deutsch|string(?:s)?)\b/i;

export function promptIntents(prompt: string): string[] {
  const intents: string[] = [];
  if (UI_INTENT_RE.test(prompt)) intents.push("a11y");
  if (I18N_INTENT_RE.test(prompt)) intents.push("i18n");
  return intents;
}
