import {
  distinctManagerTitle,
  LOCKED_PROTOCOL_RULES,
  managerBriefIsFilled,
  TABLE_BLOCK_BEGIN,
  TABLE_BLOCK_END,
  type Harness,
  type Seat,
} from "@table/schema";
import { chipById, seatPrompt } from "@table/catalog";

function briefLines(harness: Harness): string[] {
  const prompt = harness.manager.prompt?.trim();
  const title = distinctManagerTitle(harness.manager.title);
  if (prompt) {
    const lines: string[] = [];
    if (title) lines.push(`**Title:** ${title}`);
    lines.push(prompt);
    return lines;
  }
  const b = harness.manager.brief;
  const lines: string[] = [];
  if (title) lines.push(`**Title:** ${title}`);
  if (b.done.trim()) lines.push(`**Done looks like:** ${b.done.trim()}`);
  if (b.decideVsDelegate.trim()) lines.push(`**Decide vs delegate:** ${b.decideVsDelegate.trim()}`);
  if (b.conflictPolicy.trim()) lines.push(`**Conflict policy:** ${b.conflictPolicy.trim()}`);
  if (b.voice.trim()) lines.push(`**Voice:** ${b.voice.trim()}`);
  if (b.nonNegotiables.length > 0) {
    lines.push(`**Non-negotiables (routing weight, not extra seats):**`);
    for (const n of b.nonNegotiables) lines.push(`- ${n}`);
  }
  return lines;
}

function rosterLine(seat: Seat): string {
  const chips = [seat.jobChip, ...seat.functionChips, ...seat.metadataChips]
    .map((id) => chipById(id)?.name ?? id)
    .join(" · ");
  const flag = [seat.jobChip, ...seat.functionChips].some((id) => chipById(id)?.flagForYou);
  const flagNote = flag ? " (flag for you — not approved)" : "";
  return `- **${seat.name}** (${seat.weight}${flagNote}) — ${chips}. When: ${seat.whenToConsider}`;
}

