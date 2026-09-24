import fs from "node:fs";
import path from "node:path";
import type { Harness } from "@quorum/schema";
import { AGENT_DIRS, TABLE_AGENT_FOOTER } from "./agents.js";
import {
  TABLE_LIB_MJS,
  PROMPT_SUBMIT_MJS,
  STOP_HOOK_MJS,
  renderSettingsJson,
} from "./hooks.js";
import {
  agentFilename,
  mergeClaudeMd,
  renderAgentMarkdown,
  renderClaudeMdBlock,
  renderTableReadme,
} from "./markdown.js";

export type CompiledFile = {
  path: string;
  contents: string;
  mode?: "replace" | "merge-claude" | "merge-settings";
};

export function compileHarness(harness: Harness): CompiledFile[] {
  const files: CompiledFile[] = [
    {
      path: "CLAUDE.md",
      contents: renderClaudeMdBlock(harness),
      mode: "merge-claude",
    },
    {
      path: ".claude/hooks/quorum-lib.mjs",
      contents: TABLE_LIB_MJS,
      mode: "replace",
    },
    {
      path: ".claude/hooks/quorum-prompt-submit.mjs",
      contents: PROMPT_SUBMIT_MJS,
      mode: "replace",
    },
    {
      path: ".claude/hooks/quorum-stop.mjs",
      contents: STOP_HOOK_MJS,
      mode: "replace",
    },
    {
      path: ".claude/settings.json",
      contents: renderSettingsJson(null),
      mode: "merge-settings",
    },
    {
      path: ".quorum/README.md",
      contents: renderTableReadme(),
      mode: "replace",
    },
  ];

  for (const seat of harness.seats) {
    files.push({
      path: `.claude/agents/${agentFilename(seat)}`,
      contents: renderAgentMarkdown(seat),
      mode: "replace",
    });
  }

  return files;
}

export type ApplyResult = {
  written: string[];
  root: string;
};

export function applyCompile(root: string, harness: Harness): ApplyResult {
  const files = compileHarness(harness);
  const written: string[] = [];
  const expectedAgents = new Set(
    harness.seats.map((s) => `.claude/agents/${agentFilename(s)}`),
  );

  for (const file of files) {
    const abs = path.join(root, file.path);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    let contents = file.contents;
    if (file.mode === "merge-claude") {
      const existing = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null;
      contents = mergeClaudeMd(existing, file.contents);
    } else if (file.mode === "merge-settings") {
      const existing = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null;
      contents = renderSettingsJson(existing);
    }
    fs.writeFileSync(abs, contents);
    written.push(file.path);
  }

  const agentsDir = path.join(root, ".claude", "agents");
  if (fs.existsSync(agentsDir)) {
    for (const name of fs.readdirSync(agentsDir)) {
      const rel = `.claude/agents/${name}`;
      if (name.endsWith(".md") && !expectedAgents.has(rel)) {
        const text = fs.readFileSync(path.join(agentsDir, name), "utf8");
        const owned = text.includes(TABLE_AGENT_FOOTER);
        if (owned) fs.unlinkSync(path.join(agentsDir, name));
      }
    }
  }

  const cursorAgents = path.join(root, ".cursor", "agents");
  if (fs.existsSync(cursorAgents)) {
    for (const seat of harness.seats) {
      const name = agentFilename(seat);
      const cursorFile = path.join(cursorAgents, name);
      if (!fs.existsSync(cursorFile)) continue;
      fs.writeFileSync(cursorFile, renderAgentMarkdown(seat));
      written.push(`.cursor/agents/${name}`);
    }
  }

  const skillDir = path.join(root, ".claude", "skills", "quorum-roster");
  if (fs.existsSync(skillDir))
    fs.rmSync(skillDir, { recursive: true, force: true });

  return { written, root };
}

export function protocolFilesPresent(root: string): {
  claudeMd: boolean;
  agents: boolean;
  hooks: boolean;
} {
  const has = (p: string) => fs.existsSync(path.join(root, p));
  const agentFiles = AGENT_DIRS.some((rel) => {
    const dir = path.join(root, rel);
    return has(rel) && fs.readdirSync(dir).some((name) => name.endsWith(".md"));
  });
  return {
    claudeMd:
      has("CLAUDE.md") &&
      fs
        .readFileSync(path.join(root, "CLAUDE.md"), "utf8")
        .includes("BEGIN QUORUM GENERATED"),
    agents: agentFiles,
    hooks:
      has(".claude/hooks/quorum-prompt-submit.mjs") &&
      has(".claude/hooks/quorum-stop.mjs") &&
      has(".claude/settings.json"),
  };
}
