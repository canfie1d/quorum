import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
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
});
