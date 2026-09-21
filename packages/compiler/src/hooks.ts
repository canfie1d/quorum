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
  if (!seats.length) return "No roster seats. 12 works alone.";
  const seated = seats.filter((s) => s.placement === "seated");
  const bench = seats.filter((s) => s.placement === "bench");
  const fmt = (s) =>
    "- " + s.name + " (" + s.id + ", " + s.placement + ", " + s.weight + "): " + s.whenToConsider + " | tools: " + (s.tools || []).join(", ");
  const parts = [];
  if (seated.length) parts.push("SEATED\\n" + seated.map(fmt).join("\\n"));
  if (bench.length) parts.push("BENCH\\n" + bench.map(fmt).join("\\n"));
  return parts.join("\\n\\n");
}

export function managerBlock(harness) {
  const m = harness.manager || {};
  const b = m.brief || {};
  const lines = [
    "Title: " + (m.title || "(untitled)"),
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

export function additionalContext(harness) {
  return [
    "[Table — injected on every prompt. Protocol is locked. 12 brief is the only user-editable manager text.]",
    "",
    "## Manager brief (12)",
    managerBlock(harness),
    "",
    "## Roster cards",
    rosterCards(harness),
    "",
    LOCKED_PROTOCOL,
  ].join("\\n");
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
import { additionalContext, findTableRoot, loadHarness, readStdin, writeJson } from "./table-lib.mjs";

const payload = await readStdin();
const cwd = payload.cwd || process.cwd();
const root = findTableRoot(cwd);
if (!root) {
  writeJson({ continue: true });
  process.exit(0);
}
const harness = loadHarness(root);
const context = additionalContext(harness);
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
  lastUserAndAssistant,
  loadHarness,
  parseTrailer,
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
const guessed = heuristicClass(user);
const promptClass = parsed?.class || guessed;

events.push({
  type: "prompt_class",
  ts,
  runId,
  sessionId,
  class: promptClass,
  promptExcerpt: excerpt(user),
});

if (promptClass === "work" && !parsed) {
  events.push({ type: "protocol_miss", ts, runId, sessionId });
}

if (parsed) {
  for (const line of parsed.lines) {
    if (line.kind === "seat") {
      events.push({
        type: "consult",
        ts,
        runId,
        sessionId,
        seatId: line.seatId,
        outcome: line.outcome,
        reason: line.reason,
      });
      if (line.outcome === "used") {
        events.push({ type: "spawn", ts, runId, sessionId, kind: "roster", name: line.seatId });
      }
    }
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
