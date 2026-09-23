import { z } from "zod";

export const CATALOG_VERSION = "1.1.0";
export const HARNESS_VERSION = 1 as const;

export const WeightSchema = z.enum(["consider", "stronglyConsider"]);
export type Weight = z.infer<typeof WeightSchema>;

export const PromptModeSchema = z.enum(["template", "fork"]);
export type PromptMode = z.infer<typeof PromptModeSchema>;

export const ChipKindSchema = z.enum(["job", "function", "metadata"]);
export type ChipKind = z.infer<typeof ChipKindSchema>;

export const OccupationSchema = z.enum(["frontend", "engineering", "other"]);
export type Occupation = z.infer<typeof OccupationSchema>;

export const HealthStatusSchema = z.enum([
  "draft",
  "unproven",
  "working",
  "decorative",
  "gaps",
]);
export type HealthStatus = z.infer<typeof HealthStatusSchema>;

export const PromptClassSchema = z.enum(["work", "smalltalk"]);
export type PromptClass = z.infer<typeof PromptClassSchema>;

export const ManagerBriefSchema = z.object({
  done: z.string().default(""),
  decideVsDelegate: z.string().default(""),
  conflictPolicy: z.string().default(""),
  voice: z.string().default(""),
  nonNegotiables: z.array(z.string()).default([]),
});
export type ManagerBrief = z.infer<typeof ManagerBriefSchema>;

export const ManagerSchema = z.object({
  title: z.string().default(""),
  prompt: z.string().default(""),
  brief: ManagerBriefSchema.default({}),
  interviewCompletedAt: z.string().datetime().optional(),
});
export type Manager = z.infer<typeof ManagerSchema>;

export const SeatSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  jobChip: z.string().min(1),
  functionChips: z.array(z.string()).default([]),
  metadataChips: z.array(z.string()).default([]),
  whenToConsider: z.string().min(1),
  weight: WeightSchema.default("consider"),
  tools: z.array(z.string()).default([]),
  promptMode: PromptModeSchema.default("template"),
  promptBody: z.string().optional(),
});
export type Seat = z.infer<typeof SeatSchema>;

export const PermissionsSchema = z.object({
  canTouch: z.array(z.string()).default([]),
});
export type Permissions = z.infer<typeof PermissionsSchema>;

/**
 * Optional roster decider. Off by default so v1 "no auth, local folder" keeps working
 * without a cloud key. When enabled, the compiled hooks POST a System One server —
 * open-source jeff/OpenJev on localhost:8000 by default, or TypeSafe if
 * TYPESAFE_API_KEY is set. `endpoint` and `model` pin the target; JEV_ENDPOINT /
 * TYPESAFE_BASE_URL / JEV_MODEL override at runtime. Floors set how sure the
 * model must be that a seat matches before it can spawn. There is no numeric
 * spawn cap: Jev then decides whether that seat's token cost is worth the risk
 * of poor work if they sit the prompt out.
 */
export const JevConfigSchema = z.object({
  enabled: z.boolean().default(false),
  considerFloor: z.number().min(0).max(1).default(0.55),
  stronglyConsiderFloor: z.number().min(0).max(1).default(0.35),
  endpoint: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
});
export type JevConfig = z.infer<typeof JevConfigSchema>;

export const DoneItemSchema = z.object({
  id: z.string(),
  chipId: z.string(),
  label: z.string(),
  configured: z.boolean().default(false),
});
export type DoneItem = z.infer<typeof DoneItemSchema>;

