import {
  LOCKED_PROTOCOL_RULES,
  managerBriefIsFilled,
  TABLE_BLOCK_BEGIN,
  TABLE_BLOCK_END,
  type Harness,
  type Seat,
} from "@table/schema";
import { chipById, seatPrompt } from "@table/catalog";

function briefLines(harness: Harness): string[] {
  const b = harness.manager.brief;
  const lines: string[] = [];
  if (harness.manager.title.trim()) lines.push(`**Title:** ${harness.manager.title.trim()}`);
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
  return `- **${seat.name}** (${seat.placement}, ${seat.weight}${flagNote}) — ${chips}. When: ${seat.whenToConsider}`;
}

export function renderClaudeMdBlock(harness: Harness): string {
  const seated = harness.seats.filter((s) => s.placement === "seated");
  const bench = harness.seats.filter((s) => s.placement === "bench");
  const filled = managerBriefIsFilled(harness.manager);
  const brief = briefLines(harness);
  const body = [
    TABLE_BLOCK_BEGIN,
    "# Table",
    "",
    `You are **12**, the manager of this project.${harness.manager.title.trim() ? ` Your title at the table is ${harness.manager.title.trim()}.` : ""}`,
    "",
    filled
      ? "## Manager brief"
      : "## Manager brief\n\n_12 is still a draft. Open Table to finish the brief. Do not invent a personality._",
    filled ? "" : "",
    ...brief,
    "",
    "Your teammates are custom agents under `.claude/agents/`. Roster cards and the consider/skip protocol are injected by Table at prompt time (Skill + UserPromptSubmit hook). **Do not copy the protocol into this file.** This block is generated from `.table/harness.json`.",
    "",
    "### Seated",
    seated.length ? seated.map(rosterLine).join("\n") : "_No one seated._",
    "",
    "### Bench",
    bench.length ? bench.map(rosterLine).join("\n") : "_Bench is empty._",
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

You report to 12. Do not address the user directly. Keep findings short enough to put in 12's answer.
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
  if (harness.seats.length === 0) return "_No roster. 12 works alone._";
  const seated = harness.seats.filter((s) => s.placement === "seated");
  const bench = harness.seats.filter((s) => s.placement === "bench");
  const card = (seat: Seat) => {
    const flag = [seat.jobChip, ...seat.functionChips].some((id) => chipById(id)?.flagForYou);
    return `### ${seat.name} (\`${seat.id}\`)
- placement: ${seat.placement}
- weight: ${seat.weight}
- whenToConsider: ${seat.whenToConsider}
- tools: ${seat.tools.join(", ") || "—"}
- agent file: .claude/agents/${agentFilename(seat)}${flag ? "\n- flag for you: never approved" : ""}`;
  };
  return [
    seated.length ? `## Seated\n\n${seated.map(card).join("\n\n")}` : "",
    bench.length ? `## Bench\n\n${bench.map(card).join("\n\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function renderSkillMarkdown(harness: Harness): string {
  return `---
name: table-roster
description: Always-on Table roster for this repo. Load on every conversation. Contains teammate cards and the locked consider/skip protocol. 12 answers; teammates are subagents.
---

# Table roster

This skill is generated from \`.table/harness.json\`. Do not edit it by hand.

## Manager (12)

${briefLines(harness).join("\n") || "_Draft 12 — brief is empty._"}

${renderRosterCards(harness)}

## Locked protocol

${LOCKED_PROTOCOL_RULES}
`;
}

export function renderTableReadme(): string {
  return `# Table harness

\`.table/harness.json\` is the source of truth. The Table app compiles it into:

- a generated block in \`CLAUDE.md\`
- \`.claude/agents/*.md\` (one file per seated/bench coworker)
- \`.claude/skills/table-roster/\` (roster cards)
- \`.claude/hooks/table-*.mjs\` plus entries in \`.claude/settings.json\`

The consider/skip protocol is **locked**. It lives in the Skill and the UserPromptSubmit hook, not in 12's editable brief.

Runtime events append to \`runs.jsonl\`. Do not treat generated markdown as the model.
`;
}
