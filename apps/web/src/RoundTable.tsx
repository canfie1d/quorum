import type { Seat } from "@table/schema";
import { initials, polar, seatAngles } from "./format";

type SeatState = "idle" | "lit" | "skipped" | "ghost";

type Props = {
  title: string;
  seated: Seat[];
  ghosts: Array<{ name: string }>;
  selectedId: string | null;
  litSeatIds: string[];
  skippedSeatIds: string[];
  onSelectManager: () => void;
  onSelectSeat: (id: string) => void;
};

function stateFor(id: string, lit: string[], skipped: string[]): SeatState {
  if (lit.includes(id)) return "lit";
  if (skipped.includes(id)) return "skipped";
  return "idle";
}

export function RoundTable({
  title,
  seated,
  ghosts,
  selectedId,
  litSeatIds,
  skippedSeatIds,
  onSelectManager,
  onSelectSeat,
}: Props) {
  const angles = seatAngles(seated.length);
  const you = polar(0, 42);
  return (
    <div className="table-wrap">
      <svg className="table-svg" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <radialGradient id="wood" cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#6a4a2c" />
            <stop offset="38%" stopColor="#4a301c" />
            <stop offset="100%" stopColor="#1c120c" />
          </radialGradient>
          <radialGradient id="felt" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#243028" />
            <stop offset="100%" stopColor="#121814" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="41" fill="url(#wood)" />
        <circle cx="50" cy="50" r="39.2" fill="none" stroke="#c9a56a" strokeWidth="1.1" opacity="0.85" />
        <circle cx="50" cy="50" r="33" fill="url(#felt)" opacity="0.55" />
        <circle cx="50" cy="50" r="18" fill="none" stroke="#c9a56a" strokeWidth="0.25" opacity="0.35" />
      </svg>
      <div className="center-copy">
        <small>Center</small>
        <p>this project’s work is the chat</p>
      </div>
      <button
        type="button"
        className={`manager ${selectedId === "12" ? "selected" : ""}`}
        style={{ left: `${50 + you.x}%`, top: `${50 + you.y}%` }}
        onClick={onSelectManager}
        aria-label="Open 12, the manager"
      >
        <div className="plaque">
          <b>YOU</b>
          <span>12</span>
        </div>
        <div className="manager-title">{title || "untitled 12"}</div>
      </button>
      {seated.map((seat, i) => {
        const pos = polar(angles[i] ?? 180, 42);
        const state = stateFor(seat.id, litSeatIds, skippedSeatIds);
        return (
          <button
            key={seat.id}
            type="button"
            className={`seat ${selectedId === seat.id ? "selected" : ""}`}
            data-state={state}
            style={{ left: `${50 + pos.x}%`, top: `${50 + pos.y}%` }}
            onClick={() => onSelectSeat(seat.id)}
          >
            <div className="chair">{initials(seat.name)}</div>
            <div className="seat-name">{seat.name}</div>
          </button>
        );
      })}
      {ghosts.map((ghost, i) => {
        const pos = polar(20 + i * 18, 31);
        return (
          <div
            key={`ghost-${ghost.name}-${i}`}
            className="ghost-seat"
            data-state="ghost"
            style={{ left: `${50 + pos.x}%`, top: `${50 + pos.y}%` }}
            title="Ad-hoc ghost — not a Table seat"
          >
            <div className="chair">{initials(ghost.name)}</div>
            <div className="seat-name">{ghost.name} · ghost</div>
          </div>
        );
      })}
    </div>
  );
}
