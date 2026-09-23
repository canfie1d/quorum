import { LOCKED_PROTOCOL_RULES } from "@table/schema";

/** Self-contained hook scripts written into the user's repo. No @table/* imports. */

const LOCKED_PROTOCOL_JS = JSON.stringify(LOCKED_PROTOCOL_RULES);

export const TABLE_LIB_MJS = `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

export const CONSULT_BEGIN = "<!--table:consult";
export const CONSULT_END = "-->";

export function findTableRoot(start) {
  let dir = path.resolve(start || process.cwd());
  for (let i = 0; i < 20; i++) {
    if (fs.existsSync(path.join(dir, ".table", "harness.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function loadHarness(root) {
  const file = path.join(root, ".table", "harness.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function readStdin() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => chunks.push(c));
    process.stdin.on("end", () => {
      const raw = chunks.join("").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    process.stdin.on("error", reject);
  });
}

export function writeJson(obj) {
  process.stdout.write(JSON.stringify(obj));
}

export function excerpt(text, max = 200) {
  return String(text || "").replace(/\\s+/g, " ").trim().slice(0, max);
}

const SMALLTALK_RE = /^(hi|hey|hello|thanks|thank you|thx|ok|okay|yo|good morning|good night|how are you)\\b/i;

export function heuristicClass(prompt) {
  const trimmed = String(prompt || "").trim();
  if (trimmed.length < 24 && SMALLTALK_RE.test(trimmed)) return "smalltalk";
  return "work";
}

export const JEV_WORTH_FLOOR = 0.5;
const CHARS_PER_TOKEN = 4;
const FINDINGS_TOKENS = 800;
const TOOL_LOOP_TOKENS = 280;
const BASHY_TOOL_EXTRA = 180;
const STUB_PROMPT_CHARS = 220;

export function floorForSeat(seat, floors) {
  return seat.weight === "stronglyConsider" ? floors.stronglyConsiderFloor : floors.considerFloor;
}

/** Rough run cost so Jev can weigh tokens. Mirrors spawnPartsFor in packages/schema/src/focus.ts. */
export function estimateSpawnTokens(seat) {
  const tools = (seat.tools || []).filter((t) => String(t).trim() && !/axe|checklist|manual/i.test(t));
  const bashy = tools.filter((t) => /^(bash|edit|write|notebookedit)$/i.test(t)).length;
  const prompt = seat.promptBody || "";
  let chars = prompt.length;
  if (!chars) {
    const chips = 1 + (seat.functionChips || []).length + (seat.metadataChips || []).length;
    chars = seat.promptMode === "fork" && seat.promptBody ? seat.promptBody.length : STUB_PROMPT_CHARS * Math.max(1, chips);
  }
  const body = prompt || "x".repeat(chars);
  const fileText =
    (seat.name || "") +
    " coworker. " +
    (seat.whenToConsider || "") +
    " Weight: " +
    (seat.weight || "") +
    ".\\n" +
    body +
    "\\nWhen to consider: " +
    (seat.whenToConsider || "") +
    "\\nWeight: " +
    (seat.weight || "") +
    "\\nTools: " +
    ((seat.tools || []).join(", ") || "none listed") +
    "\\nYou report to the team lead.";
  const file = Math.max(1, Math.ceil(fileText.length / CHARS_PER_TOKEN));
  return file + FINDINGS_TOKENS + tools.length * TOOL_LOOP_TOKENS + bashy * BASHY_TOOL_EXTRA;
}

function worthWeightNote(seat) {
  if (seat.weight === "stronglyConsider") {
    return "Weight is stronglyConsider: leaving them out is more likely to produce poor work, so a higher token cost can still be worth it.";
  }
  return "Weight is consider: spawn only when their absence would materially worsen the work.";
}

/**
 * Decide each seated coworker. Mirrors packages/schema/src/jev.ts.
 * No numeric spawn cap: a match spawns when its worth answer clears JEV_WORTH_FLOOR.
 * A missing worth answer does not invent a cap.
 */
export function rankSeats(seats, probabilities, floors, worth) {
  const worthBySeat = worth || {};
  return seats.map((seat) => {
    const p = probabilities[seat.id] || 0;
    if (p < floorForSeat(seat, floors)) {
      return { seatId: seat.id, p, outcome: "skip", reason: "below match threshold" };
    }
    const worthP = worthBySeat[seat.id];
    if (typeof worthP === "number" && worthP < JEV_WORTH_FLOOR) {
      return { seatId: seat.id, p, outcome: "skip", reason: "not worth the tokens" };
    }
    return { seatId: seat.id, p, outcome: "spawn" };
  });
}

/**
 * Merge Jev's decision (if any) with the trailer the team lead wrote. A disagreeing
 * trailer line is an override and wins as the effective outcome; an omitted seat lets
 * Jev's call stand; with no decision at all this reproduces trailer-only matching.
 */
export function mergeDecisionWithTrailer(decision, trailerLines) {
  const trailerBySeat = new Map();
  for (const line of trailerLines || []) {
    if (line.kind === "seat") trailerBySeat.set(line.seatId, { outcome: line.outcome, reason: line.reason });
  }
  const effective = [];
  const overrides = [];
  const seen = new Set();
  for (const seat of (decision && decision.seats) || []) {
    seen.add(seat.seatId);
    const jevOutcome = seat.outcome === "spawn" ? "used" : "skipped";
    const trailer = trailerBySeat.get(seat.seatId);
    if (trailer && trailer.outcome !== jevOutcome) {
      overrides.push({ seatId: seat.seatId, from: jevOutcome, to: trailer.outcome });
      effective.push({ seatId: seat.seatId, outcome: trailer.outcome, reason: trailer.reason, source: "trailer" });
    } else if (trailer) {
      effective.push({
        seatId: seat.seatId,
        outcome: trailer.outcome,
        reason: trailer.reason || seat.reason,
        source: "trailer",
      });
    } else {
      effective.push({ seatId: seat.seatId, outcome: jevOutcome, reason: seat.reason, source: "jev" });
    }
  }
  for (const [seatId, trailer] of trailerBySeat) {
    if (seen.has(seatId)) continue;
    effective.push({ seatId, outcome: trailer.outcome, reason: trailer.reason, source: "trailer" });
  }
  return { effective, overrides };
}

/** A protocol miss is skipping the whole consider/skip step, not letting a Jev call stand. */
export function isProtocolMiss(args) {
  if (args.promptClass !== "work") return false;
  if (args.hasTrailer) return false;
  if (args.hasDecision) return false;
  return true;
}

const DEFAULT_CLOUD_JEV_ENDPOINT = "https://api.typesafe.ai/v1/systemone";
const DEFAULT_LOCAL_JEV_ENDPOINT = "http://127.0.0.1:8000/v1/systemone";
const DEFAULT_JEV_MODEL = "jev-latest";
const JEV_CACHE_REL = [".table", "last-jev.json"];

export function joinSystemOneUrl(base) {
  const trimmed = String(base || "").trim().replace(/\\/$/, "");
  if (!trimmed) return "";
  return /\\/v1\\/systemone$/i.test(trimmed) ? trimmed : trimmed + "/v1/systemone";
}

export function resolveJevEndpoint(harness) {
  if (process.env.JEV_ENDPOINT) return joinSystemOneUrl(process.env.JEV_ENDPOINT);
  if (process.env.TYPESAFE_BASE_URL) return joinSystemOneUrl(process.env.TYPESAFE_BASE_URL);
  const fromHarness = harness && harness.jev && harness.jev.endpoint;
  if (fromHarness) return joinSystemOneUrl(fromHarness);
  if (process.env.TYPESAFE_API_KEY) return DEFAULT_CLOUD_JEV_ENDPOINT;
  return DEFAULT_LOCAL_JEV_ENDPOINT;
}

export function resolveJevModel(harness) {
  return process.env.JEV_MODEL || (harness && harness.jev && harness.jev.model) || DEFAULT_JEV_MODEL;
}

export function jevRequiresKey(endpoint) {
  try {
    const host = new URL(endpoint).hostname.toLowerCase();
    return host === "api.typesafe.ai" || host.endsWith(".typesafe.ai");
  } catch {
    return true;
  }
}

export function isLoopbackUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

export function writeJevCache(root, sessionId, decision) {
  const file = path.join(root, ...JEV_CACHE_REL);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ sessionId, ts: new Date().toISOString(), decision }));
}

export function readJevCache(root) {
  const file = path.join(root, ...JEV_CACHE_REL);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/**
 * Ask a System One server (open-source jeff/OpenJev, or TypeSafe Jev) to match every
 * seated coworker against this prompt: one Choice question for smalltalk vs work, one
 * Noul per seat asking whether whenToConsider matches. Returns null on any failure
 * (missing cloud key, timeout, bad response) so the caller falls back to the team lead
 * matching the roster from the injected cards, same as before Jev existed.
 */
export async function callJev(harness, prompt, opts) {
  const options = opts || {};
  const apiKey = process.env.TYPESAFE_API_KEY || process.env.JEV_API_KEY;
  const endpoint = resolveJevEndpoint(harness);
  const model = resolveJevModel(harness);
  const seats = harness.seats || [];
  if (!String(prompt || "").trim()) return null;
  if (jevRequiresKey(endpoint) && !apiKey) return null;
  const questions = {
    promptClass: {
      type: "choice",
      instructions: "Classify the latest user message as smalltalk or work.",
      criteria: {
        smalltalk: "Greetings, thanks, chit-chat, or meta talk about the assistant as a person.",
        work: "A request that requires doing or reviewing work in this repo.",
      },
    },
  };
  for (const seat of seats) {
    const tokens = estimateSpawnTokens(seat);
    questions["seat:" + seat.id] = {
      type: "noul",
      instructions: "Does this prompt match this coworker's whenToConsider criteria?",
      criteria: { true: seat.whenToConsider, false: "Not related to: " + seat.whenToConsider },
    };
    questions["worth:" + seat.id] = {
      type: "noul",
      instructions:
        "Is spawning this coworker worth the token cost, given the risk of poor work if they sit this prompt out? There is no numeric cap. Decide this seat on its own.",
      criteria: {
        true:
          "Worth the tokens. whenToConsider: " +
          seat.whenToConsider +
          ". A run costs about " +
          tokens +
          " tokens. " +
          worthWeightNote(seat),
        false:
          "Not worth the tokens. The prompt does not need this coworker, or it matches (" +
          seat.whenToConsider +
          ") but the work would still be sound without them and about " +
          tokens +
          " tokens is too much for the gain.",
      },
    };
  }
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || (isLoopbackUrl(endpoint) ? 5000 : 800);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const headers = { "Content-Type": "application/json" };
    if (apiKey) headers.Authorization = "Bearer " + apiKey;
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ model, state: String(prompt).slice(0, 4000), questions }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = await res.json();
    const latencyMs = Date.now() - started;
    const answers = body.answers || {};
    const classAnswer = answers.promptClass;
    const probabilities = {};
    const worth = {};
    for (const seat of seats) {
      const a = answers["seat:" + seat.id];
      probabilities[seat.id] = a ? Number(a.probability ?? a.noul ?? a.value ?? 0) : 0;
      const w = answers["worth:" + seat.id];
      if (w) worth[seat.id] = Number(w.probability ?? w.noul ?? w.value ?? 0);
    }
    const jevConfig = harness.jev || {};
    const floors = {
      considerFloor: typeof jevConfig.considerFloor === "number" ? jevConfig.considerFloor : 0.55,
      stronglyConsiderFloor:
        typeof jevConfig.stronglyConsiderFloor === "number" ? jevConfig.stronglyConsiderFloor : 0.35,
    };
    return {
      class: classAnswer ? classAnswer.choice : undefined,
      classConfidence: classAnswer ? classAnswer.confidence : undefined,
      seats: rankSeats(seats, probabilities, floors, worth),
      model: body.model || model,
      latencyMs,
      fallback: false,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function renderJevBlock(decision) {
  if (!decision || !decision.seats || !decision.seats.length) return "";
  const pct = (p) => Math.round((p || 0) * 100) + "%";
  const lines = decision.seats.map(
    (s) => "- " + s.seatId + ": " + s.outcome + " (p=" + pct(s.p) + ")" + (s.reason ? " — " + s.reason : ""),
  );
  const classLine = decision.class
    ? "class: " + decision.class + (decision.classConfidence != null ? " (p=" + pct(decision.classConfidence) + ")" : "")
    : "";
  return ["## Jev decision (this turn)", classLine, ...lines].filter(Boolean).join("\\n");
}

export function extractTrailer(text) {
  const start = String(text || "").lastIndexOf(CONSULT_BEGIN);
  if (start === -1) return null;
  const from = text.slice(start);
  const end = from.indexOf(CONSULT_END);
  if (end === -1) return null;
  return from.slice(0, end + CONSULT_END.length);
}

export function parseTrailer(text) {
  const raw = extractTrailer(text);
  if (!raw) return null;
  const inner = raw.replace(CONSULT_BEGIN, "").replace(CONSULT_END, "").trim();
  const lines = [];
  let promptClass;
  for (const line of inner.split(/\\r?\\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const classMatch = /^class:(work|smalltalk)\\s*$/i.exec(trimmed);
    if (classMatch) {
      promptClass = classMatch[1].toLowerCase();
      lines.push({ kind: "class", value: promptClass });
      continue;
    }
    const ghostMatch = /^ghost:([^:]+):(used|skipped)(?::(.*))?$/i.exec(trimmed);
    if (ghostMatch) {
      lines.push({
        kind: "ghost",
        name: ghostMatch[1].trim(),
        outcome: ghostMatch[2].toLowerCase(),
        reason: (ghostMatch[3] || "").trim() || undefined,
      });
      continue;
    }
    const seatMatch = /^([^:]+):(used|skipped)(?::(.*))?$/i.exec(trimmed);
    if (seatMatch) {
      lines.push({
        kind: "seat",
        seatId: seatMatch[1].trim(),
        outcome: seatMatch[2].toLowerCase(),
        reason: (seatMatch[3] || "").trim() || undefined,
      });
    }
  }
  return { class: promptClass, lines, raw };
}

export function appendEvents(root, events) {
  if (!events.length) return;
  const file = path.join(root, ".table", "runs.jsonl");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const body = events.map((e) => JSON.stringify(e)).join("\\n") + "\\n";
  fs.appendFileSync(file, body);
}

export function readRuns(root) {
  const file = path.join(root, ".table", "runs.jsonl");
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split(/\\r?\\n/)
    .map((line) => {
      const t = line.trim();
      if (!t) return null;
      try {
        return JSON.parse(t);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export function rosterCards(harness) {
  const seats = harness.seats || [];
  if (!seats.length) return "No roster seats. The team lead works alone.";
  const fmt = (s) =>
    "- " + s.name + " (" + s.id + ", " + s.weight + "): " + s.whenToConsider + " | tools: " + (s.tools || []).join(", ");
  return seats.map(fmt).join("\\n");
}

export function distinctManagerTitle(title) {
  const t = String(title || "").trim();
  if (!t) return "";
  if (t.toLowerCase() === "team lead") return "";
  return t;
}

export function managerBlock(harness) {
  const m = harness.manager || {};
  const prompt = m.prompt && String(m.prompt).trim();
  const extra = distinctManagerTitle(m.title);
  if (prompt) {
    const title = extra ? "Title: " + extra : "";
    return [title, prompt].filter(Boolean).join("\\n\\n");
  }
  const b = m.brief || {};
  const lines = [
    extra ? "Title: " + extra : "",
    b.done ? "Done looks like: " + b.done : "",
    b.decideVsDelegate ? "Decide vs delegate: " + b.decideVsDelegate : "",
    b.conflictPolicy ? "Conflict policy: " + b.conflictPolicy : "",
    b.voice ? "Voice: " + b.voice : "",
  ].filter(Boolean);
  if ((b.nonNegotiables || []).length) {
    lines.push("Non-negotiables (routing weight, not extra seats):");
    for (const n of b.nonNegotiables) lines.push("- " + n);
  }
  return lines.join("\\n");
}

export const LOCKED_PROTOCOL = ${LOCKED_PROTOCOL_JS};

export function additionalContext(harness, decision) {
  const parts = [
    "[Quorum — injected on every prompt. Protocol is locked. Only the team lead brief is user-editable.]",
    "",
    "## Team lead brief",
    managerBlock(harness),
    "",
    "## Roster cards",
    rosterCards(harness),
  ];
  const jevBlock = renderJevBlock(decision);
  if (jevBlock) {
    parts.push("");
    parts.push(jevBlock);
  }
  parts.push("");
  parts.push(LOCKED_PROTOCOL);
  return parts.join("\\n");
}

export function lastUserAndAssistant(transcript) {
  let user = "";
  let assistant = "";
  for (const entry of transcript) {
    const role = entry.role || entry.type || "";
    const text = messageText(entry);
    if (!text) continue;
    if (role === "user" || role === "human") user = text;
    if (role === "assistant" || role === "ai") assistant = text;
  }
  return { user, assistant };
}

export function messageText(entry) {
  if (typeof entry.message === "string") return entry.message;
  if (typeof entry.content === "string") return entry.content;
  const msg = entry.message || entry;
  const content = msg.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part.text === "string") return part.text;
        if (part && part.type === "text" && typeof part.text === "string") return part.text;
        return "";
      })
      .join("\\n");
  }
  return "";
}

export function detectReminders(harness, previous, prompt, runId, ts, sessionId) {
  const lower = String(prompt || "").toLowerCase();
  const events = [];
  const seen = new Set();
  for (const ev of previous) {
    if (ev.type !== "consult" || ev.outcome !== "skipped") continue;
    if (seen.has(ev.seatId)) continue;
    const seat = (harness.seats || []).find((s) => s.id === ev.seatId);
    if (!seat) continue;
    const needles = [seat.name, seat.id, seat.jobChip, ...(seat.functionChips || [])].map((s) =>
      String(s).toLowerCase(),
    );
    if (needles.some((n) => n.length > 1 && lower.includes(n))) {
      seen.add(ev.seatId);
      events.push({
        type: "reminder",
        ts,
        runId,
        sessionId,
        seatId: ev.seatId,
        concern: seat.name,
      });
    }
  }
  return events;
}
`;

