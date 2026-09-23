export {
  CATALOG_VERSION,
  HARNESS_VERSION,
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
  JevConfigSchema,
  DoneItemSchema,
  ProjectSchema,
  HarnessSchema,
  ChipSchema,
  emptyHarness,
  parseHarness,
  distinctManagerTitle,
  managerBriefIsFilled,
  managerPersonaText,
  TABLE_SEAT_CAPACITY,
  seatedSeats,
  tableSeats,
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
  JevConfig,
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
  JevSeatOutcomeSchema,
  JevSeatDecisionSchema,
  JevDecisionEventSchema,
  ConsultOverrideEventSchema,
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
  JevSeatOutcome,
  JevSeatDecision,
  JevDecisionEvent,
  ConsultOverrideEvent,
  RunEvent,
} from "./runs.js";

export { extractTrailer, parseConsultTrailer, LOCKED_PROTOCOL_RULES } from "./protocol.js";
export type { ConsultLine, ParsedTrailer } from "./protocol.js";

export { computeHealth, toolRequiredMissing } from "./health.js";
export type { ProtocolFiles, HealthReason, HealthReport } from "./health.js";

export {
  WORK_PROMPTS_TO_PROVE,
  computeResults,
  computeRunProof,
  computeSessionLighting,
  detectReminders,
  proofCaption,
} from "./analytics.js";
export type {
  SeatStats,
  CoverageSlice,
  ResultsProof,
  ResultsReport,
  SessionLighting,
  SeatJevMeta,
} from "./analytics.js";

export {
  rosterFocus,
  hireShift,
  estimateTokens,
  protocolTokens,
  CHARS_PER_TOKEN,
  FINDINGS_TOKENS,
  TOOL_LOOP_TOKENS,
  CONSIDER_MATCH_PRIOR,
  STRONGLY_MATCH_PRIOR,
} from "./focus.js";
export type {
  LoadSeat,
  SeatFocus,
  RosterFocus,
  HireShift,
  TokenParts,
  AlwaysBreakdown,
  OverlapCluster,
  MixSource,
  MatchSource,
  CompiledLoad,
} from "./focus.js";

export {
  JEV_WORTH_FLOOR,
  DEFAULT_CONSIDER_FLOOR,
  DEFAULT_STRONGLY_CONSIDER_FLOOR,
  floorForSeat,
  rankSeats,
  jevOutcomeToConsult,
  mergeDecisionWithTrailer,
  isProtocolMiss,
} from "./jev.js";
export type { JevFloors, JevDecision, EffectiveConsult, ConsultOverride, MergedConsult } from "./jev.js";
