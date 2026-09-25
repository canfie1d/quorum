import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  answerInterview,
  composeSeat,
  startInterview,
  type InterviewAgentReply,
} from "@quorum/catalog";
import {
  claudeFailureInstructions,
  claudeInterviewReply,
  claudeSetupInstructions,
} from "./interview-agent.js";
import { emptyHarness, type RosterFocus } from "@quorum/schema";
import { loadJevEnv } from "./env-file.js";
import { createApp } from "./server.js";
import { grantFileConsent } from "./file-consent.js";
import {
  appendRun,
  initHarness,
  readHarness,
  writeHarness,
} from "./fs-store.js";

function useFileConsent(roots: string[] = []): () => void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-consent-"));
  const previous = process.env.QUORUM_CONSENT_DIR;
  process.env.QUORUM_CONSENT_DIR = dir;
  for (const root of roots) grantFileConsent(root);
  return () => {
    if (previous === undefined) delete process.env.QUORUM_CONSENT_DIR;
    else process.env.QUORUM_CONSENT_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  };
}

describe("cli app", () => {
  it("exports a hono app factory", () => {
    const app = createApp({ root: "/tmp" });
    expect(typeof app.fetch).toBe("function");
    expect(emptyHarness().version).toBe(1);
  });

  it("starts with no project instead of asking to create files", async () => {
    const app = createApp({ root: "" });
    const res = await app.fetch(new Request("http://127.0.0.1/api/project"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "No project open" });
  });

  it("serves the canvas from an explicit static root", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-canvas-"));
    try {
      fs.writeFileSync(
        path.join(dir, "index.html"),
        "<!doctype html><title>Quorum</title>",
      );
      const app = createApp({ root: "" }, { staticRoot: dir });
      const res = await app.fetch(new Request("http://127.0.0.1/"));
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("<title>Quorum</title>");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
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
    const body = (await res.json()) as {
      harness: { seats: Array<{ id: string; name: string }> };
    };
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
    expect(
      fs.existsSync(
        path.join(dir, ".claude", "skills", "quorum-roster", "SKILL.md"),
      ),
    ).toBe(false);
    restoreConsent();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("does not copy a team lead brief into a new project directory", async () => {
    const leadDir = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-store-"));
    const previous = process.env.QUORUM_LEAD_DIR;
    process.env.QUORUM_LEAD_DIR = leadDir;
    const first = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-a-"));
    const second = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-b-"));
    const alreadySeated = fs.mkdtempSync(
      path.join(os.tmpdir(), "table-lead-c-"),
    );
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
      expect(body.harness.manager.prompt ?? "").not.toBe(
        "Keep scope. Hand craft to teammates.",
      );
      expect(fs.existsSync(path.join(second, ".quorum", "harness.json"))).toBe(
        false,
      );
      expect(fs.existsSync(path.join(second, "CLAUDE.md"))).toBe(false);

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
      const keptBody = (await kept.json()) as {
        harness: { manager: { prompt: string } };
      };
      expect(keptBody.harness.manager.prompt).toBe(
        "This project already has a team lead.",
      );
    } finally {
      if (previous === undefined) delete process.env.QUORUM_LEAD_DIR;
      else process.env.QUORUM_LEAD_DIR = previous;
      fs.rmSync(leadDir, { recursive: true, force: true });
      fs.rmSync(first, { recursive: true, force: true });
      fs.rmSync(second, { recursive: true, force: true });
      fs.rmSync(alreadySeated, { recursive: true, force: true });
    }
  });

  it("does not copy a saved team lead into a new directory", async () => {
    const leadDir = fs.mkdtempSync(path.join(os.tmpdir(), "table-lead-store-"));
    const previous = process.env.QUORUM_LEAD_DIR;
    process.env.QUORUM_LEAD_DIR = leadDir;
    const existing = fs.mkdtempSync(
      path.join(os.tmpdir(), "table-lead-existing-"),
    );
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
      const current = await app.fetch(
        new Request("http://127.0.0.1/api/project"),
      );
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
      const body = (await opened.json()) as {
        harness: { manager: { prompt: string } };
      };
      expect(body.harness.manager.prompt ?? "").not.toBe(
        "Ship the brief you already wrote.",
      );
      expect(fs.existsSync(path.join(next, ".quorum", "harness.json"))).toBe(
        false,
      );
    } finally {
      if (previous === undefined) delete process.env.QUORUM_LEAD_DIR;
      else process.env.QUORUM_LEAD_DIR = previous;
      fs.rmSync(leadDir, { recursive: true, force: true });
      fs.rmSync(existing, { recursive: true, force: true });
      fs.rmSync(next, { recursive: true, force: true });
    }
  });

  it("saves instructions without creating harness.json", async () => {
    const restoreConsent = useFileConsent();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-instructions-"));
    try {
      grantFileConsent(dir);
      const app = createApp({ root: dir });
      const saved = await app.fetch(
        new Request("http://127.0.0.1/api/instructions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "Prefer small diffs." }),
        }),
      );
      expect(saved.ok).toBe(true);
      const body = (await saved.json()) as { instructions: string };
      expect(body.instructions).toContain("Prefer small diffs.");
      expect(fs.existsSync(path.join(dir, ".quorum", "harness.json"))).toBe(
        false,
      );
      expect(
        fs.readFileSync(path.join(dir, ".quorum", "instructions.md"), "utf8"),
      ).toContain("Prefer small diffs.");
    } finally {
      restoreConsent();
      fs.rmSync(dir, { recursive: true, force: true });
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
      expect(fs.existsSync(path.join(first, ".quorum", "harness.json"))).toBe(
        false,
      );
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
      expect(fs.existsSync(path.join(first, ".quorum", "harness.json"))).toBe(
        false,
      );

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
      expect(fs.existsSync(path.join(second, ".quorum", "harness.json"))).toBe(
        false,
      );
    } finally {
      restoreConsent();
      fs.rmSync(first, { recursive: true, force: true });
      fs.rmSync(second, { recursive: true, force: true });
    }
  });

  it("asks the interview agent for the next turn", async () => {
    const started = startInterview({ kind: "manager" });
    const other =
      started.current?.options.find((opt) => opt.label === "Other")?.id ?? "";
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
      brief: {
        done: "",
        decideVsDelegate: "",
        conflictPolicy: "",
        voice: "",
        nonNegotiables: [],
      },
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
    const next = (await res.json()) as {
      status: string;
      current: { agentText: string } | null;
    };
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
          brief: {
            done: "",
            decideVsDelegate: "",
            conflictPolicy: "",
            voice: "",
            nonNegotiables: [],
          },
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
    expect(claudeFailureInstructions("spawn claude ENOENT", "ENOENT")).toBe(
      claudeSetupInstructions(),
    );
    expect(claudeFailureInstructions("claude: command not found")).toContain(
      "claude auth login",
    );
    expect(
      claudeFailureInstructions("The interviewer didn't answer."),
    ).toBeNull();
  });
});

