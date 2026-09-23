import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { parseHarness, parseRunsJsonl } from "@table/schema";
import { applyCompile } from "../src/index.js";
import { fileURLToPath } from "node:url";

const samplePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures/sample/harness.json");

describe("runtime hooks", () => {
  it("parses a consider/skip trailer into runs.jsonl", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-hook-"));
    const harness = parseHarness(JSON.parse(fs.readFileSync(samplePath, "utf8")));
    applyCompile(dir, harness);
    const transcript = path.join(dir, "transcript.jsonl");
    fs.writeFileSync(
      transcript,
      `${JSON.stringify({ role: "user", content: "move the submit button on the checkout page" })}\n${JSON.stringify({
        role: "assistant",
        content: [
          "Done.",
          "<!--table:consult",
          "class:work",
          "a11y:skipped:no UI",
          "qa:used",
          "-->",
        ].join("\n"),
      })}\n`,
    );
    const hook = path.join(dir, ".claude/hooks/table-stop.mjs");
    const result = spawnSync(process.execPath, [hook], {
      cwd: dir,
      input: JSON.stringify({
        cwd: dir,
        session_id: "sess-test",
        transcript_path: transcript,
      }),
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
    const runs = parseRunsJsonl(fs.readFileSync(path.join(dir, ".table/runs.jsonl"), "utf8"));
    expect(runs.some((e) => e.type === "prompt_class" && e.class === "work")).toBe(true);
    expect(runs.some((e) => e.type === "consult" && e.seatId === "a11y" && e.outcome === "skipped")).toBe(true);
    expect(runs.some((e) => e.type === "consult" && e.seatId === "qa" && e.outcome === "used")).toBe(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("calls a local System One stand-in without an API key", async () => {
    const server = await listenSystemOne((body) => {
      expect(body.model).toBe("jev-latest");
      expect(body.questions?.promptClass?.type).toBe("choice");
      expect(body.questions?.["seat:a11y"]?.type).toBe("noul");
      const worth = body.questions?.["worth:a11y"] as { type?: string; instructions?: string; criteria?: { true?: string } };
      expect(worth?.type).toBe("noul");
      expect(worth?.instructions).toMatch(/token cost/);
      expect(worth?.instructions).toMatch(/poor work/);
      expect(worth?.criteria?.true).toMatch(/tokens/);
      return {
        model: "gliformer-large-v1",
        answers: {
          promptClass: { type: "choice", choice: "work", confidence: 0.91 },
          "seat:a11y": { type: "noul", noul: 0.82 },
          "seat:qa": { type: "noul", noul: 0.18 },
        },
      };
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-jev-"));
    try {
      const harness = parseHarness({
        ...JSON.parse(fs.readFileSync(samplePath, "utf8")),
        jev: { enabled: true, endpoint: server.url },
      });
      applyCompile(dir, harness);
      const hook = path.join(dir, ".claude/hooks/table-prompt-submit.mjs");
      const result = await runHook(
        hook,
        dir,
        {
          cwd: dir,
          session_id: "sess-jev",
          prompt: "move the submit button on the checkout page",
        },
        {
          ...process.env,
          TYPESAFE_API_KEY: "",
          JEV_API_KEY: "",
          JEV_ENDPOINT: "",
          TYPESAFE_BASE_URL: "",
          JEV_MODEL: "",
        },
      );
      expect(result.status, result.stderr).toBe(0);
      const output = JSON.parse(result.stdout) as {
        hookSpecificOutput: { additionalContext: string };
      };
      const context = output.hookSpecificOutput.additionalContext;
      expect(context).toContain("## Jev decision (this turn)");
      expect(context).toContain("class: work (p=91%)");
      expect(context).toContain("a11y: spawn (p=82%)");
      expect(context).toContain("qa: skip (p=18%) — below match threshold");
      const cached = JSON.parse(fs.readFileSync(path.join(dir, ".table/last-jev.json"), "utf8")) as {
        decision: { model: string };
      };
      expect(cached.decision.model).toBe("gliformer-large-v1");
      const runs = parseRunsJsonl(fs.readFileSync(path.join(dir, ".table/runs.jsonl"), "utf8"));
      expect(runs.some((e) => e.type === "jev_decision" && e.model === "gliformer-large-v1")).toBe(true);
    } finally {
      await server.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("skips a matching seat when Jev says the run is not worth the tokens", async () => {
    const server = await listenSystemOne(() => ({
      model: "gliformer-large-v1",
      answers: {
        promptClass: { type: "choice", choice: "work", confidence: 0.91 },
        "seat:a11y": { type: "noul", noul: 0.9 },
        "worth:a11y": { type: "noul", noul: 0.2 },
        "seat:qa": { type: "noul", noul: 0.88 },
        "worth:qa": { type: "noul", noul: 0.8 },
      },
    }));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-jev-worth-"));
    try {
      const harness = parseHarness({
        ...JSON.parse(fs.readFileSync(samplePath, "utf8")),
        jev: { enabled: true, endpoint: server.url },
      });
      applyCompile(dir, harness);
      const hook = path.join(dir, ".claude/hooks/table-prompt-submit.mjs");
      const result = await runHook(
        hook,
        dir,
        {
          cwd: dir,
          session_id: "sess-jev-worth",
          prompt: "move the submit button on the checkout page",
        },
        {
          ...process.env,
          TYPESAFE_API_KEY: "",
          JEV_API_KEY: "",
          JEV_ENDPOINT: "",
          TYPESAFE_BASE_URL: "",
          JEV_MODEL: "",
        },
      );
      expect(result.status, result.stderr).toBe(0);
      const output = JSON.parse(result.stdout) as {
        hookSpecificOutput: { additionalContext: string };
      };
      const context = output.hookSpecificOutput.additionalContext;
      expect(context).toContain("a11y: skip (p=90%) — not worth the tokens");
      expect(context).toContain("qa: spawn (p=88%)");
    } finally {
      await server.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

type SystemOneBody = {
  model?: string;
  questions?: Record<string, { type?: string; instructions?: string; criteria?: { true?: string } }>;
};

function runHook(hook: string, cwd: string, payload: Record<string, unknown>, env: NodeJS.ProcessEnv) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [hook], { cwd, env });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status: status ?? 1, stdout, stderr }));
    child.stdin.end(JSON.stringify(payload));
  });
}

function listenSystemOne(respond: (body: SystemOneBody) => unknown) {
  return new Promise<{ url: string; close: () => Promise<void> }>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== "POST" || req.url !== "/v1/systemone") {
        res.writeHead(404);
        res.end();
        return;
      }
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c as Buffer));
      req.on("end", () => {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as SystemOneBody;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(respond(body)));
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("expected a TCP port"));
        return;
      }
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((done, fail) => server.close((err) => (err ? fail(err) : done()))),
      });
    });
    server.on("error", reject);
  });
}
