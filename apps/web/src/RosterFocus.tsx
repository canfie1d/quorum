import { hireShift, type Seat, type SeatFocus } from "@quorum/schema";
import { seatPrompt } from "@quorum/catalog";
import { formatChance, formatTokens } from "./format";

function promptMap(seats: Seat[]): Record<string, string> {
  return Object.fromEntries(seats.map((seat) => [seat.id, seatPrompt(seat)]));
}

export function HireOdds({ current, incoming }: { current: Seat[]; incoming: Seat[] }) {
  if (incoming.length <= 0) return null;
  const prompts = promptMap([...current, ...incoming]);
  const shift = hireShift({ current, incoming, prompts });
  const always = formatTokens(shift.addedAlwaysTokens);
  return (
    <p className="help hire-odds" aria-live="polite">
      Adds about {always} tokens to every prompt even when they sit out. They run when leaving them out would worsen
      the work enough to justify the tokens.
    </p>
  );
}

export function seatNote(seat: SeatFocus): string {
  if (seat.stub) {
    return `Roster card ~${formatTokens(seat.alwaysTokens)} tokens every prompt. Stub — cheap, and thin until you fork it.`;
  }
  const run = `A run is ~${formatTokens(seat.spawnTokens)} tokens (${formatTokens(seat.fileTokens)} file · ${formatTokens(seat.findingsTokens)} findings · ${formatTokens(seat.toolTokens)} tools).`;
  if (seat.overlapNames.length > 0) {
    return `On work that also matches ${joinNames(seat.overlapNames)}, this seat may sit out when another run isn't worth the tokens. ${run}`;
  }
  const often =
    seat.observed != null
      ? `${formatChance(seat.observed)} of recent work ran them.`
      : `About ${formatChance(seat.matchP)} of work would run them.`;
  return `${often} Card ~${formatTokens(seat.alwaysTokens)} tokens always; a run is ~${formatTokens(seat.spawnTokens)} (${formatTokens(seat.fileTokens)} file · ${formatTokens(seat.findingsTokens)} findings · ${formatTokens(seat.toolTokens)} tools).`;
}

function joinNames(names: string[]): string {
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}