export const PROMPT_SUBMIT_MJS = `#!/usr/bin/env node
import {
  additionalContext,
  appendEvents,
  callJev,
  findTableRoot,
  loadHarness,
  readStdin,
  writeJevCache,
  writeJson,
} from "./table-lib.mjs";

const payload = await readStdin();
const cwd = payload.cwd || process.cwd();
const root = findTableRoot(cwd);
if (!root) {
  writeJson({ continue: true });
  process.exit(0);
}
const harness = loadHarness(root);
const prompt = payload.prompt || "";
const sessionId = payload.session_id || payload.sessionId;

let decision = null;
if (harness.jev && harness.jev.enabled) {
  try {
    decision = await callJev(harness, prompt);
  } catch {
    decision = null;
  }
}

if (decision) {
  writeJevCache(root, sessionId, decision);
  const ts = new Date().toISOString();
  const runId = payload.transcript_path
    ? String(payload.transcript_path).split("/").slice(-1)[0] + ":" + ts
    : ts;
  appendEvents(root, [
    {
      type: "jev_decision",
      ts,
      runId,
      sessionId,
      class: decision.class,
      classConfidence: decision.classConfidence,
      seats: decision.seats,
      model: decision.model,
      latencyMs: decision.latencyMs,
      fallback: decision.fallback,
    },
  ]);
}

const context = additionalContext(harness, decision);
writeJson({
  continue: true,
  hookSpecificOutput: {
    hookEventName: "UserPromptSubmit",
    additionalContext: context,
  },
});
`;

