import fs from "node:fs";
import path from "node:path";
import type { Harness } from "@table/schema";
import { TABLE_LIB_MJS, PROMPT_SUBMIT_MJS, STOP_HOOK_MJS, renderSettingsJson } from "./hooks.js";
import {
  agentFilename,
  mergeClaudeMd,
  renderAgentMarkdown,
  renderClaudeMdBlock,
  renderSkillMarkdown,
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
      path: ".claude/skills/table-roster/SKILL.md",
      contents: renderSkillMarkdown(harness),
      mode: "replace",
    },
    {
      path: ".claude/hooks/table-lib.mjs",
      contents: TABLE_LIB_MJS,
      mode: "replace",
    },
    {
      path: ".claude/hooks/table-prompt-submit.mjs",
      contents: PROMPT_SUBMIT_MJS,
      mode: "replace",
    },
    {
      path: ".claude/hooks/table-stop.mjs",
      contents: STOP_HOOK_MJS,
      mode: "replace",
    },
    {
      path: ".claude/settings.json",
      contents: renderSettingsJson(null),
      mode: "merge-settings",
    },
    {
      path: ".table/README.md",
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
      if (!expectedAgents.has(rel) && name.endsWith(".md")) {
        // Leave unknown agents; Table only owns files it compiled that disappeared from harness.
        const owned = fs.readFileSync(path.join(agentsDir, name), "utf8").includes("You report to 12.");
        if (owned && !expectedAgents.has(rel)) {
          fs.unlinkSync(path.join(agentsDir, name));
        }
      }
    }
  }

  const harnessPath = path.join(root, ".table", "harness.json");
  fs.mkdirSync(path.dirname(harnessPath), { recursive: true });
  fs.writeFileSync(harnessPath, `${JSON.stringify(harness, null, 2)}\n`);
  written.push(".table/harness.json");

  return { written, root };
}

export function protocolFilesPresent(root: string): {
  claudeMd: boolean;
  agents: boolean;
  skill: boolean;
  hooks: boolean;
} {
  const has = (p: string) => fs.existsSync(path.join(root, p));
  const agentsDir = path.join(root, ".claude", "agents");
  const agentFiles = has(".claude/agents")
    ? fs.readdirSync(agentsDir).filter((n) => n.endsWith(".md"))
    : [];
  return {
    claudeMd: has("CLAUDE.md") && fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8").includes("BEGIN TABLE GENERATED"),
    agents: agentFiles.length > 0,
    skill: has(".claude/skills/table-roster/SKILL.md"),
    hooks:
      has(".claude/hooks/table-prompt-submit.mjs") &&
      has(".claude/hooks/table-stop.mjs") &&
      has(".claude/settings.json"),
  };
}
