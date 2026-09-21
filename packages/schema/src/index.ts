export {
  CATALOG_VERSION,
  HARNESS_VERSION,
  PlacementSchema,
  WeightSchema,
  PromptModeSchema,
  ChipKindSchema,
  OccupationSchema,
  HealthStatusSchema,
  PromptClassSchema,
  ManagerBriefSchema,
  ManagerSchema,
  SeatSchema,
  PermissionsSchema,
  DoneItemSchema,
  ProjectSchema,
  HarnessSchema,
  ChipSchema,
  emptyHarness,
  parseHarness,
  managerBriefIsFilled,
  seatedSeats,
  benchSeats,
  seatChipIds,
  harnessLooksFrontend,
  harnessHasChip,
  TABLE_BLOCK_BEGIN,
  TABLE_BLOCK_END,
  TABLE_CONSULT_BEGIN,
  TABLE_CONSULT_END,
} from "./harness.js";
export type {
  Placement,
  Weight,
  PromptMode,
  ChipKind,
  Occupation,
  HealthStatus,
  PromptClass,
  ManagerBrief,
  Manager,
  Seat,
  Permissions,
  DoneItem,
  Project,
  Harness,
  Chip,
} from "./harness.js";

export {
  ConsultOutcomeSchema,
  PromptClassEventSchema,
  ConsultEventSchema,
  SpawnEventSchema,
  SkipFeedbackEventSchema,
  ReminderEventSchema,
  ProtocolMissEventSchema,
  RunEventSchema,
  parseRunLine,
  parseRunsJsonl,
  serializeRunEvent,
  excerptPrompt,
  heuristicPromptClass,
  UI_INTENT_RE,
  I18N_INTENT_RE,
  promptIntents,
} from "./runs.js";
export type {
  ConsultOutcome,
  PromptClassEvent,
  ConsultEvent,
  SpawnEvent,
  SkipFeedbackEvent,
  ReminderEvent,
  ProtocolMissEvent,
  RunEvent,
} from "./runs.js";

export { extractTrailer, parseConsultTrailer, LOCKED_PROTOCOL_RULES } from "./protocol.js";
export type { ConsultLine, ParsedTrailer } from "./protocol.js";

export { computeHealth, toolRequiredMissing } from "./health.js";
export type { ProtocolFiles, HealthReason, HealthReport } from "./health.js";

export { computeResults, computeSessionLighting, detectReminders } from "./analytics.js";
export type { SeatStats, CoverageSlice, ResultsReport, SessionLighting } from "./analytics.js";
