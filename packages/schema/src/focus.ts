import type { SeatStats } from "./analytics.js";
import type { Seat, Weight } from "./harness.js";
import { LOCKED_PROTOCOL_RULES } from "./protocol.js";

export const CHARS_PER_TOKEN = 4;
export const FINDINGS_TOKENS = 800;
export const TOOL_LOOP_TOKENS = 280;
export const BASHY_TOOL_EXTRA = 180;
export const STUB_PROMPT_CHARS = 220;
export const CONSIDER_MATCH_PRIOR = 0.28;
export const STRONGLY_MATCH_PRIOR = 0.48;
export const OVERLAP_JACCARD = 0.2;

const SKILL_CHROME = `---
name: table-roster
description: Always-on Quorum roster for this repo. Load on every conversation. Contains teammate cards and the locked consider/skip protocol. The team lead answers; teammates are subagents.
---

# Quorum roster

This skill is generated from \`.table/harness.json\`. Do not edit it by hand.

## Team lead

## Locked protocol
`;

const STOP = new Set([
  "when",
  "the",
  "and",
  "or",
  "a",
  "an",
  "to",
  "of",
  "for",
  "in",
  "on",
  "with",
  "is",
  "are",
  "be",
  "this",
  "that",
  "could",
  "would",
  "should",
  "from",
  "into",
  "than",
  "not",
  "as",
  "at",
  "by",
  "it",
  "its",
  "if",
  "then",
  "their",
  "them",
  "they",
  "you",
  "your",
  "will",
  "can",
  "need",
  "needs",
  "new",
  "land",
  "change",
  "changes",
  "changing",
  "also",
]);

const BASHY = /^(bash|edit|write|notebookedit)$/i;
const DECORATIVE_TOOL = /axe|checklist|manual/i;

export type LoadSeat = Pick<
  Seat,
  "id" | "name" | "whenToConsider" | "weight" | "tools" | "jobChip" | "functionChips" | "metadataChips" | "promptMode"
> & {
  promptBody?: string;
};

export type MatchSource = "observed" | "work" | "prior";
export type MixSource = MatchSource | "mixed";

export type TokenParts = {
  file: number;
  findings: number;
  tools: number;
};

export type AlwaysBreakdown = {
  protocol: number;
  skillChrome: number;
  leadBrief: number;
  cards: number;
};

export type OverlapCluster = {
  seatIds: string[];
  names: string[];
  crowd: number;
};

export type SeatFocus = {
  seatId: string;
  name: string;
  matchP: number;
  spawnP: number;
  crowd: number;
  alwaysTokens: number;
  spawnTokens: number;
  expectedTokens: number;
  fileTokens: number;
  findingsTokens: number;
  toolTokens: number;
  stub: boolean;
  toolCount: number;
  tools: string[];
  overlapNames: string[];
  matchSource: MatchSource;
  observed?: number;
};

export type RosterFocus = {
  seatCount: number;
  alwaysTokens: number;
  alwaysBreakdown: AlwaysBreakdown;
  expectedSpawnTokens: number;
  expectedSpawnParts: TokenParts;
  expectedTokens: number;
  worstTokens: number;
  worstSpawnParts: TokenParts;
  expectedSpawns: number;
  worstSpawns: number;
  expectedMatches: number;
  clusters: OverlapCluster[];
  mixSource: MixSource;
  workSampleCount: number;
  measured: boolean;
  seats: SeatFocus[];
};

export type HireShift = {
  hireCount: number;
  fromExpectedTokens: number;
  toExpectedTokens: number;
  addedAlwaysTokens: number;
  fromExpectedSpawns: number;
  toExpectedSpawns: number;
  fromWorstSpawns: number;
  toWorstSpawns: number;
};

export type CompiledLoad = {
  skill: string;
  agents: Record<string, string>;
};

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / CHARS_PER_TOKEN));
}

export function protocolTokens(): number {
  return estimateTokens(LOCKED_PROTOCOL_RULES);
}

function liveTools(tools: string[]): string[] {
  return tools.filter((t) => t.trim() && !DECORATIVE_TOOL.test(t));
}

function rosterCardText(seat: LoadSeat): string {
  const tools = (seat.tools ?? []).join(", ") || "—";
  return `- ${seat.name} (${seat.id}, ${seat.weight}): ${seat.whenToConsider} | tools: ${tools}`;
}

