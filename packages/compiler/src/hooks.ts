import { LOCKED_PROTOCOL_RULES } from "@quorum/schema";

/** Self-contained hook scripts written into the user's repo. No @quorum/* imports. */

const LOCKED_PROTOCOL_JS = JSON.stringify(LOCKED_PROTOCOL_RULES);

export const TABLE_LIB_MJS = `#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const CONSULT_BEGIN = "<!--quorum:consult";
export const CONSULT_END = "-->";

export function findQuorumRoot(start) {
  let dir = path.resolve(start || process.cwd());
  for (let i = 0; i < 20; i++) {
    if (
      fs.existsSync(path.join(dir, ".claude", "hooks", "quorum-lib.mjs")) ||
      fs.existsSync(path.join(dir, ".quorum", "harness.json"))
    ) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function loadHarness(root) {
  const file = path.join(root, ".quorum", "harness.json");
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return {};
  }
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
 * No numeric spawn cap: a match spawns when Jev's "should this coworker be included"
 * answer clears JEV_WORTH_FLOOR. A missing answer does not invent a cap.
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
const DEFAULT_JEV_MODEL = "jev-latest";
const JEV_CACHE_REL = [".quorum", "last-jev.json"];

export function joinSystemOneUrl(base) {
  const trimmed = String(base || "").trim().replace(/\\/$/, "");
  if (!trimmed) return "";
  return /\\/v1\\/systemone$/i.test(trimmed) ? trimmed : trimmed + "/v1/systemone";
}

/**
 * Fill TYPESAFE_API_KEY / JEV_API_KEY from the nearest .env, walking up from
 * the project and stopping at the git root. Does not override the shell, and
 * does not read other variables, so a repo .env can't redirect the endpoint.
 * Mirrors apps/cli/src/env-file.ts.
 */
export function loadProjectEnv(root) {
  if (!root) return;
  let dir = path.resolve(root);
  for (let i = 0; i < 20; i++) {
    applyProjectEnvFile(path.join(dir, ".env"));
    if (String(process.env.TYPESAFE_API_KEY || process.env.JEV_API_KEY || "").trim()) return;
    if (fs.existsSync(path.join(dir, ".git"))) return;
    const parent = path.dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

function applyProjectEnvFile(file) {
  if (!fs.existsSync(file)) return;
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return;
  }
  for (const rawLine of text.split(/\\r?\\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    let key = line.slice(0, eq).trim();
    if (key.startsWith("export ")) key = key.slice("export ".length).trim();
    if (key !== "TYPESAFE_API_KEY" && key !== "JEV_API_KEY") continue;
    if (String(process.env[key] || "").trim()) continue;
    let value = line.slice(eq + 1).trim();
    if (value.length >= 2) {
      const quote = value[0];
      if ((quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    }
    if (value) process.env[key] = value;
  }
}

/** TypeSafe key saved by the Quorum app. Mirrors apps/cli/src/jev-settings.ts. */
export function readJevSettings() {
  const override = String(process.env.QUORUM_LEAD_DIR || "").trim();
  const dir = override ? path.resolve(override) : path.join(os.homedir(), ".quorum");
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, "jev.json"), "utf8"));
    const apiKey = typeof parsed.apiKey === "string" && parsed.apiKey.trim() ? parsed.apiKey.trim() : undefined;
    return apiKey ? { apiKey } : {};
  } catch {
    return {};
  }
}

export function resolveJevEndpoint(harness) {
  if (process.env.JEV_ENDPOINT) return joinSystemOneUrl(process.env.JEV_ENDPOINT);
  if (process.env.TYPESAFE_BASE_URL) return joinSystemOneUrl(process.env.TYPESAFE_BASE_URL);
  const fromHarness = harness && harness.jev && harness.jev.endpoint;
  if (fromHarness) return joinSystemOneUrl(fromHarness);
  return DEFAULT_CLOUD_JEV_ENDPOINT;
}

/**
 * Env keys go wherever the env points. The saved key only goes to TypeSafe:
 * harness.json is committed, so a repo could otherwise point jev.endpoint at a
 * server that collects the user's key.
 */
export function resolveJevKey(endpoint, settings) {
  const envKey = process.env.TYPESAFE_API_KEY || process.env.JEV_API_KEY;
  if (envKey) return envKey;
  const saved = settings || {};
  return saved.apiKey && jevRequiresKey(endpoint) ? saved.apiKey : undefined;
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
 * Ask TypeSafe Jev about this prompt: one Choice for smalltalk vs work, one Noul
 * per seat for whether whenToConsider matches, and one Noul for whether that
 * coworker should be included (poor work if they sit out, against the token cost).
 * Returns null on any failure (missing cloud key, timeout, bad response) so the
 * caller falls back to the team lead matching the roster from the injected cards.
 */
export async function callJev(harness, prompt, opts) {
  const options = opts || {};
  const settings = options.settings || readJevSettings();
  const endpoint = resolveJevEndpoint(harness);
  const apiKey = resolveJevKey(endpoint, settings);
  const model = resolveJevModel(harness);
  const seats = options.seats || harness.seats || [];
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
        "Should this coworker be included on this prompt? Include them when the risk of poor work if they sit out is worth the token cost. There is no numeric cap. Decide this seat on its own.",
      criteria: {
        true:
          "Include them. Leaving them out is likely to produce poor work, and that risk is worth the token cost. whenToConsider: " +
          seat.whenToConsider +
          ". A run costs about " +
          tokens +
          " tokens. " +
          worthWeightNote(seat),
        false:
          "Leave them out. The work would still be sound without them, so about " +
          tokens +
          " tokens is too much. whenToConsider: " +
          seat.whenToConsider +
          ".",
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
  const file = path.join(root, ".quorum", "runs.jsonl");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const body = events.map((e) => JSON.stringify(e)).join("\\n") + "\\n";
  fs.appendFileSync(file, body);
}

export function readRuns(root) {
  const file = path.join(root, ".quorum", "runs.jsonl");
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

export function loadAgentSeats(root) {
  const dir = path.join(root, ".claude", "agents");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => parseAgentSeat(name, fs.readFileSync(path.join(dir, name), "utf8")));
}

function parseAgentSeat(filename, text) {
  const id = filename.replace(/\\.md$/i, "") || "seat";
  const fm = String(text || "").match(/^---\\r?\\n([\\s\\S]*?)\\r?\\n---\\r?\\n?([\\s\\S]*)$/);
  const front = fm ? fm[1] : "";
  const body = (fm ? fm[2] : String(text || "")).trim();
  const description = frontMatterValue(front, "description");
  const whenLine = body.match(/(?:^|\\n)When to consider:\\s*([\\s\\S]*?)\\s*(?=\\nWeight:|\\nTools:|$)/);
  const weightLine = body.match(/\\nWeight:\\s*(\\S+)/);
  const toolsLine = body.match(/\\nTools:\\s*(.+)$/m);
  const fromDesc = description.match(/^(.+?) coworker\\.\\s*([\\s\\S]*)$/i);
  const name = ((fromDesc && fromDesc[1]) || "").trim() || titleFromSlug(id);
  let whenToConsider = whenLine ? whenLine[1].trim() : "";
  let weight = weightLine ? weightLine[1].replace(/\\.$/, "") : "";
  if (!whenToConsider && fromDesc) {
    const rest = fromDesc[2] || "";
    if (!weight) {
      const found = rest.match(/Weight:\\s*(\\S+)/);
      weight = found ? found[1].replace(/\\.$/, "") : "";
    }
    whenToConsider = rest.replace(/\\s*Weight:\\s*\\S+\\.?\\s*$/, "").trim();
  }
  if (weight !== "stronglyConsider") weight = "consider";
  const toolsRaw = toolsLine ? toolsLine[1] : frontMatterValue(front, "tools");
  const tools = String(toolsRaw || "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && part !== "none listed");
  return {
    id,
    name,
    weight,
    whenToConsider: whenToConsider || description || "When this coworker's expertise is relevant.",
    tools,
  };
}

function frontMatterValue(front, key) {
  for (const line of String(front || "").split(/\\r?\\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    if (line.slice(0, idx).trim() !== key) continue;
    return unquoteYaml(line.slice(idx + 1).trim());
  }
  return "";
}

function unquoteYaml(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1).replace(/\\\\"/g, '"');
  }
  return value;
}

function titleFromSlug(slug) {
  return String(slug)
    .split(/[-_\\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function rosterCards(seats) {
  const list = seats || [];
  if (!list.length) return "No roster seats.";
  const fmt = (s) =>
    "- " + s.name + " (" + s.id + ", " + s.weight + "): " + s.whenToConsider + " | tools: " + (s.tools || []).join(", ");
  return list.map(fmt).join("\\n");
}

export function readInstructions(root) {
  try {
    return fs.readFileSync(path.join(root, ".quorum", "instructions.md"), "utf8").trim();
  } catch {
    return "";
  }
}

export const LOCKED_PROTOCOL = ${LOCKED_PROTOCOL_JS};

export function additionalContext(harness, decision, seats, instructions) {
  const parts = [
    "[Quorum — injected on every prompt. Protocol is locked. Instructions, when present, are added here.]",
    "",
  ];
  const text = String(instructions || "").trim();
  if (text) {
    parts.push("## Instructions");
    parts.push(text);
    parts.push("");
  }
  parts.push("## Roster cards");
  parts.push(rosterCards(seats));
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

export function detectReminders(seats, previous, prompt, runId, ts, sessionId) {
  const lower = String(prompt || "").toLowerCase();
  const events = [];
  const seen = new Set();
  for (const ev of previous) {
    if (ev.type !== "consult" || ev.outcome !== "skipped") continue;
    if (seen.has(ev.seatId)) continue;
    const seat = (seats || []).find((s) => s.id === ev.seatId);
    if (!seat) continue;
    const needles = [seat.name, seat.id, seat.jobChip, ...(seat.functionChips || [])]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase());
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
  findQuorumRoot,
  loadAgentSeats,
  loadHarness,
  loadProjectEnv,
  readInstructions,
  readStdin,
  writeJevCache,
  writeJson,
} from "./quorum-lib.mjs";

const payload = await readStdin();
const cwd = payload.cwd || process.cwd();
const root = findQuorumRoot(cwd);
if (!root) {
  writeJson({ continue: true });
  process.exit(0);
}
loadProjectEnv(root);
const harness = loadHarness(root);
const seats = loadAgentSeats(root);
const prompt = payload.prompt || "";
const sessionId = payload.session_id || payload.sessionId;

let decision = null;
try {
  decision = await callJev(harness, prompt, { seats });
} catch {
  decision = null;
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

const context = additionalContext(harness, decision, seats, readInstructions(root));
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
  findQuorumRoot,
  heuristicClass,
  isProtocolMiss,
  lastUserAndAssistant,
  loadAgentSeats,
  mergeDecisionWithTrailer,
  parseTrailer,
  readJevCache,
  readRuns,
  readStdin,
} from "./quorum-lib.mjs";

const payload = await readStdin();
const cwd = payload.cwd || process.cwd();
const root = findQuorumRoot(cwd);
if (!root) process.exit(0);

const seats = loadAgentSeats(root);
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
events.push(...detectReminders(seats, previous, user, runId, ts, sessionId));
appendEvents(root, events);
process.exit(0);
`;

export function renderSettingsJson(existing: string | null): string {
  const parsed = existing ? safeJson(existing) : {};
  const hooks = isObject(parsed.hooks) ? parsed.hooks : {};
  const promptSubmit =
    Array.isArray(hooks.UserPromptSubmit) ? hooks.UserPromptSubmit : [];
  const stop = Array.isArray(hooks.Stop) ? hooks.Stop : [];
  const next = {
    ...parsed,
    hooks: {
      ...hooks,
      UserPromptSubmit: upsertHook(promptSubmit, "quorum-prompt-submit.mjs"),
      Stop: upsertHook(stop, "quorum-stop.mjs"),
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
  const already = entries.some((entry) =>
    JSON.stringify(entry).includes(script),
  );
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