export function renderClaudeMdBlock(harness: Harness): string {
  const filled = managerBriefIsFilled(harness.manager);
  const brief = briefLines(harness);
  const extraTitle = distinctManagerTitle(harness.manager.title);
  const body = [
    TABLE_BLOCK_BEGIN,
    "# Quorum",
    "",
    `You are the **team lead** of this project.${extraTitle ? ` Your title at the table is ${extraTitle}.` : ""}`,
    "",
    filled
      ? "## Team lead brief"
      : "## Team lead brief\n\n_The team lead brief is still a draft. Open Quorum to finish it. Do not invent a personality._",
    filled ? "" : "",
    ...brief,
    "",
    "Your teammates are custom agents under `.claude/agents/`. Roster cards and the consider/skip protocol are injected by Quorum at prompt time (Skill + UserPromptSubmit hook). **Do not copy the protocol into this file.** This block is generated from `.table/harness.json`.",
    "",
    "### Roster",
    harness.seats.length ? harness.seats.map(rosterLine).join("\n") : "_No one seated._",
    "",
    harness.permissions.canTouch.length
      ? `### Can touch\n${harness.permissions.canTouch.map((p) => `- ${p}`).join("\n")}`
      : "",
    "",
    TABLE_BLOCK_END,
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n")
    .trimEnd();
  return `${body}\n`;
}

export function mergeClaudeMd(existing: string | null, block: string): string {
  if (!existing || !existing.trim()) {
    return `${block}\n`;
  }
  const start = existing.indexOf(TABLE_BLOCK_BEGIN);
  const end = existing.indexOf(TABLE_BLOCK_END);
  if (start !== -1 && end !== -1 && end > start) {
    const afterEnd = end + TABLE_BLOCK_END.length;
    const before = existing.slice(0, start).trimEnd();
    const after = existing.slice(afterEnd).replace(/^\n/, "");
    const joined = [before, block.trimEnd(), after.trimStart()].filter((s) => s.length > 0);
    return `${joined.join("\n\n")}\n`;
  }
  return `${existing.trimEnd()}\n\n${block}\n`;
}

export function renderAgentMarkdown(seat: Seat): string {
  const description = `${seat.name} coworker. ${seat.whenToConsider} Weight: ${seat.weight}.`;
  const tools = seat.tools.filter((t) => !/axe|checklist|manual/i.test(t));
  const toolLine = tools.length > 0 ? `tools: ${tools.join(", ")}` : undefined;
  const front = [
    "---",
    `name: ${agentSlug(seat)}`,
    `description: ${yamlEscape(description)}`,
    toolLine,
    "---",
  ]
    .filter(Boolean)
    .join("\n");
  const chips = [seat.jobChip, ...seat.functionChips, ...seat.metadataChips]
    .map((id) => chipById(id))
    .filter((c) => c != null);
  const flag = chips.some((c) => c.flagForYou)
    ? "\n\nFLAG FOR YOU: related templates are reminders, never approval or counsel.\n"
    : "\n";
  const body = `${seatPrompt(seat).trim()}${flag}
When to consider: ${seat.whenToConsider}
Weight: ${seat.weight}
Tools: ${seat.tools.join(", ") || "none listed"}

You report to the team lead. Do not address the user directly. Keep findings short enough to put in the team lead's answer.
`;
  return `${front}\n\n${body}`;
}

export function agentSlug(seat: Seat): string {
  const base = seat.id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return base.slice(0, 40) || "seat";
}

export function agentFilename(seat: Seat): string {
  return `${agentSlug(seat)}.md`;
}

function yamlEscape(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function renderRosterCards(harness: Harness): string {
  if (harness.seats.length === 0) return "_No roster. The team lead works alone._";
  const card = (seat: Seat) => {
    const flag = [seat.jobChip, ...seat.functionChips].some((id) => chipById(id)?.flagForYou);
    return `### ${seat.name} (\`${seat.id}\`)
- weight: ${seat.weight}
- whenToConsider: ${seat.whenToConsider}
- tools: ${seat.tools.join(", ") || "—"}
- agent file: .claude/agents/${agentFilename(seat)}${flag ? "\n- flag for you: never approved" : ""}`;
  };
  return harness.seats.map(card).join("\n\n");
}

export function renderSkillMarkdown(harness: Harness): string {
  return `---
name: table-roster
description: Always-on Quorum roster for this repo. Load on every conversation. Contains teammate cards and the locked consider/skip protocol. The team lead answers; teammates are subagents.
---

# Quorum roster

This skill is generated from \`.table/harness.json\`. Do not edit it by hand.

## Team lead

${briefLines(harness).join("\n") || "_Draft team lead — brief is empty._"}

${renderRosterCards(harness)}

## Locked protocol

${LOCKED_PROTOCOL_RULES}
`;
}

export function renderTableReadme(): string {
  return `# Quorum harness

\`.table/harness.json\` is the source of truth. The Quorum app compiles it into:

- a generated block in \`CLAUDE.md\`
- \`.claude/agents/*.md\` (one file per coworker)
- \`.claude/skills/table-roster/\` (roster cards)
- \`.claude/hooks/table-*.mjs\` plus entries in \`.claude/settings.json\`

The consider/skip protocol is **locked**. It lives in the Skill and the UserPromptSubmit hook, not in the team lead's editable brief.

Runtime events append to \`runs.jsonl\`. Do not treat generated markdown as the model.

To let an open-source System One server (jeff, OpenJev, or anything speaking \`POST /v1/systemone\`) match the roster, set \`"jev": { "enabled": true }\` in \`harness.json\` and run the server on \`http://127.0.0.1:8000\`. Pin a different target with \`jev.endpoint\` / \`jev.model\`, or at runtime with \`JEV_ENDPOINT\` / \`TYPESAFE_BASE_URL\` / \`JEV_MODEL\`. A \`TYPESAFE_API_KEY\` still selects TypeSafe's hosted Jev.
`;
}
