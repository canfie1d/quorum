import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseHarness } from "@table/schema";
import { composeSeat } from "@table/catalog";
import { applyCompile, compileHarness, importAgentsIntoHarness, mergeClaudeMd, renderClaudeMdBlock } from "../src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const samplePath = path.resolve(here, "../../../fixtures/sample/harness.json");
const goldenDir = path.resolve(here, "../../../fixtures/golden");

function sampleHarness() {
  return parseHarness(JSON.parse(fs.readFileSync(samplePath, "utf8")));
}

describe("compiler", () => {
  it("emits CLAUDE.md Table block, agents, skill, and locked hooks", () => {
    const harness = sampleHarness();
    const files = compileHarness(harness);
    const paths = files.map((f) => f.path);
    expect(paths).toContain("CLAUDE.md");
    expect(paths).toContain(".claude/agents/a11y.md");
    expect(paths).toContain(".claude/agents/qa.md");
    expect(paths).toContain(".claude/skills/table-roster/SKILL.md");
    expect(paths).toContain(".claude/hooks/table-prompt-submit.mjs");
    expect(paths).toContain(".claude/hooks/table-stop.mjs");
    expect(paths).toContain(".claude/settings.json");

    const claude = files.find((f) => f.path === "CLAUDE.md")!.contents;
    expect(claude).toContain("BEGIN TABLE GENERATED");
    expect(claude).toContain("Product lead");
    expect(claude).toContain("Do not copy the protocol");
    expect(claude).not.toMatch(/Cap roster spawns at 3/);

    const skill = files.find((f) => f.path === ".claude/skills/table-roster/SKILL.md")!.contents;
    expect(skill).toContain("TABLE PROTOCOL (locked");
    expect(skill).toContain("<!--table:consult");

    const a11y = files.find((f) => f.path === ".claude/agents/a11y.md")!.contents;
    expect(a11y).toContain("gold-path");
    expect(a11y).toContain("stronglyConsider");

    const submit = files.find((f) => f.path === ".claude/hooks/table-prompt-submit.mjs")!.contents;
    expect(submit).toContain("UserPromptSubmit");
    expect(submit).not.toContain("@table/");
  });

  it("matches golden files for the sample harness", () => {
    const harness = sampleHarness();
    const files = compileHarness(harness);
    const interesting = [
      "CLAUDE.md",
      ".claude/agents/a11y.md",
      ".claude/agents/qa.md",
      ".claude/skills/table-roster/SKILL.md",
      ".claude/settings.json",
      ".claude/hooks/table-lib.mjs",
      ".table/README.md",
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
    expect(merged).toContain("BEGIN TABLE GENERATED");
    const twice = mergeClaudeMd(merged, block);
    expect(twice.split("BEGIN TABLE GENERATED").length).toBe(2);
  });

  it("does not name a second title when the manager is team lead", () => {
    const harness = sampleHarness();
    harness.manager.title = "Team lead";
    const block = renderClaudeMdBlock(harness);
    expect(block).toContain("You are the **team lead** of this project.");
    expect(block).not.toMatch(/Your title at the table/);
    expect(block).not.toMatch(/\*\*Title:\*\* Team lead/);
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
    applyCompile(dir, harness);
    expect(fs.existsSync(path.join(dir, ".table", "harness.json"))).toBe(true);
    expect(fs.readFileSync(path.join(dir, ".claude/agents/writer-1.md"), "utf8")).toContain(
      "Custom writer brief",
    );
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
