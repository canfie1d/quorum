#!/usr/bin/env node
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
    .split(/\r?\n/)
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
