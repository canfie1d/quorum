import {
  TABLE_BLOCK_BEGIN,
  TABLE_BLOCK_END,
  type Harness,
  type Seat,
} from "@quorum/schema";
import { chipById, seatPrompt } from "@quorum/catalog";

export function renderClaudeMdBlock(_harness: Harness): string {
  const body = [
    TABLE_BLOCK_BEGIN,
    "# Quorum",
    "",
    "Your teammates are custom agents under `.claude/agents/`. Quorum reads and writes that folder. On each prompt a hook builds a roster from those files and injects it with the consider/skip protocol. **Do not copy the protocol into this file.**",
    "",
    TABLE_BLOCK_END,
  ].join("\n");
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
    const joined = [before, block.trimEnd(), after.trimStart()].filter(
      (s) => s.length > 0,
    );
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
  const flag =
    chips.some((c) => c.flagForYou) ?
      "\n\nFLAG FOR YOU: related templates are reminders, never approval or counsel.\n"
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

export function renderTableReadme(): string {
  return `# Quorum

\`.claude/agents/\` is the table. Quorum reads those files and writes them back. It also compiles:

- a pointer in \`CLAUDE.md\`
- \`.claude/hooks/quorum-*.mjs\` plus entries in \`.claude/settings.json\`

Roster cards are not stored here. On each prompt the UserPromptSubmit hook builds them from the agent files and injects them with the locked consider/skip protocol.

Optional instructions live in \`.quorum/instructions.md\`. When that file has text, the same hook adds it to the system prompt.

Runtime events append to \`runs.jsonl\`.

The roster hooks always ask a System One server at \`http://127.0.0.1:8000\` (jeff, OpenJev, or anything speaking \`POST /v1/systemone\`). The Quorum desktop app starts that server. Pin another target with \`JEV_ENDPOINT\` / \`TYPESAFE_BASE_URL\` / \`JEV_MODEL\`. A \`TYPESAFE_API_KEY\` still selects TypeSafe's hosted Jev.
`;
}
