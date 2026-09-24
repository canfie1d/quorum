import fs from "node:fs";
import path from "node:path";
import {
  composeSeat,
  inferJobChipFromTitle,
  chipById,
  CATALOG_CHIPS,
  seatPrompt,
} from "@quorum/catalog";
import type { Harness, Seat, Weight } from "@quorum/schema";
import { agentFilename, renderAgentMarkdown } from "./markdown.js";

export const TABLE_FOOTER = "You report to the team lead.";
export const TABLE_AGENT_FOOTER = TABLE_FOOTER;

export type ParsedAgent = {
  slug: string;
  name: string;
  description: string;
  tools: string[];
  prompt: string;
  whenToConsider: string;
  weight: Weight;
};

export type AgentSyncResult = {
  harness: Harness;
  added: string[];
  updated: string[];
};

export const AGENT_DIRS = [".claude/agents", ".cursor/agents"] as const;
export type AgentDir = (typeof AGENT_DIRS)[number];

export type AgentFile = {
  filename: string;
  contents: string;
  dir: AgentDir;
  mtimeMs: number;
};

export function agentsDir(root: string): string {
  return path.join(root, ".claude", "agents");
}

export function listAgentFiles(root: string): AgentFile[] {
  const files: AgentFile[] = [];
  for (const dir of AGENT_DIRS) {
    const abs = path.join(root, dir);
    if (!fs.existsSync(abs)) continue;
    for (const filename of fs.readdirSync(abs).filter((name) => name.endsWith(".md")).sort()) {
      const filePath = path.join(abs, filename);
      files.push({
        filename,
        contents: fs.readFileSync(filePath, "utf8"),
        dir,
        mtimeMs: fs.statSync(filePath).mtimeMs,
      });
    }
  }
  return files;
}

export function parseAgentMarkdown(filename: string, contents: string): ParsedAgent {
  const slug = filename.replace(/\.md$/i, "").replace(/^-|-$/g, "") || "seat";
  const { data, body } = parseFrontmatter(contents);
  const description = data.description ?? "";
  const tools = parseTools(data.tools ?? "");
  const meta = splitBodyMeta(body);
  const fromDescription = parseDescription(description);
  const weight = parseWeight(meta.weight ?? fromDescription.weight) ?? "consider";
  const whenToConsider =
    meta.whenToConsider?.trim() ||
    fromDescription.whenToConsider.trim() ||
    description.trim() ||
    "When this coworker's expertise is relevant.";
  const name =
    fromDescription.name.trim() ||
    titleFromSlug(data.name || slug);
  if (meta.tools.length > 0 && tools.length === 0) {
    tools.push(...meta.tools);
  }
  return {
    slug: sanitizeSlug(data.name || slug),
    name,
    description,
    tools,
    prompt: meta.prompt.trim(),
    whenToConsider,
    weight,
  };
}

export function seatFromParsedAgent(parsed: ParsedAgent): Seat {
  const chips = inferChips(parsed.slug, parsed.name, `${parsed.name} ${parsed.description} ${parsed.prompt}`);
  return composeSeat({
    id: parsed.slug,
    name: parsed.name,
    jobChip: chips.jobChip,
    functionChips: chips.functionChips,
    metadataChips: chips.metadataChips,
    weight: parsed.weight,
    tools: parsed.tools,
    whenToConsider: parsed.whenToConsider,
    promptMode: parsed.prompt ? "fork" : "template",
    promptBody: parsed.prompt || undefined,
  });
}

export function importAgentsIntoHarness(root: string, harness: Harness): AgentSyncResult {
  const grouped = new Map<string, AgentFile[]>();
  for (const file of listAgentFiles(root)) {
    const list = grouped.get(file.filename) ?? [];
    list.push(file);
    grouped.set(file.filename, list);
  }
  const byFile = new Map(harness.seats.map((seat) => [agentFilename(seat), seat]));
  const added: string[] = [];
  const updated: string[] = [];
  const nextSeats: Seat[] = [...harness.seats];

  for (const filename of [...grouped.keys()].sort()) {
    const file = chooseAgentFile(grouped.get(filename) ?? []);
    if (!file) continue;
    const existing = byFile.get(file.filename);
    const parsed = parseAgentMarkdown(file.filename, file.contents);
    if (!existing) {
      const seat = seatFromParsedAgent(parsed);
      nextSeats.push(seat);
      byFile.set(file.filename, seat);
      added.push(seat.id);
      continue;
    }
    if (file.contents === renderAgentMarkdown(existing)) continue;
    const merged = applyParsedAgent(existing, parsed);
    if (syncKey(merged) === syncKey(existing)) continue;
    const index = nextSeats.findIndex((seat) => seat.id === existing.id);
    if (index >= 0) nextSeats[index] = merged;
    updated.push(existing.id);
  }

  if (added.length === 0 && updated.length === 0) {
    return { harness, added, updated };
  }
  return {
    harness: { ...harness, seats: nextSeats },
    added,
    updated,
  };
}

