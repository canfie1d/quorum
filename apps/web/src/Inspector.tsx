import { useState } from "react";
import type { Chip, Harness, Manager, Seat, Weight } from "@table/schema";
import { chipById } from "@table/catalog";

type ManagerProps = {
  manager: Manager;
  onChange: (manager: Manager) => void;
  onSave: () => void;
};

export function ManagerInspector({ manager, onChange, onSave }: ManagerProps) {
  const brief = manager.brief;
  const setBrief = (patch: Partial<Manager["brief"]>) =>
    onChange({ ...manager, brief: { ...brief, ...patch } });
  const nonNeg = brief.nonNegotiables.join("\n");
  return (
    <aside className="inspector">
      <p className="eyebrow">Seat 12 · manager</p>
      <h2>You</h2>
      <p className="help">
        This is the manager brief, not a coworker. Chips live on seats. Non-negotiables become routing
        weight — “never skip a11y on UI” — not a second a11y agent.
      </p>
      <div className="field">
        <label htmlFor="title">Title</label>
        <input
          id="title"
          value={manager.title}
          onChange={(e) => onChange({ ...manager, title: e.target.value })}
          placeholder="Product lead"
        />
      </div>
      <div className="field">
        <label htmlFor="done">Done looks like</label>
        <textarea id="done" value={brief.done} onChange={(e) => setBrief({ done: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="dvd">Decide vs delegate</label>
        <textarea
          id="dvd"
          value={brief.decideVsDelegate}
          onChange={(e) => setBrief({ decideVsDelegate: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="conflict">Conflict policy</label>
        <textarea
          id="conflict"
          value={brief.conflictPolicy}
          onChange={(e) => setBrief({ conflictPolicy: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="voice">Voice</label>
        <textarea id="voice" value={brief.voice} onChange={(e) => setBrief({ voice: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="nn">Non-negotiables (one per line)</label>
        <textarea
          id="nn"
          value={nonNeg}
          onChange={(e) =>
            setBrief({
              nonNegotiables: e.target.value.split("\n").map((s) => s.trimEnd()),
            })
          }
        />
      </div>
      <div className="row-actions">
        <button type="button" className="solid-btn" onClick={onSave}>
          Save & compile
        </button>
      </div>
    </aside>
  );
}

type SeatProps = {
  seat: Seat;
  catalog: Chip[];
  onChange: (seat: Seat) => void;
  onSave: () => void;
  onRemove: () => void;
};

function weightHelp(weight: Weight): string {
  switch (weight) {
    case "consider":
      return "Skip allowed with a one-line reason.";
    case "stronglyConsider":
      return "Skipping needs a concrete reason. “Forgot” is not a reason.";
    default: {
      const _exhaustive: never = weight;
      return _exhaustive;
    }
  }
}

export function CoworkerInspector({ seat, onChange, onSave, onRemove }: SeatProps) {
  const job = chipById(seat.jobChip);
  const [promptOpen, setPromptOpen] = useState(seat.promptMode === "fork");
  const chips = [seat.jobChip, ...seat.functionChips, ...seat.metadataChips]
    .map((id) => chipById(id))
    .filter((c): c is Chip => Boolean(c));
  return (
    <aside className="inspector">
      <p className="eyebrow">
        {seat.placement === "seated" ? "Seated" : "Bench"} · {job?.name ?? seat.jobChip}
      </p>
      <h2>{seat.name}</h2>
      <div className="chip-row">
        {chips.map((chip) => (
          <span
            key={chip.id}
            className={`tag ${chip.goldPath ? "gold" : ""} ${chip.flagForYou ? "flag" : ""}`}
          >
            {chip.name}
            {chip.flagForYou ? " · flag for you" : ""}
            {chip.goldPath ? " · gold path" : ""}
          </span>
        ))}
      </div>
      <div className="field">
        <label htmlFor="seat-name">Name</label>
        <input
          id="seat-name"
          value={seat.name}
          onChange={(e) => onChange({ ...seat, name: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="when">When to consider</label>
        <textarea
          id="when"
          value={seat.whenToConsider}
          onChange={(e) => onChange({ ...seat, whenToConsider: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="weight">Weight</label>
        <select
          id="weight"
          value={seat.weight}
          onChange={(e) => onChange({ ...seat, weight: e.target.value as Weight })}
        >
          <option value="consider">consider</option>
          <option value="stronglyConsider">strongly consider</option>
        </select>
        <span className="help">{weightHelp(seat.weight)}</span>
      </div>
      <div className="field">
        <label htmlFor="place">Placement</label>
        <select
          id="place"
          value={seat.placement}
          onChange={(e) => onChange({ ...seat, placement: e.target.value as Seat["placement"] })}
        >
          <option value="seated">seated</option>
          <option value="bench">bench</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="tools">Tools (can touch)</label>
        <input
          id="tools"
          value={seat.tools.join(", ")}
          onChange={(e) =>
            onChange({
              ...seat,
              tools: e.target.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        />
      </div>
      <div className="field">
        <label>Prompt</label>
        <button type="button" className="text-btn" onClick={() => setPromptOpen((v) => !v)}>
          {promptOpen ? "Collapse" : "Show / fork template"}
        </button>
        {promptOpen ? (
          <textarea
            className="collapsed open"
            value={seat.promptBody ?? ""}
            placeholder="Leave empty to keep the catalog template. Typing here forks the prompt."
            onChange={(e) =>
              onChange({
                ...seat,
                promptMode: "fork",
                promptBody: e.target.value,
              })
            }
          />
        ) : (
          <p className="help">
            {seat.promptMode === "fork"
              ? "This seat uses a forked prompt."
              : "Using the catalog template. Edit to fork."}
          </p>
        )}
      </div>
      <div className="row-actions">
        <button type="button" className="solid-btn" onClick={onSave}>
          Save & compile
        </button>
        <button type="button" className="ghost-btn" onClick={onRemove}>
          Unseat
        </button>
      </div>
    </aside>
  );
}

type EmptyProps = {
  harness: Harness;
};

export function EmptyInspector({ harness }: EmptyProps) {
  return (
    <aside className="inspector">
      <p className="eyebrow">The table</p>
      <h2>{harness.project.summary || "This project"}</h2>
      <p className="help">
        Sit at 12. Hire seats. Every <code>claude</code> prompt in this repo loads 12 plus roster cards.
        Generated markdown is not the model — <code>.table/harness.json</code> is.
      </p>
      <p className="help">Click you (the brass plaque) or a chair. Add a coworker from the bench rail.</p>
    </aside>
  );
}