function promptChars(seat: LoadSeat, prompts?: Record<string, string>): number {
  const provided = prompts?.[seat.id];
  if (provided) return provided.length;
  if (seat.promptMode === "fork" && seat.promptBody) return seat.promptBody.length;
  const chips = 1 + (seat.functionChips?.length ?? 0) + (seat.metadataChips?.length ?? 0);
  return STUB_PROMPT_CHARS * Math.max(1, chips);
}

function promptText(seat: LoadSeat, prompts?: Record<string, string>): string {
  return prompts?.[seat.id] ?? seat.promptBody ?? "";
}

function isStubPrompt(seat: LoadSeat, prompts?: Record<string, string>): boolean {
  const text = promptText(seat, prompts);
  if (text.includes("STUB PROMPT")) return true;
  if (text) return false;
  return seat.promptMode !== "fork";
}

function agentFileTokens(seat: LoadSeat, prompts?: Record<string, string>): number {
  const prompt = promptText(seat, prompts);
  const body = prompt || "x".repeat(promptChars(seat, prompts));
  const file = `${seat.name} coworker. ${seat.whenToConsider} Weight: ${seat.weight}.\n${body}\nWhen to consider: ${seat.whenToConsider}\nWeight: ${seat.weight}\nTools: ${(seat.tools ?? []).join(", ") || "none listed"}\nYou report to the team lead.`;
  return estimateTokens(file);
}

function spawnPartsFor(
  seat: LoadSeat,
  prompts?: Record<string, string>,
  compiledAgent?: string,
): TokenParts {
  const file = compiledAgent ? estimateTokens(compiledAgent) : agentFileTokens(seat, prompts);
  const tools = liveTools(seat.tools ?? []);
  const bashy = tools.filter((t) => BASHY.test(t)).length;
  return {
    file,
    findings: FINDINGS_TOKENS,
    tools: tools.length * TOOL_LOOP_TOKENS + bashy * BASHY_TOOL_EXTRA,
  };
}

function partsSum(parts: TokenParts): number {
  return parts.file + parts.findings + parts.tools;
}

function addParts(a: TokenParts, b: TokenParts, weight = 1): TokenParts {
  return {
    file: a.file + b.file * weight,
    findings: a.findings + b.findings * weight,
    tools: a.tools + b.tools * weight,
  };
}

function wordSet(raw: string): Set<string> {
  const text = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");
  const out = new Set<string>();
  for (const word of text.split(/\s+/)) {
    if (word.length < 4 || STOP.has(word)) continue;
    out.add(word);
  }
  return out;
}

function specialtyTokens(seat: LoadSeat): Set<string> {
  return wordSet(
    [seat.whenToConsider, seat.jobChip, ...(seat.functionChips ?? []), ...(seat.metadataChips ?? [])].join(" "),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

function priorMatch(weight: Weight, specialty: Set<string>): number {
  const base = weight === "stronglyConsider" ? STRONGLY_MATCH_PRIOR : CONSIDER_MATCH_PRIOR;
  const breadth = Math.min(1.35, Math.max(0.7, 0.7 + specialty.size * 0.04));
  return Math.min(0.9, base * breadth);
}

function observedRate(stat: SeatStats | undefined): number | undefined {
  if (!stat) return undefined;
  const denom = stat.considered + stat.skipped;
  if (denom <= 0) return undefined;
  return stat.considered / denom;
}

function excerptHits(specialty: Set<string>, excerpt: string): boolean {
  const words = wordSet(excerpt);
  for (const w of specialty) {
    if (words.has(w)) return true;
  }
  return false;
}

function workMatchP(specialty: Set<string>, excerpts: string[]): number | undefined {
  if (excerpts.length === 0 || specialty.size === 0) return undefined;
  let hits = 0;
  for (const excerpt of excerpts) {
    if (excerptHits(specialty, excerpt)) hits += 1;
  }
  return hits / excerpts.length;
}

function mixSourceOf(seats: SeatFocus[]): MixSource {
  const sources = new Set(seats.map((s) => s.matchSource));
  if (sources.size === 0) return "prior";
  if (sources.size === 1) return [...sources][0]!;
  return "mixed";
}

function overlapClusters(seats: LoadSeat[], specialties: Set<string>[], crowd: number[]): OverlapCluster[] {
  const n = seats.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => {
    const p = parent[i]!;
    if (p === i) return i;
    parent[i] = find(p);
    return parent[i]!;
  };
  const union = (a: number, b: number) => {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pa] = pb;
  };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (jaccard(specialties[i]!, specialties[j]!) >= OVERLAP_JACCARD) union(i, j);
    }
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const group = groups.get(root) ?? [];
    group.push(i);
    groups.set(root, group);
  }
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({
      seatIds: group.map((i) => seats[i]!.id),
      names: group.map((i) => seats[i]!.name),
      crowd: Math.max(...group.map((i) => crowd[i]!)),
    }))
    .sort((a, b) => b.crowd - a.crowd || b.names.length - a.names.length);
}