export const STOP_HOOK_MJS = `#!/usr/bin/env node
import fs from "node:fs";
import {
  appendEvents,
  detectReminders,
  excerpt,
  findTableRoot,
  heuristicClass,
  isProtocolMiss,
  lastUserAndAssistant,
  loadHarness,
  mergeDecisionWithTrailer,
  parseTrailer,
  readJevCache,
  readRuns,
  readStdin,
} from "./table-lib.mjs";

const payload = await readStdin();
const cwd = payload.cwd || process.cwd();
const root = findTableRoot(cwd);
if (!root) process.exit(0);

const harness = loadHarness(root);
const ts = new Date().toISOString();
const sessionId = payload.session_id || payload.sessionId;
const runId = payload.transcript_path
  ? String(payload.transcript_path).split("/").slice(-1)[0] + ":" + ts
  : ts;
const events = [];

let user = payload.prompt || "";
let assistant = "";
const transcriptPath = payload.transcript_path || payload.transcriptPath;
if (transcriptPath && fs.existsSync(transcriptPath)) {
  const raw = fs.readFileSync(transcriptPath, "utf8");
  const rows = raw
    .split(/\\r?\\n/)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const pair = lastUserAndAssistant(rows);
  user = pair.user || user;
  assistant = pair.assistant;
} else if (payload.assistant_message) {
  assistant = typeof payload.assistant_message === "string"
    ? payload.assistant_message
    : JSON.stringify(payload.assistant_message);
}

const parsed = parseTrailer(assistant);
const cached = readJevCache(root);
const decision =
  cached && cached.decision && (!sessionId || !cached.sessionId || cached.sessionId === sessionId)
    ? cached.decision
    : null;
const guessed = heuristicClass(user);
const promptClass = (parsed && parsed.class) || (decision && decision.class) || guessed;

events.push({
  type: "prompt_class",
  ts,
  runId,
  sessionId,
  class: promptClass,
  promptExcerpt: excerpt(user),
});

if (isProtocolMiss({ promptClass, hasTrailer: Boolean(parsed), hasDecision: Boolean(decision) })) {
  events.push({ type: "protocol_miss", ts, runId, sessionId });
}

const merged = mergeDecisionWithTrailer(decision, parsed ? parsed.lines : []);
for (const override of merged.overrides) {
  events.push({
    type: "consult_override",
    ts,
    runId,
    sessionId,
    seatId: override.seatId,
    from: override.from,
    to: override.to,
    source: "trailer",
  });
}
for (const entry of merged.effective) {
  events.push({
    type: "consult",
    ts,
    runId,
    sessionId,
    seatId: entry.seatId,
    outcome: entry.outcome,
    reason: entry.reason,
  });
  if (entry.outcome === "used") {
    events.push({ type: "spawn", ts, runId, sessionId, kind: "roster", name: entry.seatId });
  }
}

if (parsed) {
  for (const line of parsed.lines) {
    if (line.kind === "ghost") {
      events.push({
        type: "spawn",
        ts,
        runId,
        sessionId,
        kind: "ghost",
        name: line.name,
      });
    }
  }
}

const previous = readRuns(root);
events.push(...detectReminders(harness, previous, user, runId, ts, sessionId));
appendEvents(root, events);
process.exit(0);
`;

export function renderSettingsJson(existing: string | null): string {
  const parsed = existing ? safeJson(existing) : {};
  const hooks = isObject(parsed.hooks) ? parsed.hooks : {};
  const promptSubmit = Array.isArray(hooks.UserPromptSubmit) ? hooks.UserPromptSubmit : [];
  const stop = Array.isArray(hooks.Stop) ? hooks.Stop : [];
  const next = {
    ...parsed,
    hooks: {
      ...hooks,
      UserPromptSubmit: upsertHook(promptSubmit, "table-prompt-submit.mjs"),
      Stop: upsertHook(stop, "table-stop.mjs"),
    },
  };
  return `${JSON.stringify(next, null, 2)}\n`;
}

function safeJson(text: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(text);
    return isObject(v) ? v : {};
  } catch {
    return {};
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function upsertHook(entries: unknown[], script: string): unknown[] {
  const command = `node .claude/hooks/${script}`;
  const already = entries.some((entry) => JSON.stringify(entry).includes(script));
  if (already) return entries;
  return [
    ...entries,
    {
      hooks: [
        {
          type: "command",
          command,
        },
      ],
    },
  ];
}
