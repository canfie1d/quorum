import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  answersToManager,
  CATALOG_CHIPS,
  composeSeat,
  INTERVIEW_QUESTIONS,
  suggestSeats,
  type InterviewAnswers,
} from "@table/catalog";
import { applyCompile } from "@table/compiler";
import { parseHarness, type Harness, type Seat } from "@table/schema";
import { appendRun, initHarness, readHarness, resolveRepo, writeHarness } from "./fs-store.js";
import { projectSnapshot } from "./snapshot.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export type ServerState = {
  root: string;
};

function activateSeats(harness: Harness): Harness {
  if (harness.seats.length > 0 && !harness.seatsActivatedAt) {
    return { ...harness, seatsActivatedAt: new Date().toISOString() };
  }
  return harness;
}

export function createApp(state: ServerState) {
  const app = new Hono();
  app.use("/api/*", cors());

  app.get("/api/healthz", (c) => c.json({ ok: true }));

  app.get("/api/project", (c) => {
    try {
      return c.json(projectSnapshot(state.root));
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err), root: state.root }, 404);
    }
  });

  app.post("/api/open", async (c) => {
    const body = await c.req.json<{ path?: string }>();
    if (!body.path?.trim()) return c.json({ error: "path required" }, 400);
    state.root = resolveRepo(body.path.trim());
    if (!fs.existsSync(path.join(state.root, ".table", "harness.json"))) {
      initHarness(state.root);
    }
    return c.json(projectSnapshot(state.root));
  });

  app.post("/api/init", async (c) => {
    const body = (await c.req.json<{ path?: string; force?: boolean }>().catch(() => ({}))) as {
      path?: string;
      force?: boolean;
    };
    if (body.path?.trim()) state.root = resolveRepo(body.path.trim());
    initHarness(state.root, body.force === true);
    return c.json(projectSnapshot(state.root));
  });

  app.put("/api/harness", async (c) => {
    const body: unknown = await c.req.json();
    const harness = activateSeats(parseHarness(body));
    writeHarness(state.root, harness);
    return c.json(projectSnapshot(state.root));
  });

  app.post("/api/compile", async (c) => {
    const harness = readHarness(state.root);
    const result = applyCompile(state.root, harness);
    return c.json({ ...projectSnapshot(state.root), written: result.written });
  });

  app.post("/api/seats", async (c) => {
    const body = await c.req.json<{
      id?: string;
      name?: string;
      placement: Seat["placement"];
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
      placement: body.placement ?? "seated",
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

  app.delete("/api/seats/:id", (c) => {
    const id = c.req.param("id");
    const harness = readHarness(state.root);
    writeHarness(state.root, { ...harness, seats: harness.seats.filter((s) => s.id !== id) });
    applyCompile(state.root, readHarness(state.root));
    return c.json(projectSnapshot(state.root));
  });

  app.get("/api/catalog", (c) => {
    return c.json({ chips: CATALOG_CHIPS, questions: INTERVIEW_QUESTIONS });
  });

  app.post("/api/interview/suggest", async (c) => {
    const answers = (await c.req.json()) as InterviewAnswers;
    const manager = answersToManager(answers);
    const suggestions = suggestSeats(answers);
    return c.json({ manager, suggestions, project: { occupation: answers.occupation, summary: answers.product } });
  });

  app.post("/api/interview/apply-manager", async (c) => {
    const body = await c.req.json<{ manager: Harness["manager"]; project?: Harness["project"] }>();
    const harness = readHarness(state.root);
    writeHarness(state.root, {
      ...harness,
      manager: body.manager,
      project: { ...harness.project, ...body.project },
    });
    applyCompile(state.root, readHarness(state.root));
    return c.json(projectSnapshot(state.root));
  });

  app.post("/api/runs/skip-feedback", async (c) => {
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

  const webDist = path.resolve(here, "../../web/dist");
  if (fs.existsSync(webDist)) {
    app.use("/*", serveStatic({ root: webDist }));
    app.get("*", async (c) => {
      const index = fs.readFileSync(path.join(webDist, "index.html"), "utf8");
      return c.html(index);
    });
  }

  return app;
}

export async function startServer(opts: { root: string; port: number }) {
  const state: ServerState = { root: opts.root };
  const app = createApp(state);
  serve({ fetch: app.fetch, port: opts.port });
  return { port: opts.port, root: opts.root };
}