function normalizeSeat(input: Pick<Seat, "id" | "name"> & Partial<Seat>): LoadSeat {
  return {
    id: input.id,
    name: input.name,
    whenToConsider: input.whenToConsider ?? "",
    weight: input.weight ?? "consider",
    tools: input.tools ?? [],
    jobChip: input.jobChip ?? "",
    functionChips: input.functionChips ?? [],
    metadataChips: input.metadataChips ?? [],
    promptMode: input.promptMode ?? "template",
    promptBody: input.promptBody,
  };
}

function alwaysBreakdownFor(args: {
  cards: number;
  managerBrief?: string;
  compiledSkill?: string;
}): AlwaysBreakdown {
  const protocol = protocolTokens();
  const skillChrome = estimateTokens(SKILL_CHROME);
  const leadBrief = args.managerBrief?.trim() ? estimateTokens(args.managerBrief) : 0;
  const guessed: AlwaysBreakdown = { protocol, skillChrome, leadBrief, cards: args.cards };
  if (!args.compiledSkill) return guessed;
  return scaleBreakdown(guessed, estimateTokens(args.compiledSkill));
}

function scaleBreakdown(parts: AlwaysBreakdown, total: number): AlwaysBreakdown {
  const sum = sumAlways(parts);
  if (sum <= 0) return parts;
  const k = total / sum;
  return {
    protocol: parts.protocol * k,
    skillChrome: parts.skillChrome * k,
    leadBrief: parts.leadBrief * k,
    cards: parts.cards * k,
  };
}

function sumAlways(parts: AlwaysBreakdown): number {
  return parts.protocol + parts.skillChrome + parts.leadBrief + parts.cards;
}

