import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  CATALOG_CHIPS,
  applyAgentReply,
  composeSeat,
  composeTeam,
  interviewAgentPrompt,
  jobsToSkipForManager,
  TEAMS,
  teamById,
  type InterviewState,
} from "@quorum/catalog";
import { applyCompile, unlinkSeatAgent } from "@quorum/compiler";
import { parseHarness, type Harness, type Seat } from "@quorum/schema";
import { grantFileConsent, hasFileConsent, projectConsentKey } from "./file-consent.js";
import {
  appendRun,
  harnessPath,
  initHarness,
  readHarness,
  resolveRepo,
  writeHarness,
  writeInstructions,
} from "./fs-store.js";
import { rememberTeamLead } from "./team-lead.js";
import { checkTableLoad } from "./load.js";
import { runInterviewAgent, type InterviewAgentRun } from "./interview-agent.js";
import { pickDirectory, type PickDirectoryResult } from "./pick-directory.js";
import { JevSettingsError, updateJevSettings, viewJevSettings, type JevMode } from "./jev-settings.js";
import { projectSnapshot } from "./snapshot.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export type ServerState = {
  root: string;
};

export type ServerOptions = {
  pickDirectory?: (defaultPath?: string) => Promise<PickDirectoryResult>;
  runInterviewAgent?: InterviewAgentRun;
  /** Built canvas directory. Defaults to apps/web/dist next to this package. */
  staticRoot?: string;
  /** Desktop starts or stops the bundled jeff when the user switches Jev. */
  onJevModeChange?: (mode: JevMode) => void | Promise<void>;
};

function isLoopback(hostname: string): boolean {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]";
}

/**
 * /api/* writes agent prompts and hooks that Claude Code runs, so it only answers
 * the canvas itself. Browsers send Origin on cross-origin requests; a missing one
 * means a same-origin GET or a non-browser client.
 */
function fromLocalPage(origin: string | undefined): boolean {
  if (!origin) return true;
  try {
    return isLoopback(new URL(origin).hostname);
  } catch {
    return false;
  }
}

/** A loopback Host guards against DNS rebinding, where evil.example resolves to 127.0.0.1. */
function toLocalHost(host: string | undefined, url: string): boolean {
  try {
    return isLoopback(new URL(host ? `http://${host}` : url).hostname);
  } catch {
    return false;
  }
}

function fileConsentDenied(root: string): { needsFileConsent: true; root: string } | null {
  if (hasFileConsent(root)) return null;
  return { needsFileConsent: true, root: projectConsentKey(root) };
}

function activateSeats(harness: Harness): Harness {
  if (harness.seats.length > 0 && !harness.seatsActivatedAt) {
    return { ...harness, seatsActivatedAt: new Date().toISOString() };
  }
  return harness;
}

