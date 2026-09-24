import { useMemo, useState, type KeyboardEvent } from "react";
import type { Chip, Occupation, Seat } from "@quorum/schema";
import {
  chipById,
  composeSeat,
  composeTeam,
  groupChips,
  jobsToSkipForManager,
  recommendedTeams,
  type ComposedTeamSeat,
  type PreformedTeam,
} from "@quorum/catalog";
import { HireOdds } from "./RosterFocus";
import { SheetClose } from "./SheetClose";

type SeatMode = "coworker" | "team";

const SEAT_TABS: { id: SeatMode; label: string }[] = [
  { id: "coworker", label: "Seat a coworker" },
  { id: "team", label: "Seat a team" },
];

function exhaustiveSeatMode(mode: never): never {
  return mode;
}

function nextSeatMode(current: SeatMode, key: string): SeatMode | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return current === "coworker" ? "team" : "coworker";
    case "ArrowLeft":
    case "ArrowUp":
      return current === "team" ? "coworker" : "team";
    case "Home":
      return "coworker";
    case "End":
      return "team";
    default:
      return null;
  }
}

function seatModeFromTarget(target: EventTarget): SeatMode | null {
  if (!(target instanceof HTMLElement)) return null;
  const value = target.dataset.seatMode;
  return value === "coworker" || value === "team" ? value : null;
}

type HireInput = {
  name?: string;
  jobChip: string;
  functionChips: string[];
  metadataChips: string[];
  promptMode?: Seat["promptMode"];
  promptBody?: string;
};

type Props = {
  catalog: Chip[];
  title: string;
  occupation?: Occupation;
  existingJobChips: string[];
  currentSeats: Seat[];
  onClose: () => void;
  onHire: (input: HireInput) => void;
  onHireTeam: (teamId: string) => void;
};

