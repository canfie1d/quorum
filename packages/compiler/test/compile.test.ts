import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseHarness } from "@quorum/schema";
import { composeSeat } from "@quorum/catalog";
import {
  applyCompile,
  compileHarness,
  importAgentsIntoHarness,
  mergeClaudeMd,
  renderClaudeMdBlock,
} from "../src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const samplePath = path.resolve(here, "../../../fixtures/sample/harness.json");
const goldenDir = path.resolve(here, "../../../fixtures/golden");

function sampleHarness() {
  return parseHarness(JSON.parse(fs.readFileSync(samplePath, "utf8")));
}

describe("compiler", () => {
  it("emits a CLAUDE.md pointer, agents, and locked hooks", () => {
    const harness = sampleHarness();
    const files = compileHarness(harness);
    const paths = files.map((f) => f.path);
    expect(paths).toContain("CLAUDE.md");
    expect(paths).toContain(".claude/agents/a11y.md");
    expect(paths).toContain(".claude/agents/qa.md");
    expect(paths).not.toContain(".claude/skills/quorum-roster/SKILL.md");
    expect(paths).toContain(".claude/hooks/quorum-prompt-submit.mjs");
    expect(paths).toContain(".claude/hooks/quorum-stop.mjs");
    expect(paths).toContain(".claude/settings.json");

    const claude = files.find((f) => f.path === "CLAUDE.md")!.contents;
    expect(claude).toContain("BEGIN QUORUM GENERATED");
    expect(claude).toContain(".claude/agents/");
    expect(claude).toContain("Do not copy the protocol");
    expect(claude).not.toContain("### Roster");
    expect(claude).not.toMatch(/Cap roster spawns at 3/);

    const a11y = files.find(
      (f) => f.path === ".claude/agents/a11y.md",
    )!.contents;
    expect(a11y).toContain("gold-path");
    expect(a11y).toContain("stronglyConsider");

    const submit = files.find(
      (f) => f.path === ".claude/hooks/quorum-prompt-submit.mjs",
    )!.contents;
    expect(submit).toContain("UserPromptSubmit");
    expect(submit).toContain("loadAgentSeats");
    expect(submit).not.toContain("@quorum/");
  });

  it("matches golden files for the sample harness", () => {
    const harness = sampleHarness();
    const files = compileHarness(harness);
    const interesting = [
      "CLAUDE.md",
      ".claude/agents/a11y.md",
      ".claude/agents/qa.md",
      ".claude/settings.json",
      ".claude/hooks/quorum-lib.mjs",
      ".quorum/README.md",
    ];
    for (const rel of interesting) {
      const got = files.find((f) => f.path === rel)?.contents;
      expect(got, rel).toBeTruthy();
      const goldenPath = path.join(goldenDir, rel);
      const expected = fs.readFileSync(goldenPath, "utf8");
      expect(got).toBe(expected);
    }
  });

  it("merges the Table block in an existing CLAUDE.md", () => {
    const block = renderClaudeMdBlock(sampleHarness());
    const existing = "# Hello\n\nUser notes stay.\n";
    const merged = mergeClaudeMd(existing, block);
    expect(merged).toContain("# Hello");
    expect(merged).toContain("User notes stay.");
    expect(merged).toContain("BEGIN QUORUM GENERATED");
    const twice = mergeClaudeMd(merged, block);
    expect(twice.split("BEGIN QUORUM GENERATED").length).toBe(2);
  });

  it("points CLAUDE.md at the agents folder", () => {
    const block = renderClaudeMdBlock(sampleHarness());
    expect(block).toContain(".claude/agents/");
    expect(block).not.toContain("### Roster");
    expect(block).not.toContain("Team lead brief");
  });

  it("writes files into a repo and keeps forked prompts", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-compile-"));
    const harness = sampleHarness();
    const forked = composeSeat({
      id: "writer-1",
      jobChip: "writer",
      promptMode: "fork",
      promptBody: "Custom writer brief. Do not invent slogans.",
    });
    harness.seats.push(forked);
    fs.mkdirSync(path.join(dir, ".claude", "skills", "quorum-roster"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(dir, ".claude", "skills", "quorum-roster", "SKILL.md"),
      "stale cards\n",
    );
    applyCompile(dir, harness);
    expect(fs.existsSync(path.join(dir, ".quorum", "harness.json"))).toBe(false);
    expect(
      fs.existsSync(
        path.join(dir, ".claude", "skills", "quorum-roster", "SKILL.md"),
      ),
    ).toBe(false);
    expect(
      fs.readFileSync(path.join(dir, ".claude/agents/writer-1.md"), "utf8"),
    ).toContain("Custom writer brief");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("round-trips compiled agents without rewriting seats", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-sync-"));
    const harness = sampleHarness();
    applyCompile(dir, harness);
    const pulled = importAgentsIntoHarness(dir, harness);
    expect(pulled.added).toEqual([]);
    expect(pulled.updated).toEqual([]);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("imports a foreign agent file as a seat", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-import-"));
    const harness = sampleHarness();
    applyCompile(dir, harness);
    fs.writeFileSync(
      path.join(dir, ".claude/agents/researcher.md"),
      `---
name: researcher
description: "Research coworker. When the brief needs sources. Weight: consider."
---

Read the repo and cite what you find.
`,
    );
    const pulled = importAgentsIntoHarness(dir, harness);
    expect(pulled.added).toEqual(["researcher"]);
    const seat = pulled.harness.seats.find((s) => s.id === "researcher");
    expect(seat?.name).toBe("Research");
    expect(seat?.promptBody).toContain("cite what you find");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("imports an agent that only exists in .cursor/agents", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-cursor-import-"));
    const harness = sampleHarness();
    applyCompile(dir, harness);
    fs.mkdirSync(path.join(dir, ".cursor", "agents"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, ".cursor", "agents", "researcher.md"),
      `---
name: researcher
description: "Research coworker. When the brief needs sources. Weight: consider."
---

Read the repo and cite what you find.
`,
    );
    const pulled = importAgentsIntoHarness(dir, harness);
    expect(pulled.added).toEqual(["researcher"]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
