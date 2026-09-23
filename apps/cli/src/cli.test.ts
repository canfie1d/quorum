import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { answerInterview, composeSeat, startInterview, type InterviewAgentReply } from "@table/catalog";
import { claudeFailureInstructions, claudeInterviewReply, claudeSetupInstructions } from "./interview-agent.js";
import { emptyHarness, type RosterFocus } from "@table/schema";
import { createApp } from "./server.js";
import { grantFileConsent } from "./file-consent.js";
import { appendRun, initHarness, readHarness, writeHarness } from "./fs-store.js";

function useFileConsent(roots: string[] = []): () => void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-consent-"));
  const previous = process.env.TABLE_CONSENT_DIR;
  process.env.TABLE_CONSENT_DIR = dir;
  for (const root of roots) grantFileConsent(root);
  return () => {
    if (previous === undefined) delete process.env.TABLE_CONSENT_DIR;
    else process.env.TABLE_CONSENT_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  };
}

describe("cli app", () => {
  it("exports a hono app factory", () => {
    const app = createApp({ root: "/tmp" });
    expect(typeof app.fetch).toBe("function");
    expect(emptyHarness().version).toBe(1);
  });

  it("returns the folder chosen by the directory picker", async () => {
    const app = createApp(
      { root: "/tmp" },
      {
        pickDirectory: async (defaultPath) => {
          expect(defaultPath).toBeUndefined();
          return { cancelled: false, path: "/Users/me/repos/table" };
        },
      },
    );
    const res = await app.fetch(
      new Request("http://127.0.0.1/api/pick-directory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ defaultPath: "/missing/start" }),
      }),
    );
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({ path: "/Users/me/repos/table" });
  });

  it("reports a dismissed folder picker without changing the project", async () => {
    const app = createApp(
      { root: "/tmp" },
      { pickDirectory: async () => ({ cancelled: true }) },
    );
    const res = await app.fetch(
      new Request("http://127.0.0.1/api/pick-directory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }),
    );
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({ cancelled: true });
  });

  it("pulls .claude/agents into the table on project load", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-cli-sync-"));
    const restoreConsent = useFileConsent([dir]);
    initHarness(dir);
    fs.mkdirSync(path.join(dir, ".claude", "agents"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, ".claude", "agents", "qa.md"),
      `---
name: qa
description: "QA coworker. When behavior could break. Weight: consider."
---

Try to break the happy path.
`,
    );
    const app = createApp({ root: dir });
    const res = await app.fetch(new Request("http://127.0.0.1/api/project"));
    expect(res.ok).toBe(true);
    const body = (await res.json()) as { harness: { seats: Array<{ id: string; name: string }> } };
    expect(body.harness.seats.some((s) => s.id === "qa")).toBe(true);
    restoreConsent();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("checks table load from compiled files and recent work prompts", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-cli-load-"));
    initHarness(dir);
    const harness = readHarness(dir);
    harness.manager = {
      ...harness.manager,
      title: "Tech lead",
      prompt: "Keep scope. Hand craft to teammates.",
    };
    harness.seats = [
      composeSeat({
        id: "qa",
        jobChip: "qa",
        functionChips: [],
        metadataChips: [],
      }),
    ];
    writeHarness(dir, harness);
    appendRun(dir, {
      type: "prompt_class",
      ts: "2026-09-21T14:00:00.000Z",
      runId: "r1",
      class: "work",
      promptExcerpt: "add a failing test for checkout",
    });
    const app = createApp({ root: dir });
    const res = await app.fetch(new Request("http://127.0.0.1/api/load"));
    expect(res.ok).toBe(true);
    const body = (await res.json()) as RosterFocus;
    expect(body.measured).toBe(true);
    expect(body.workSampleCount).toBe(1);
    expect(body.alwaysBreakdown.protocol).toBeGreaterThan(100);
    expect(body.seats[0]?.fileTokens).toBeGreaterThan(50);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("compiles Claude files when the harness is saved", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-cli-save-"));
    const restoreConsent = useFileConsent([dir]);
    initHarness(dir);
    const harness = readHarness(dir);
    harness.manager = {
      ...harness.manager,
      title: "Tech lead",
      prompt: "Keep scope. Hand craft to teammates.",
    };
    const app = createApp({ root: dir });
    const res = await app.fetch(
      new Request("http://127.0.0.1/api/harness", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(harness),
      }),
    );
    expect(res.ok).toBe(true);
    expect(fs.existsSync(path.join(dir, "CLAUDE.md"))).toBe(true);
    expect(fs.existsSync(path.join(dir, ".claude", "skills", "table-roster", "SKILL.md"))).toBe(true);
    restoreConsent();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("copies the team lead into a new project directory", async () => {
    const leadDir = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-store-"));
    const previous = process.env.TABLE_LEAD_DIR;
    process.env.TABLE_LEAD_DIR = leadDir;
    const first = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-a-"));
    const second = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-b-"));
    const alreadySeated = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-c-"));
    try {
      initHarness(first);
      grantFileConsent(first);
      const harness = readHarness(first);
      harness.manager = {
        ...harness.manager,
        title: "Product lead",
        prompt: "Keep scope. Hand craft to teammates.",
      };
      const app = createApp({ root: first });
      const saved = await app.fetch(
        new Request("http://127.0.0.1/api/harness", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(harness),
        }),
      );
      expect(saved.ok).toBe(true);

      grantFileConsent(second);
      const opened = await app.fetch(
        new Request("http://127.0.0.1/api/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: second }),
        }),
      );
      expect(opened.ok).toBe(true);
      const body = (await opened.json()) as {
        harness: { manager: { title: string; prompt: string } };
      };
      expect(body.harness.manager.title).toBe("Product lead");
      expect(body.harness.manager.prompt).toBe("Keep scope. Hand craft to teammates.");
      expect(fs.readFileSync(path.join(second, "CLAUDE.md"), "utf8")).toContain(
        "Keep scope. Hand craft to teammates.",
      );

      initHarness(alreadySeated);
      const local = readHarness(alreadySeated);
      local.manager = {
        ...local.manager,
        title: "Local only",
        prompt: "This project already has a team lead.",
      };
      writeHarness(alreadySeated, local);
      grantFileConsent(alreadySeated);
      const kept = await app.fetch(
        new Request("http://127.0.0.1/api/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: alreadySeated }),
        }),
      );
      const keptBody = (await kept.json()) as { harness: { manager: { prompt: string } } };
      expect(keptBody.harness.manager.prompt).toBe("This project already has a team lead.");
    } finally {
      if (previous === undefined) delete process.env.TABLE_LEAD_DIR;
      else process.env.TABLE_LEAD_DIR = previous;
      fs.rmSync(leadDir, { recursive: true, force: true });
      fs.rmSync(first, { recursive: true, force: true });
      fs.rmSync(second, { recursive: true, force: true });
      fs.rmSync(alreadySeated, { recursive: true, force: true });
    }
  });

  it("remembers the open project's team lead for the next empty directory", async () => {
    const leadDir = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-store-"));
    const previous = process.env.TABLE_LEAD_DIR;
    process.env.TABLE_LEAD_DIR = leadDir;
    const existing = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-existing-"));
    const next = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-next-"));
    try {
      initHarness(existing);
      const harness = readHarness(existing);
      harness.manager = {
        ...harness.manager,
        title: "Tech lead",
        prompt: "Ship the brief you already wrote.",
      };
      writeHarness(existing, harness);
      grantFileConsent(existing);
      const app = createApp({ root: existing });
      const current = await app.fetch(new Request("http://127.0.0.1/api/project"));
      expect(current.ok).toBe(true);

      grantFileConsent(next);
      const opened = await app.fetch(
        new Request("http://127.0.0.1/api/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: next }),
        }),
      );
      expect(opened.ok).toBe(true);
      const body = (await opened.json()) as { harness: { manager: { prompt: string } } };
      expect(body.harness.manager.prompt).toBe("Ship the brief you already wrote.");
    } finally {
      if (previous === undefined) delete process.env.TABLE_LEAD_DIR;
      else process.env.TABLE_LEAD_DIR = previous;
      fs.rmSync(leadDir, { recursive: true, force: true });
      fs.rmSync(existing, { recursive: true, force: true });
      fs.rmSync(next, { recursive: true, force: true });
    }
  });

  it("asks once per folder before creating project files", async () => {
    const restoreConsent = useFileConsent();
    const first = fs.mkdtempSync(path.join(os.tmpdir(), "table-consent-a-"));
    const second = fs.mkdtempSync(path.join(os.tmpdir(), "table-consent-b-"));
    try {
      const app = createApp({ root: first });
      const blocked = await app.fetch(
        new Request("http://127.0.0.1/api/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: first }),
        }),
      );
      expect(blocked.status).toBe(409);
      expect(await blocked.json()).toMatchObject({ needsFileConsent: true });
      expect(fs.existsSync(path.join(first, ".table", "harness.json"))).toBe(false);
      expect(fs.existsSync(path.join(first, "CLAUDE.md"))).toBe(false);

      const allowed = await app.fetch(
        new Request("http://127.0.0.1/api/file-consent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: first }),
        }),
      );
      expect(allowed.ok).toBe(true);

      const opened = await app.fetch(
        new Request("http://127.0.0.1/api/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: first }),
        }),
      );
      expect(opened.ok).toBe(true);
      expect(fs.existsSync(path.join(first, ".table", "harness.json"))).toBe(true);

      const again = await app.fetch(
        new Request("http://127.0.0.1/api/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: first }),
        }),
      );
      expect(again.status).toBe(200);

      const other = await app.fetch(
        new Request("http://127.0.0.1/api/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: second }),
        }),
      );
      expect(other.status).toBe(409);
      expect(fs.existsSync(path.join(second, ".table", "harness.json"))).toBe(false);
    } finally {
      restoreConsent();
      fs.rmSync(first, { recursive: true, force: true });
      fs.rmSync(second, { recursive: true, force: true });
    }
  });

  it("asks the interview agent for the next turn", async () => {
    const started = startInterview({ kind: "manager" });
    const other = started.current?.options.find((opt) => opt.label === "Other")?.id ?? "";
    const thinking = answerInterview(started, other);
    const reply: InterviewAgentReply = {
      done: false,
      question: "Which title is closest?",
      options: [
        { id: "data", label: "Data scientist" },
        { id: "research", label: "Researcher" },
      ],
      prompt: "",
      title: "",
      occupation: "other",
      brief: { done: "", decideVsDelegate: "", conflictPolicy: "", voice: "", nonNegotiables: [] },
      whenToConsider: "",
      weight: "consider",
    };
    const app = createApp(
      { root: "/tmp" },
      {
        runInterviewAgent: async (input) => {
          expect(input.user).toMatch(/Other/);
          expect(input.system).not.toMatch(/When a change is done/);
          return reply;
        },
      },
    );
    const res = await app.fetch(
      new Request("http://127.0.0.1/api/interview/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(thinking),
      }),
    );
    expect(res.ok).toBe(true);
    const next = (await res.json()) as { status: string; current: { agentText: string } | null };
    expect(next.status).toBe("asking");
    expect(next.current?.agentText).toBe("Which title is closest?");
  });
});

describe("interview agent output", () => {
  it("reads structured output from a Claude print result", () => {
    const reply = claudeInterviewReply(
      JSON.stringify({
        type: "result",
        is_error: false,
        result: "ignored",
        structured_output: {
          done: true,
          question: "",
          options: [],
          prompt: "You are the team lead of this table.",
          title: "",
          occupation: "other",
          brief: { done: "", decideVsDelegate: "", conflictPolicy: "", voice: "", nonNegotiables: [] },
          whenToConsider: "",
          weight: "consider",
        },
      }),
    );
    expect(reply.prompt).toBe("You are the team lead of this table.");
  });

  it("tells you how to install and sign in when Claude isn't set up", () => {
    expect(() =>
      claudeInterviewReply(
        JSON.stringify({
          is_error: true,
          result: "Not logged in · Please run /login",
          type: "result",
        }),
      ),
    ).toThrow(claudeSetupInstructions());
    expect(claudeFailureInstructions("spawn claude ENOENT", "ENOENT")).toBe(claudeSetupInstructions());
    expect(claudeFailureInstructions("claude: command not found")).toContain("claude auth login");
    expect(claudeFailureInstructions("The interviewer didn't answer.")).toBeNull();
  });
});
