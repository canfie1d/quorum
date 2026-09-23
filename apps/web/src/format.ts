import type { CoverageSlice, HealthStatus, ResultsProof } from "@table/schema";

export const MANAGER_ID = "manager";

export function healthLabel(status: HealthStatus): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "unproven":
      return "Unproven";
    case "working":
      return "Working";
    case "decorative":
      return "Decorative";
    case "gaps":
      return "Gaps";
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

export function healthProofLabel(status: HealthStatus, proof: ResultsProof): string | null {
  if (status !== "unproven") return null;
  return `${proof.workPrompts}/${proof.needed}`;
}

export function coverageCaption(slice: CoverageSlice, enough: boolean): string {
  if (slice.applicable === 0) {
    return enough ? "No matching work in the last 7 days." : "No matching work yet.";
  }
  const line = `${slice.considered} of ${slice.applicable} considered`;
  return enough ? line : `${line} — unproven`;
}

export function reminderCaption(rate: { reminders: number; opportunities: number }, enough: boolean): string {
  if (rate.opportunities === 0) {
    return enough ? "No skips in the last 7 days." : "No skips yet";
  }
  const line = `${rate.reminders} on ${rate.opportunities} skips`;
  return enough ? line : `${line} — unproven`;
}

export function trailerCaption(proof: ResultsProof): string {
  if (proof.workPrompts === 0) return "None yet";
  return `${proof.trailers} of ${proof.workPrompts} work prompts`;
}

export type Point = { x: number; y: number };

/** YOU sits at the left short end — the head of the table. */
export function managerSeatPosition(halfW: number): Point {
  return { x: -halfW, y: 0 };
}

/** Space chairs along one long edge, inset from the short ends. */
function alongLongSide(count: number, y: number, halfW: number): Point[] {
  if (count <= 0) return [];
  const left = -halfW * 0.62;
  const right = halfW * 0.62;
  if (count === 1) return [{ x: (left + right) / 2, y }];
  return Array.from({ length: count }, (_, i) => ({
    x: left + ((right - left) * i) / (count - 1),
    y,
  }));
}

/**
 * Seat chairs on the long sides only. YOU keeps the left head;
 * the right short end stays clear.
 */
export function rectSeatPositions(count: number, halfW: number, halfH: number): Point[] {
  if (count <= 0) return [];
  const topCount = Math.ceil(count / 2);
  const bottomCount = Math.floor(count / 2);
  return [...alongLongSide(topCount, -halfH, halfW), ...alongLongSide(bottomCount, halfH, halfW)];
}

export function initials(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 2) return trimmed.toUpperCase();
  const parts = trimmed.split(/\s+/);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] : "";
  return (first + (last ?? "")).toUpperCase();
}

/** Stable portrait from DiceBear, keyed so the same agent keeps the same face. */
export function agentAvatarUrl(seed: string): string {
  const params = new URLSearchParams({
    seed,
    backgroundColor: "3a2414",
  });
  return `https://api.dicebear.com/9.x/micah/svg?${params}`;
}

export function formatChance(chance: number): string {
  return `${Math.round(chance * 100)}%`;
}

export function formatTokens(n: number): string {
  const rounded = Math.max(0, Math.round(n));
  if (rounded < 1000) return `${rounded}`;
  const k = rounded / 1000;
  if (k < 10) {
    const tenths = Math.round(k * 10) / 10;
    return `${tenths.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `${Math.round(k)}k`;
}

export function formatAgents(n: number): string {
  const tenths = Math.round(n * 10) / 10;
  if (Number.isInteger(tenths)) return String(tenths);
  return tenths.toFixed(1);
}
