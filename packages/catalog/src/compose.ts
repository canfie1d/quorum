import {
  type Chip,
  type Seat,
  type Weight,
} from "@table/schema";
import { chipById } from "./chips.js";

export type ComposeInput = {
  id: string;
  name?: string;
  placement: Seat["placement"];
  jobChip: string;
  functionChips?: string[];
  metadataChips?: string[];
  weight?: Weight;
  promptMode?: Seat["promptMode"];
  promptBody?: string;
  tools?: string[];
  whenToConsider?: string;
};

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

export function resolveChips(jobId: string, functionIds: string[], metadataIds: string[]): {
  job: Chip;
  functions: Chip[];
  metadata: Chip[];
  missing: string[];
} {
  const missing: string[] = [];
  const job = chipById(jobId);
  if (!job || job.kind !== "job") {
    throw new Error(`Job chip required; unknown job "${jobId}"`);
  }
  const functions: Chip[] = [];
  for (const id of unique(functionIds)) {
    const chip = chipById(id);
    if (!chip || chip.kind !== "function") missing.push(id);
    else functions.push(chip);
  }
  const metadata: Chip[] = [];
  for (const id of unique(metadataIds)) {
    const chip = chipById(id);
    if (!chip || chip.kind !== "metadata") missing.push(id);
    else metadata.push(chip);
  }
  return { job, functions, metadata, missing };
}

export function defaultSeatName(job: Chip, functions: Chip[]): string {
  const gold = functions.find((f) => f.goldPath);
  if (gold) return gold.name;
  if (functions.length === 1) return `${functions[0]!.name}`;
  return job.name;
}

export function composeWhenToConsider(job: Chip, functions: Chip[], metadata: Chip[]): string {
  const parts = [job.whenToConsider, ...functions.map((f) => f.whenToConsider)];
  const meta = metadata.map((m) => m.whenToConsider).filter((t) => t.trim());
  const merged = [...parts];
  if (meta.length) merged.push(meta.join(" "));
  return unique(merged.map((s) => s.trim()).filter(Boolean)).join(" ");
}

export function composeTools(job: Chip, functions: Chip[], extra: string[] = []): string[] {
  return unique([...job.tools, ...functions.flatMap((f) => f.tools), ...extra]);
}

export function composePrompt(job: Chip, functions: Chip[], metadata: Chip[]): string {
  const flag = [...functions, ...metadata].filter((c) => c.flagForYou);
  const flagNote =
    flag.length > 0
      ? `FLAG FOR YOU: ${flag.map((c) => c.name).join(", ")} templates are reminders, never approval.\n\n`
      : "";
  const chunks = [
    job.promptTemplate.trim(),
    ...functions.map((f) => f.promptTemplate.trim()),
    ...metadata.map((m) => m.promptTemplate.trim()),
  ];
  return flagNote + chunks.join("\n\n");
}

export function composeSeat(input: ComposeInput): Seat {
  const { job, functions, metadata } = resolveChips(
    input.jobChip,
    input.functionChips ?? [],
    input.metadataChips ?? [],
  );
  const promptMode = input.promptMode ?? "template";
  const templatePrompt = composePrompt(job, functions, metadata);
  return {
    id: input.id,
    name: input.name?.trim() || defaultSeatName(job, functions),
    placement: input.placement,
    jobChip: job.id,
    functionChips: functions.map((f) => f.id),
    metadataChips: metadata.map((m) => m.id),
    whenToConsider: input.whenToConsider?.trim() || composeWhenToConsider(job, functions, metadata),
    weight: input.weight ?? (functions.some((f) => f.goldPath) ? "stronglyConsider" : "consider"),
    tools: input.tools && input.tools.length > 0 ? unique(input.tools) : composeTools(job, functions),
    promptMode,
    promptBody: promptMode === "fork" ? input.promptBody ?? templatePrompt : undefined,
  };
}

export function seatPrompt(seat: Seat): string {
  if (seat.promptMode === "fork" && seat.promptBody) return seat.promptBody;
  const { job, functions, metadata } = resolveChips(
    seat.jobChip,
    seat.functionChips,
    seat.metadataChips,
  );
  return composePrompt(job, functions, metadata);
}