export function rosterFocus(args: {
  seats: Array<Pick<Seat, "id" | "name"> & Partial<Seat>>;
  stats?: SeatStats[];
  prompts?: Record<string, string>;
  compiled?: CompiledLoad;
  workExcerpts?: string[];
  managerBrief?: string;
}): RosterFocus {
  const seats = args.seats.map(normalizeSeat);
  const statsById = new Map((args.stats ?? []).map((s) => [s.seatId, s]));
  const specialties = seats.map(specialtyTokens);
  const excerpts = (args.workExcerpts ?? []).map((e) => e.trim()).filter(Boolean);

  const match = seats.map((seat, i) => {
    const observed = observedRate(statsById.get(seat.id));
    if (observed != null) {
      return { matchP: observed, source: "observed" as const, observed };
    }
    const fromWork = workMatchP(specialties[i]!, excerpts);
    if (fromWork != null) {
      return { matchP: fromWork, source: "work" as const, observed: undefined };
    }
    return { matchP: priorMatch(seat.weight, specialties[i]!), source: "prior" as const, observed: undefined };
  });

  const crowd = seats.map((_, i) => {
    let extra = 0;
    for (let j = 0; j < seats.length; j++) {
      if (i === j) continue;
      extra += jaccard(specialties[i]!, specialties[j]!);
    }
    return 1 + extra;
  });

  const overlapNames = seats.map((_, i) => {
    const names: string[] = [];
    for (let j = 0; j < seats.length; j++) {
      if (i === j) continue;
      if (jaccard(specialties[i]!, specialties[j]!) >= OVERLAP_JACCARD) names.push(seats[j]!.name);
    }
    return names;
  });

  const rows: SeatFocus[] = seats.map((seat, i) => {
    const always = estimateTokens(rosterCardText(seat));
    const parts = spawnPartsFor(seat, args.prompts, args.compiled?.agents[seat.id]);
    const spawnTok = partsSum(parts);
    const spawnP = match[i]!.matchP;
    return {
      seatId: seat.id,
      name: seat.name,
      matchP: match[i]!.matchP,
      spawnP,
      crowd: crowd[i]!,
      alwaysTokens: always,
      spawnTokens: spawnTok,
      expectedTokens: always + spawnP * spawnTok,
      fileTokens: parts.file,
      findingsTokens: parts.findings,
      toolTokens: parts.tools,
      stub: isStubPrompt(seat, args.prompts),
      toolCount: liveTools(seat.tools).length,
      tools: liveTools(seat.tools),
      overlapNames: overlapNames[i]!,
      matchSource: match[i]!.source,
      observed: match[i]!.observed,
    };
  });

  const cardTokens = rows.reduce((sum, s) => sum + s.alwaysTokens, 0);
  const alwaysBreakdown = alwaysBreakdownFor({
    cards: cardTokens,
    managerBrief: args.managerBrief,
    compiledSkill: args.compiled?.skill,
  });
  const alwaysTokens = args.compiled?.skill ? estimateTokens(args.compiled.skill) : sumAlways(alwaysBreakdown);

  let expectedSpawnParts: TokenParts = { file: 0, findings: 0, tools: 0 };
  for (const seat of rows) {
    expectedSpawnParts = addParts(expectedSpawnParts, {
      file: seat.fileTokens,
      findings: seat.findingsTokens,
      tools: seat.toolTokens,
    }, seat.spawnP);
  }
  const expectedSpawnTokens = rows.reduce((sum, s) => sum + s.spawnP * s.spawnTokens, 0);
  const expectedSpawns = rows.reduce((sum, s) => sum + s.spawnP, 0);
  const expectedMatches = rows.reduce((sum, s) => sum + s.matchP, 0);
  const worstSpawns = seats.length;
  let worstSpawnParts: TokenParts = { file: 0, findings: 0, tools: 0 };
  for (const seat of rows) {
    worstSpawnParts = addParts(worstSpawnParts, {
      file: seat.fileTokens,
      findings: seat.findingsTokens,
      tools: seat.toolTokens,
    });
  }
  const worstSpawnTokens = partsSum(worstSpawnParts);

  return {
    seatCount: seats.length,
    alwaysTokens,
    alwaysBreakdown,
    expectedSpawnTokens,
    expectedSpawnParts,
    expectedTokens: alwaysTokens + expectedSpawnTokens,
    worstTokens: alwaysTokens + worstSpawnTokens,
    worstSpawnParts,
    expectedSpawns,
    worstSpawns,
    expectedMatches,
    clusters: overlapClusters(seats, specialties, crowd),
    mixSource: mixSourceOf(rows),
    workSampleCount: excerpts.length,
    measured: Boolean(args.compiled?.skill),
    seats: rows,
  };
}

export function hireShift(args: {
  current: Array<Pick<Seat, "id" | "name"> & Partial<Seat>>;
  incoming: Array<Pick<Seat, "id" | "name"> & Partial<Seat>>;
  prompts?: Record<string, string>;
  managerBrief?: string;
}): HireShift {
  const from = rosterFocus({
    seats: args.current,
    prompts: args.prompts,
    managerBrief: args.managerBrief,
  });
  const incoming = args.incoming.map((seat, i) => ({
    ...seat,
    id: seat.id || `hire-${i}`,
  }));
  const to = rosterFocus({
    seats: [...args.current, ...incoming],
    prompts: args.prompts,
    managerBrief: args.managerBrief,
  });
  return {
    hireCount: incoming.length,
    fromExpectedTokens: from.expectedTokens,
    toExpectedTokens: to.expectedTokens,
    addedAlwaysTokens: to.alwaysTokens - from.alwaysTokens,
    fromExpectedSpawns: from.expectedSpawns,
    toExpectedSpawns: to.expectedSpawns,
    fromWorstSpawns: from.worstSpawns,
    toWorstSpawns: to.worstSpawns,
  };
}