export function unlinkSeatAgent(root: string, seat: Seat): void {
  const filename = agentFilename(seat);
  for (const dir of AGENT_DIRS) {
    const file = path.join(root, dir, filename);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}

function chooseAgentFile(candidates: AgentFile[]): AgentFile | undefined {
  return [...candidates].sort((a, b) => {
    if (b.mtimeMs !== a.mtimeMs) return b.mtimeMs - a.mtimeMs;
    if (a.dir === b.dir) return 0;
    return a.dir === ".claude/agents" ? -1 : 1;
  })[0];
}

function applyParsedAgent(seat: Seat, parsed: ParsedAgent): Seat {
  const next: Seat = {
    ...seat,
    name: parsed.name.trim() || seat.name,
    whenToConsider: parsed.whenToConsider.trim() || seat.whenToConsider,
    weight: parsed.weight,
    tools: parsed.tools.length > 0 ? parsed.tools : seat.tools,
  };
  const diskPrompt = parsed.prompt.trim();
  const currentPrompt = seatPrompt(seat).trim();
  if (diskPrompt && diskPrompt !== currentPrompt) {
    next.promptMode = "fork";
    next.promptBody = diskPrompt;
  }
  return next;
}

function syncKey(seat: Seat): string {
  return JSON.stringify({
    name: seat.name,
    whenToConsider: seat.whenToConsider,
    weight: seat.weight,
    tools: seat.tools,
    promptMode: seat.promptMode,
    promptBody: seat.promptBody ?? "",
  });
}

function inferChips(
  slug: string,
  name: string,
  haystack: string,
): { jobChip: string; functionChips: string[]; metadataChips: string[] } {
  const idChip = chipById(slug) ?? findChipByName(name);
  if (idChip?.kind === "job") {
    return { jobChip: idChip.id, functionChips: [], metadataChips: [] };
  }
  if (idChip?.kind === "function") {
    return {
      jobChip: jobForFunction(idChip.occupations),
      functionChips: [idChip.id],
      metadataChips: [],
    };
  }
  const titled = inferJobChipFromTitle(haystack) ?? inferJobChipFromTitle(slug.replace(/-/g, " "));
  if (titled) return { jobChip: titled, functionChips: [], metadataChips: [] };
  return { jobChip: "staff-engineer", functionChips: [], metadataChips: [] };
}

function jobForFunction(occupations: string[]): string {
  if (occupations.includes("frontend")) return "designer";
  if (occupations.includes("engineering")) return "staff-engineer";
  return "staff-engineer";
}

function findChipByName(name: string): (typeof CATALOG_CHIPS)[number] | undefined {
  const needle = name.trim().toLowerCase();
  if (!needle) return undefined;
  return CATALOG_CHIPS.find((chip) => chip.name.toLowerCase() === needle);
}

function parseFrontmatter(text: string): { data: Record<string, string>; body: string } {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const front = match?.[1];
  const body = match?.[2];
  if (front == null || body == null) return { data: {}, body: text.trim() };
  const data: Record<string, string> = {};
  for (const line of front.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    data[key] = unquote(line.slice(idx + 1).trim());
  }
  return { data, body: body.trim() };
}

function splitBodyMeta(body: string): {
  prompt: string;
  whenToConsider?: string;
  weight?: string;
  tools: string[];
} {
  let text = body.trim();
  const footerAt = text.indexOf(TABLE_FOOTER);
  if (footerAt >= 0) text = text.slice(0, footerAt).trim();
  const whenMatch = text.match(/\nWhen to consider:\s*([\s\S]*?)\s*(?=\nWeight:|\nTools:|$)/);
  const weightMatch = text.match(/\nWeight:\s*(\S+)/);
  const toolsMatch = text.match(/\nTools:\s*(.+)$/m);
  const cut = text.search(/\nWhen to consider:/);
  const prompt = (cut >= 0 ? text.slice(0, cut) : text).replace(/\nFLAG FOR YOU: related templates[\s\S]*$/, "").trim();
  return {
    prompt,
    whenToConsider: whenMatch?.[1]?.trim(),
    weight: weightMatch?.[1]?.trim(),
    tools: parseTools(toolsMatch?.[1] ?? ""),
  };
}

function parseDescription(description: string): { name: string; whenToConsider: string; weight?: string } {
  const coworker = description.match(/^(.+?) coworker\.\s*([\s\S]*)$/i);
  if (!coworker) return { name: "", whenToConsider: description };
  const rest = coworker[2] ?? "";
  const weight = rest.match(/Weight:\s*(\S+)/)?.[1];
  const whenToConsider = rest.replace(/\s*Weight:\s*\S+\.?\s*$/, "").trim();
  return { name: coworker[1]?.trim() ?? "", whenToConsider, weight };
}

function parseWeight(value?: string): Weight | undefined {
  if (value === "consider" || value === "stronglyConsider") return value;
  return undefined;
}

function parseTools(value: string): string[] {
  if (!value.trim() || value.trim() === "none listed") return [];
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function unquote(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1).replace(/\\"/g, '"');
  }
  return value;
}

function sanitizeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "seat"
  );
}

function titleFromSlug(slug: string): string {
  return slug
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
