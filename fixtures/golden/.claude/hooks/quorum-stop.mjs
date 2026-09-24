#!/usr/bin/env node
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
