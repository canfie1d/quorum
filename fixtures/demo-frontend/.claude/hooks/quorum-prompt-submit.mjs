#!/usr/bin/env node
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