export function createApp(state: ServerState, options: ServerOptions = {}) {
  const chooseDirectory = options.pickDirectory ?? pickDirectory;
  const askInterview = options.runInterviewAgent ?? runInterviewAgent;
  let pendingPick: Promise<PickDirectoryResult> | null = null;
  const app = new Hono();
  app.use("/api/*", async (c, next) => {
    if (!fromLocalPage(c.req.header("origin")) || !toLocalHost(c.req.header("host"), c.req.url)) {
      return c.json({ error: "Forbidden" }, 403);
    }
    await next();
  });

  app.get("/api/healthz", (c) => c.json({ ok: true }));

  app.get("/api/jev", (c) => {
    return c.json(viewJevSettings());
  });

  app.put("/api/jev", async (c) => {
    const body = (await c.req.json<{ mode?: string; apiKey?: string | null }>().catch(() => ({}))) as {
      mode?: string;
      apiKey?: string | null;
    };
    if (body.mode !== "local" && body.mode !== "hosted") return c.json({ error: "mode must be local or hosted" }, 400);
    try {
      const saved = updateJevSettings({ mode: body.mode, apiKey: body.apiKey });
      await options.onJevModeChange?.(saved.mode);
      return c.json(viewJevSettings(saved));
    } catch (err) {
      if (err instanceof JevSettingsError) return c.json({ error: err.message }, 400);
      throw err;
    }
  });

  app.get("/api/project", (c) => {
    if (!state.root) return c.json({ error: "No project open" }, 404);
    try {
      return c.json(projectSnapshot(state.root));
    } catch (err) {
      const root = projectConsentKey(state.root);
      return c.json(
        {
          error: err instanceof Error ? err.message : String(err),
          root,
          needsFileConsent: !fs.existsSync(harnessPath(state.root)) && !hasFileConsent(state.root),
        },
        404,
      );
    }
  });

  app.get("/api/load", (c) => {
    try {
      return c.json(checkTableLoad(state.root));
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
    }
  });

  app.post("/api/pick-directory", async (c) => {
    const body = (await c.req.json<{ defaultPath?: string }>().catch(() => ({}))) as {
      defaultPath?: string;
    };
    const requested = body.defaultPath?.trim();
    const defaultPath =
      requested && fs.existsSync(requested) && fs.statSync(requested).isDirectory() ? requested : undefined;
    try {
      if (!pendingPick) {
        pendingPick = Promise.resolve()
          .then(() => chooseDirectory(defaultPath))
          .finally(() => {
            pendingPick = null;
          });
      }
      const result = await pendingPick;
      if (result.cancelled) return c.json({ cancelled: true });
      return c.json({ path: result.path });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
    }
  });

  app.post("/api/file-consent", async (c) => {
    const body = await c.req.json<{ path?: string }>();
    if (!body.path?.trim()) return c.json({ error: "path required" }, 400);
    const root = grantFileConsent(resolveRepo(body.path.trim()));
    return c.json({ root, fileConsent: true });
  });

  app.post("/api/open", async (c) => {
    const body = await c.req.json<{ path?: string }>();
    if (!body.path?.trim()) return c.json({ error: "path required" }, 400);
    const root = resolveRepo(body.path.trim());
    const denied = fileConsentDenied(root);
    if (denied) return c.json(denied, 409);
    state.root = root;
    return c.json(projectSnapshot(state.root));
  });

  app.post("/api/init", async (c) => {
    const body = (await c.req.json<{ path?: string; force?: boolean }>().catch(() => ({}))) as {
      path?: string;
      force?: boolean;
    };
    if (body.path?.trim()) state.root = resolveRepo(body.path.trim());
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    initHarness(state.root, body.force === true);
    return c.json(projectSnapshot(state.root));
  });

  app.put("/api/harness", async (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const body: unknown = await c.req.json();
    const harness = activateSeats(parseHarness(body));
    writeHarness(state.root, harness);
    rememberTeamLead(harness.manager);
    applyCompile(state.root, readHarness(state.root));
    return c.json(projectSnapshot(state.root));
  });

  app.put("/api/instructions", async (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const body = await c.req.json<{ text?: string }>();
    writeInstructions(state.root, typeof body.text === "string" ? body.text : "");
    return c.json(projectSnapshot(state.root));
  });

  app.post("/api/compile", async (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const harness = readHarness(state.root);
    const result = applyCompile(state.root, harness);
    return c.json({ ...projectSnapshot(state.root), written: result.written });
  });

  app.post("/api/seats", async (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const body = await c.req.json<{
      id?: string;
      name?: string;
      jobChip: string;
      functionChips?: string[];
      metadataChips?: string[];
      weight?: Seat["weight"];
      promptMode?: Seat["promptMode"];
      promptBody?: string;
    }>();
    if (!body.jobChip) return c.json({ error: "jobChip required" }, 400);
    const harness = readHarness(state.root);
    const seat = composeSeat({
      id: body.id?.trim() || `seat-${crypto.randomUUID().slice(0, 8)}`,
      name: body.name,
      jobChip: body.jobChip,
      functionChips: body.functionChips,
      metadataChips: body.metadataChips,
      weight: body.weight,
      promptMode: body.promptMode,
      promptBody: body.promptBody,
    });
    const next = activateSeats({
      ...harness,
      seats: [...harness.seats.filter((s) => s.id !== seat.id), seat],
    });
    writeHarness(state.root, next);
    applyCompile(state.root, readHarness(state.root));
    return c.json(projectSnapshot(state.root));
  });

  app.post("/api/seats/batch", async (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const body = await c.req.json<{
      seats?: Array<{
        id?: string;
        name?: string;
        jobChip: string;
        functionChips?: string[];
        metadataChips?: string[];
        weight?: Seat["weight"];
        promptMode?: Seat["promptMode"];
        promptBody?: string;
      }>;
    }>();
    const drafts = body.seats ?? [];
    if (drafts.length === 0) return c.json({ error: "seats required" }, 400);
    const harness = readHarness(state.root);
    const skip = new Set(jobsToSkipForManager(harness.manager.title, harness.project.occupation));
    const existing = new Set(harness.seats.map((s) => s.jobChip));
    const hired: Seat[] = [];
    const skipped: Array<{ jobChip: string; reason: "your-job" | "already-seated" | "duplicate" }> = [];
    const seen = new Set<string>();
    for (const draft of drafts) {
      if (!draft.jobChip) return c.json({ error: "jobChip required" }, 400);
      if (skip.has(draft.jobChip)) {
        skipped.push({ jobChip: draft.jobChip, reason: "your-job" });
        continue;
      }
      if (existing.has(draft.jobChip) || seen.has(draft.jobChip)) {
        skipped.push({
          jobChip: draft.jobChip,
          reason: existing.has(draft.jobChip) ? "already-seated" : "duplicate",
        });
        continue;
      }
      seen.add(draft.jobChip);
      try {
        hired.push(
          composeSeat({
            id: draft.id?.trim() || `seat-${crypto.randomUUID().slice(0, 8)}`,
            name: draft.name,
            jobChip: draft.jobChip,
            functionChips: draft.functionChips,
            metadataChips: draft.metadataChips,
            weight: draft.weight,
            promptMode: draft.promptMode,
            promptBody: draft.promptBody,
          }),
        );
      } catch {
        return c.json({ error: `Unknown job "${draft.jobChip}"` }, 400);
      }
    }
    if (hired.length === 0) {
      return c.json({ error: "No new seats to add.", skipped }, 400);
    }
    const next = activateSeats({
      ...harness,
      seats: [...harness.seats, ...hired],
    });
    writeHarness(state.root, next);
    applyCompile(state.root, readHarness(state.root));
    return c.json({
      ...projectSnapshot(state.root),
      hired: hired.map((s) => s.id),
      skipped,
    });
  });

  app.delete("/api/seats/:id", (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const id = c.req.param("id");
    const harness = readHarness(state.root);
    const seat = harness.seats.find((s) => s.id === id);
    writeHarness(state.root, { ...harness, seats: harness.seats.filter((s) => s.id !== id) });
    if (seat) unlinkSeatAgent(state.root, seat);
    applyCompile(state.root, readHarness(state.root));
    return c.json(projectSnapshot(state.root));
  });

  app.get("/api/catalog", (c) => {
    return c.json({ chips: CATALOG_CHIPS, teams: TEAMS });
  });

  app.post("/api/teams", async (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const body = await c.req.json<{ teamId?: string; skipJobChips?: string[] }>();
    if (!body.teamId?.trim()) return c.json({ error: "teamId required" }, 400);
    const team = teamById(body.teamId.trim());
    if (!team) return c.json({ error: `Unknown team "${body.teamId}"` }, 404);
    const harness = readHarness(state.root);
    const skip = [
      ...jobsToSkipForManager(harness.manager.title, harness.project.occupation),
      ...(body.skipJobChips ?? []),
    ];
    const existing = harness.seats.map((s) => s.jobChip);
    const composed = composeTeam(team, { skipJobChips: skip, existingJobChips: existing });
    const hired = composed.filter((row) => !row.skipped).map((row) => row.seat);
    const next = activateSeats({
      ...harness,
      seats: [...harness.seats, ...hired],
    });
    writeHarness(state.root, next);
    applyCompile(state.root, readHarness(state.root));
    return c.json({
      ...projectSnapshot(state.root),
      hired: hired.map((s) => s.id),
      skipped: composed.filter((row) => row.skipped).map((row) => ({
        jobChip: row.seat.jobChip,
        reason: row.skipReason,
      })),
    });
  });

  app.post("/api/interview/turn", async (c) => {
    const state = await c.req.json<InterviewState>();
    if (state.status !== "thinking") return c.json({ error: "Not waiting on the interviewer." }, 400);
    try {
      const reply = await askInterview(interviewAgentPrompt(state));
      return c.json(applyAgentReply(state, reply));
    } catch (err) {
      const message = err instanceof Error ? err.message : "The interviewer didn't answer.";
      return c.json({ error: message }, 502);
    }
  });

  app.post("/api/interview/apply-manager", async (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const body = await c.req.json<{ manager: Harness["manager"]; project?: Harness["project"] }>();
    const harness = readHarness(state.root);
    writeHarness(state.root, {
      ...harness,
      manager: body.manager,
      project: { ...harness.project, ...body.project },
    });
    rememberTeamLead(body.manager);
    applyCompile(state.root, readHarness(state.root));
    return c.json(projectSnapshot(state.root));
  });

  app.post("/api/runs/skip-feedback", async (c) => {
    const denied = fileConsentDenied(state.root);
    if (denied) return c.json(denied, 409);
    const body = await c.req.json<{ runId: string; seatId: string; markedWrong: boolean }>();
    appendRun(state.root, {
      type: "skip_feedback",
      ts: new Date().toISOString(),
      runId: body.runId,
      seatId: body.seatId,
      markedWrong: body.markedWrong,
    });
    return c.json(projectSnapshot(state.root));
  });

  const webDist = path.resolve(options.staticRoot ?? path.join(here, "../../web/dist"));
  if (fs.existsSync(path.join(webDist, "index.html"))) {
    app.use("/*", serveStatic({ root: webDist }));
    app.get("*", async (c) => {
      const index = fs.readFileSync(path.join(webDist, "index.html"), "utf8");
      return c.html(index);
    });
  }

  return app;
}

export type StartServerOptions = {
  root: string;
  port: number;
  staticRoot?: string;
  pickDirectory?: ServerOptions["pickDirectory"];
  onJevModeChange?: ServerOptions["onJevModeChange"];
};

export function startServer(opts: StartServerOptions): Promise<{ port: number; root: string; close: () => void }> {
  const state: ServerState = { root: opts.root };
  const app = createApp(state, {
    staticRoot: opts.staticRoot,
    pickDirectory: opts.pickDirectory,
    onJevModeChange: opts.onJevModeChange,
  });
  return new Promise((resolve, reject) => {
    const server = serve(
      { fetch: app.fetch, hostname: "127.0.0.1", port: opts.port },
      (info) => {
        server.off("error", reject);
        resolve({
          port: info.port,
          root: state.root,
          close: () => {
            server.close();
          },
        });
      },
    );
    server.once("error", reject);
  });
}