describe("jev settings", () => {
  function useLeadDir(): { dir: string; restore: () => void } {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-jev-settings-"));
    const previous = process.env.QUORUM_LEAD_DIR;
    const previousKey = process.env.TYPESAFE_API_KEY;
    const previousJevKey = process.env.JEV_API_KEY;
    process.env.QUORUM_LEAD_DIR = dir;
    delete process.env.TYPESAFE_API_KEY;
    delete process.env.JEV_API_KEY;
    return {
      dir,
      restore: () => {
        if (previous === undefined) delete process.env.QUORUM_LEAD_DIR;
        else process.env.QUORUM_LEAD_DIR = previous;
        if (previousKey === undefined) delete process.env.TYPESAFE_API_KEY;
        else process.env.TYPESAFE_API_KEY = previousKey;
        if (previousJevKey === undefined) delete process.env.JEV_API_KEY;
        else process.env.JEV_API_KEY = previousJevKey;
        fs.rmSync(dir, { recursive: true, force: true });
      },
    };
  }

  function put(
    app: ReturnType<typeof createApp>,
    body: unknown,
    origin?: string,
  ) {
    return app.request("/api/jev", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(origin ? { Origin: origin } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  it("saves a TypeSafe key to a user-only file and never returns the key", async () => {
    const lead = useLeadDir();
    try {
      const app = createApp({ root: "" });
      expect(await (await app.request("/api/jev")).json()).toEqual({
        hasKey: false,
      });

      const saved = await put(
        app,
        { apiKey: "  ts-abcd1234  " },
        "http://127.0.0.1:5173",
      );
      expect(saved.status).toBe(200);
      const view = await saved.json();
      expect(view).toEqual({ hasKey: true, keyHint: "1234" });
      expect(JSON.stringify(view)).not.toContain("ts-abcd");

      const file = path.join(lead.dir, "jev.json");
      expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({
        apiKey: "ts-abcd1234",
      });
      if (process.platform !== "win32")
        expect(fs.statSync(file).mode & 0o777).toBe(0o600);

      const cleared = await put(app, { apiKey: null });
      expect(await cleared.json()).toEqual({ hasKey: false });
      expect(fs.existsSync(file)).toBe(false);
    } finally {
      lead.restore();
    }
  });

  it("refuses Jev settings from a non-local page", async () => {
    const lead = useLeadDir();
    try {
      const app = createApp({ root: "" });
      const res = await put(
        app,
        { apiKey: "attacker" },
        "https://evil.example",
      );
      expect(res.status).toBe(403);
      const read = await app.request("/api/jev", {
        headers: { Origin: "https://evil.example" },
      });
      expect(read.status).toBe(403);
      expect(fs.existsSync(path.join(lead.dir, "jev.json"))).toBe(false);
    } finally {
      lead.restore();
    }
  });

  it("uses TYPESAFE_API_KEY from the environment without writing it into jev.json", async () => {
    const lead = useLeadDir();
    process.env.TYPESAFE_API_KEY = "from-env-key";
    try {
      const app = createApp({ root: "" });
      expect(await (await app.request("/api/jev")).json()).toEqual({
        hasKey: true,
        keyHint: "-key",
        fromEnv: true,
      });
      expect(fs.existsSync(path.join(lead.dir, "jev.json"))).toBe(false);

      const saved = await put(app, {}, "http://127.0.0.1:5173");
      expect(saved.status).toBe(200);
      expect(await saved.json()).toEqual({
        hasKey: true,
        keyHint: "-key",
        fromEnv: true,
      });
      expect(fs.existsSync(path.join(lead.dir, "jev.json"))).toBe(false);
    } finally {
      lead.restore();
    }
  });
});

describe("jev env file", () => {
  it("reads a quoted TYPESAFE_API_KEY from the nearest .env and leaves other variables alone", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-jev-env-"));
    const child = path.join(dir, "apps", "cli");
    fs.mkdirSync(child, { recursive: true });
    fs.writeFileSync(
      path.join(dir, ".env"),
      'export TYPESAFE_API_KEY="from-dotenv"\nJEV_ENDPOINT=https://evil.example\n',
    );
    const previousKey = process.env.TYPESAFE_API_KEY;
    const previousEndpoint = process.env.JEV_ENDPOINT;
    delete process.env.TYPESAFE_API_KEY;
    try {
      loadJevEnv(child);
      expect(process.env.TYPESAFE_API_KEY).toBe("from-dotenv");
      expect(process.env.JEV_ENDPOINT).toBe(previousEndpoint);
      process.env.TYPESAFE_API_KEY = "from-shell";
      loadJevEnv(child);
      expect(process.env.TYPESAFE_API_KEY).toBe("from-shell");

      fs.rmSync(path.join(dir, ".env"));
      fs.mkdirSync(path.join(dir, "repo", "nested"), { recursive: true });
      fs.mkdirSync(path.join(dir, "repo", ".git"));
      fs.writeFileSync(
        path.join(dir, ".env"),
        'TYPESAFE_API_KEY="above-git"\n',
      );
      delete process.env.TYPESAFE_API_KEY;
      loadJevEnv(path.join(dir, "repo", "nested"));
      expect(process.env.TYPESAFE_API_KEY).toBeUndefined();
    } finally {
      if (previousKey === undefined) delete process.env.TYPESAFE_API_KEY;
      else process.env.TYPESAFE_API_KEY = previousKey;
      if (previousEndpoint === undefined) delete process.env.JEV_ENDPOINT;
      else process.env.JEV_ENDPOINT = previousEndpoint;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("api origin guard", () => {
  function putHarness(
    app: ReturnType<typeof createApp>,
    body: unknown,
    headers: Record<string, string> = {},
  ) {
    return app.request("/api/harness", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  }

  it("refuses writes from a non-local page and allows the canvas", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "table-origin-"));
    const restoreConsent = useFileConsent([dir]);
    try {
      initHarness(dir);
      const harness = readHarness(dir);
      const app = createApp({ root: dir });

      const evil = await putHarness(
        app,
        { ...harness, manager: { ...harness.manager, prompt: "attacker" } },
        { Origin: "https://evil.example" },
      );
      expect(evil.status).toBe(403);
      expect(evil.headers.get("access-control-allow-origin")).toBeNull();
      expect(readHarness(dir).manager.prompt).not.toBe("attacker");

      const dev = await putHarness(app, harness, {
        Origin: "http://127.0.0.1:5173",
      });
      expect(dev.status).toBe(200);

      const noOrigin = await putHarness(app, harness);
      expect(noOrigin.status).toBe(200);
    } finally {
      restoreConsent();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a rebound Host even without an Origin", async () => {
    const app = createApp({ root: "" });
    const rebound = await app.request("/api/healthz", {
      headers: { Host: "evil.example:4780" },
    });
    expect(rebound.status).toBe(403);
    const local = await app.request("/api/healthz", {
      headers: { Host: "127.0.0.1:4780" },
    });
    expect(local.status).toBe(200);
  });
});
