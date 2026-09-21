import type { HealthStatus } from "@table/schema";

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

export function polar(angleDeg: number, radius: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: Math.cos(rad) * radius, y: Math.sin(rad) * radius };
}

export function seatAngles(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [180];
  const start = 50;
  const end = 310;
  const span = end - start;
  return Array.from({ length: count }, (_, i) => start + (span * i) / (count - 1));
}

export function initials(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 2) return trimmed.toUpperCase();
  const parts = trimmed.split(/\s+/);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] : "";
  return (first + (last ?? "")).toUpperCase();
}

export function rate(numer: number, denom: number): string {
  if (denom === 0) return "—";
  return `${numer}/${denom}`;
}

export function pct(numer: number, denom: number): string {
  if (denom === 0) return "n/a";
  return `${Math.round((numer / denom) * 100)}%`;
}