export const ProjectSchema = z.object({
  occupation: OccupationSchema.optional(),
  stack: z.string().optional(),
  summary: z.string().optional(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const HarnessSchema = z.object({
  version: z.literal(HARNESS_VERSION).default(HARNESS_VERSION),
  catalogVersion: z.string().default(CATALOG_VERSION),
  project: ProjectSchema.default({}),
  manager: ManagerSchema.default({}),
  seats: z.array(SeatSchema).default([]),
  permissions: PermissionsSchema.default({}),
  jev: JevConfigSchema.default({}),
  done: z.array(DoneItemSchema).default([]),
  baselineAt: z.string().datetime().optional(),
  seatsActivatedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Harness = z.infer<typeof HarnessSchema>;

export const ChipSchema = z.object({
  id: z.string(),
  kind: ChipKindSchema,
  name: z.string(),
  group: z.string().default("General"),
  description: z.string(),
  whenToConsider: z.string(),
  promptTemplate: z.string(),
  tools: z.array(z.string()).default([]),
  toolRequired: z.boolean().default(false),
  goldPath: z.boolean().default(false),
  flagForYou: z.boolean().default(false),
  occupations: z.array(OccupationSchema).default([]),
  coverageIntents: z.array(z.string()).default([]),
});
export type Chip = z.infer<typeof ChipSchema>;

export function emptyHarness(now = new Date().toISOString()): Harness {
  return HarnessSchema.parse({
    version: HARNESS_VERSION,
    catalogVersion: CATALOG_VERSION,
    createdAt: now,
    updatedAt: now,
    baselineAt: now,
    manager: {
      title: "",
      prompt: "",
      brief: {
        done: "",
        decideVsDelegate: "",
        conflictPolicy: "",
        voice: "",
        nonNegotiables: [],
      },
    },
    seats: [],
    permissions: { canTouch: [] },
    done: [],
    project: {},
  });
}

export function parseHarness(input: unknown): Harness {
  return HarnessSchema.parse(input);
}

/** Job besides the table role. "Team lead" is the seat, not a second title. */
export function distinctManagerTitle(title: string | undefined): string {
  const t = (title ?? "").trim();
  if (!t) return "";
  if (t.toLowerCase() === "team lead") return "";
  return t;
}

export function managerPersonaText(manager: Manager): string {
  const { brief } = manager;
  return [
    distinctManagerTitle(manager.title),
    manager.prompt,
    brief.done,
    brief.decideVsDelegate,
    brief.conflictPolicy,
    brief.voice,
    ...brief.nonNegotiables,
  ]
    .join(" ")
    .trim();
}

export function managerBriefIsFilled(manager: Manager): boolean {
  if (manager.prompt?.trim()) return true;
  const title = distinctManagerTitle(manager.title);
  if (!title) return false;
  return managerPersonaText(manager).length > title.length;
}

/** Coworker chairs that fit around the table. Overflow sits on the bench. */
export const TABLE_SEAT_CAPACITY = 6;

export function seatedSeats(harness: Harness): Seat[] {
  return harness.seats;
}

export function tableSeats(harness: Harness): Seat[] {
  return harness.seats.slice(0, TABLE_SEAT_CAPACITY);
}

export function benchSeats(harness: Harness): Seat[] {
  return harness.seats.slice(TABLE_SEAT_CAPACITY);
}

export function seatChipIds(seat: Seat): string[] {
  return [seat.jobChip, ...seat.functionChips, ...seat.metadataChips];
}

export function harnessLooksFrontend(harness: Harness): boolean {
  if (harness.project.occupation === "frontend") return true;
  const stack = (harness.project.stack ?? "").toLowerCase();
  if (/\b(react|css|html|tsx|frontend|ui)\b/.test(stack)) return true;
  return harness.seats.some((s) => s.jobChip === "designer");
}

export function harnessHasChip(harness: Harness, chipId: string): boolean {
  return harness.seats.some((s) => seatChipIds(s).includes(chipId));
}

export const TABLE_BLOCK_BEGIN = "<!-- BEGIN TABLE GENERATED — do not edit by hand. Source: .table/harness.json -->";
export const TABLE_BLOCK_END = "<!-- END TABLE GENERATED -->";
export const TABLE_CONSULT_BEGIN = "<!--table:consult";
export const TABLE_CONSULT_END = "-->";