export function AddCoworker({
  catalog,
  title,
  occupation,
  existingJobChips,
  currentSeats,
  onClose,
  onHire,
  onHireTeam,
}: Props) {
  const canSeatTeam = currentSeats.length === 0;
  const [mode, setMode] = useState<SeatMode>("coworker");
  const activeMode: SeatMode = canSeatTeam ? mode : "coworker";
  return (
    <div
      className="overlay"
      role="dialog"
      aria-label={activeMode === "team" ? "Seat a team" : "Seat a coworker"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet seating">
        <SheetClose onClose={onClose} />
        {canSeatTeam ?
          <div
            className="seat-tabs"
            role="tablist"
            aria-label="How to seat"
            onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
              const current = seatModeFromTarget(e.target);
              if (!current) return;
              const next = nextSeatMode(current, e.key);
              if (!next) return;
              e.preventDefault();
              setMode(next);
              document.getElementById(`seat-tab-${next}`)?.focus();
            }}
          >
            {SEAT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`seat-tab-${tab.id}`}
                data-seat-mode={tab.id}
                aria-selected={activeMode === tab.id}
                aria-controls={`seat-panel-${tab.id}`}
                tabIndex={activeMode === tab.id ? 0 : -1}
                onClick={() => setMode(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        : null}
        {activeMode === "coworker" ?
          <div
            className="seat-panel"
            role={canSeatTeam ? "tabpanel" : undefined}
            id="seat-panel-coworker"
            aria-labelledby={canSeatTeam ? "seat-tab-coworker" : undefined}
          >
            <CoworkerPicker
              catalog={catalog}
              title={title}
              occupation={occupation}
              existingJobChips={existingJobChips}
              currentSeats={currentSeats}
              onHire={onHire}
            />
          </div>
        : activeMode === "team" ?
          <div
            className="seat-panel"
            role="tabpanel"
            id="seat-panel-team"
            aria-labelledby="seat-tab-team"
          >
            <TeamPicker
              title={title}
              occupation={occupation}
              existingJobChips={existingJobChips}
              currentSeats={currentSeats}
              onHireTeam={onHireTeam}
            />
          </div>
        : exhaustiveSeatMode(activeMode)}
      </div>
    </div>
  );
}

function TeamPicker({
  title,
  occupation,
  existingJobChips,
  currentSeats,
  onHireTeam,
}: {
  title: string;
  occupation?: Occupation;
  existingJobChips: string[];
  currentSeats: Seat[];
  onHireTeam: (teamId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const skipJobChips = jobsToSkipForManager(title, occupation);
  const ranked = recommendedTeams({ title, occupation });
  const q = query.trim().toLowerCase();
  const visible = ranked.filter(
    (m) =>
      !q ||
      `${m.team.name} ${m.team.forRole} ${m.team.description} ${m.team.group}`
        .toLowerCase()
        .includes(q),
  );
  const featured = visible.filter((m) => m.score >= 5);
  const rest = visible.filter((m) => m.score < 5);
  const selected =
    visible.find((m) => m.team.id === selectedId) ?? featured[0] ?? rest[0];

  return (
    <>
      <div className="sheet-body">
        <p className="eyebrow">Supporting table</p>
        <h2 style={{ fontFamily: "var(--serif)", marginTop: 0 }}>
          Seat a team
        </h2>
        <p className="help">
          Preformed seats that complement the work. They are not copies of each
          other.
        </p>
        <input
          className="search"
          value={query}
          placeholder="Search supporting tables"
          onChange={(e) => setQuery(e.target.value)}
        />
        {featured.length > 0 ?
          <TeamList
            heading="Suggested"
            matches={featured}
            selectedId={selected?.team.id ?? null}
            skipJobChips={skipJobChips}
            existingJobChips={existingJobChips}
            onSelect={setSelectedId}
          />
        : null}
        {rest.length > 0 ?
          <TeamList
            heading={featured.length > 0 ? "Other tables" : "Supporting tables"}
            matches={rest}
            selectedId={selected?.team.id ?? null}
            skipJobChips={skipJobChips}
            existingJobChips={existingJobChips}
            onSelect={setSelectedId}
          />
        : null}
      </div>
      {selected ?
        <TeamFooter
          team={selected.team}
          skipJobChips={skipJobChips}
          existingJobChips={existingJobChips}
          currentSeats={currentSeats}
          onHireTeam={onHireTeam}
        />
      : null}
    </>
  );
}

function TeamList({
  heading,
  matches,
  selectedId,
  skipJobChips,
  existingJobChips,
  onSelect,
}: {
  heading: string;
  matches: ReturnType<typeof recommendedTeams>;
  selectedId: string | null;
  skipJobChips: string[];
  existingJobChips: string[];
  onSelect: (id: string) => void;
}) {
  return (
    <section>
      <p className="eyebrow">{heading}</p>
      <div className="team-grid">
        {matches.map((m) => {
          const composed = composeTeam(m.team, {
            skipJobChips,
            existingJobChips,
          });
          const hired = composed.filter((row) => !row.skipped);
          return (
            <button
              key={m.team.id}
              type="button"
              className={`team-card ${selectedId === m.team.id ? "on" : ""}`}
              onClick={() => onSelect(m.team.id)}
            >
              <b>{m.team.name}</b>
              <span className="help">For {m.team.forRole.toLowerCase()}</span>
              <span className="help">{m.team.description}</span>
              <span className="team-seats">
                {hired.map((row) => row.seat.name).join(" · ") ||
                  "Already seated"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function TeamFooter({
  team,
  skipJobChips,
  existingJobChips,
  currentSeats,
  onHireTeam,
}: {
  team: PreformedTeam;
  skipJobChips: string[];
  existingJobChips: string[];
  currentSeats: Seat[];
  onHireTeam: (teamId: string) => void;
}) {
  const composed = composeTeam(team, { skipJobChips, existingJobChips });
  const hired = composed.filter((row) => !row.skipped);
  const skipped = composed.filter((row) => row.skipped);
  return (
    <div className="preview sheet-footer">
      <p className="eyebrow">Preview · {team.name}</p>
      <ul className="team-preview">
        {composed.map((row) => (
          <li key={row.seat.id} className={row.skipped ? "skipped" : ""}>
            <strong>{row.seat.name}</strong>
            <span className="help">
              {row.skipped ? skipLabel(row.skipReason) : row.why}
            </span>
            <span className="help">{functionLabels(row.seat)}</span>
          </li>
        ))}
      </ul>
      <HireOdds
        current={currentSeats}
        incoming={hired.map((row) => row.seat)}
      />
      <div className="row-actions">
        <button
          type="button"
          className="solid-btn"
          disabled={hired.length === 0}
          onClick={() => onHireTeam(team.id)}
        >
          Seat this team
        </button>
      </div>
      {skipped.length > 0 && hired.length > 0 ?
        <p className="help">
          Seats that match you or are already seated stay off the table.
        </p>
      : null}
    </div>
  );
}

function skipLabel(reason: ComposedTeamSeat["skipReason"]): string {
  switch (reason) {
    case "your-job":
      return "That's your job — skipped.";
    case "already-seated":
      return "Already at the table — skipped.";
    case undefined:
      return "Skipped.";
    default: {
      const _exhaustive: never = reason;
      return _exhaustive;
    }
  }
}

function functionLabels(seat: Seat): string {
  const names = seat.functionChips
    .map((id) => chipById(id)?.name)
    .filter(Boolean);
  return names.length ? names.join(" · ") : "";
}

function CoworkerPicker({
  catalog,
  title,
  occupation,
  existingJobChips,
  currentSeats,
  onHire,
}: {
  catalog: Chip[];
  title: string;
  occupation?: Occupation;
  existingJobChips: string[];
  currentSeats: Seat[];
  onHire: (input: HireInput) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const skipJobChips = useMemo(
    () => jobsToSkipForManager(title, occupation),
    [occupation, title],
  );
  const blocked = useMemo(
    () => new Set([...existingJobChips, ...skipJobChips]),
    [existingJobChips, skipJobChips],
  );
  const q = query.trim().toLowerCase();
  const jobs = catalog.filter((c) => c.kind === "job" && (!q || matches(c, q)));

  const preview = useMemo(() => {
    if (!selectedId || blocked.has(selectedId)) return null;
    try {
      return composeSeat({ id: `draft-${selectedId}`, jobChip: selectedId });
    } catch {
      return null;
    }
  }, [blocked, selectedId]);

  function select(id: string) {
    if (blocked.has(id)) return;
    setSelectedId(id);
  }

  function blockedReason(id: string): string | undefined {
    if (skipJobChips.includes(id)) return "That's your job";
    if (existingJobChips.includes(id)) return "Already at the table";
    return undefined;
  }

  return (
    <>
      <div className="sheet-body">
        <p className="eyebrow">Catalog</p>
        <h2 style={{ fontFamily: "var(--serif)", marginTop: 0 }}>
          Seat a coworker
        </h2>
        <p className="help">Pick one seat.</p>
        <input
          className="search"
          value={query}
          placeholder="Search jobs"
          onChange={(e) => setQuery(e.target.value)}
        />
        {jobs.length === 0 ?
          <p className="help">
            No jobs match “{query.trim()}”.{" "}
            <button
              type="button"
              className="text-btn"
              onClick={() => setQuery("")}
            >
              Clear search
            </button>
          </p>
        : <ChipKindSection
            title="Jobs"
            chips={jobs}
            selectedId={selectedId}
            disabledIds={[...blocked]}
            disabledReason={blockedReason}
            onSelect={select}
          />
        }
      </div>
      {preview ?
        <div className="preview sheet-footer">
          <p className="eyebrow">Preview · {preview.name}</p>
          <ul className="team-preview">
            <li>
              <strong>{preview.name}</strong>
              <span className="help">
                {chipById(preview.jobChip)?.description}
              </span>
            </li>
          </ul>
          <HireOdds current={currentSeats} incoming={[preview]} />
          <div className="row-actions">
            <button
              type="button"
              className="solid-btn"
              onClick={() =>
                onHire({
                  name: preview.name,
                  jobChip: preview.jobChip,
                  functionChips: preview.functionChips,
                  metadataChips: preview.metadataChips,
                })
              }
            >
              Seat this coworker
            </button>
          </div>
        </div>
      : null}
    </>
  );
}

function matches(chip: Chip, q: string): boolean {
  return `${chip.name} ${chip.description} ${chip.id} ${chip.group}`
    .toLowerCase()
    .includes(q);
}

function ChipKindSection({
  title,
  chips,
  selectedId,
  disabledIds,
  disabledReason,
  onSelect,
}: {
  title: string;
  chips: Chip[];
  selectedId: string | null;
  disabledIds?: string[];
  disabledReason?: (id: string) => string | undefined;
  onSelect: (id: string) => void;
}) {
  if (chips.length === 0) return null;
  const blocked = new Set(disabledIds ?? []);
  return (
    <section>
      <p className="eyebrow">{title}</p>
      {groupChips(chips).map(({ group, chips: grouped }) => (
        <div key={group}>
          <p className="group-label">{group}</p>
          <div className="catalog-grid" role="group" aria-label={group}>
            {grouped.map((item) => {
              const on = selectedId === item.id;
              const disabled = blocked.has(item.id);
              const reason = disabled ? disabledReason?.(item.id) : undefined;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`catalog-card ${on ? "on" : ""}`}
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => onSelect(item.id)}
                >
                  <b>
                    {item.name}
                    {item.flagForYou ? " · flag for you" : ""}
                  </b>
                  <span className="help">{reason ?? item.description}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
