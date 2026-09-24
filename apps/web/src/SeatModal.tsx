import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { type Chip, type Seat, type SeatFocus, type Weight } from "@quorum/schema";
import { chipById, toolOptions, type InterviewResult, type InterviewSubject } from "@quorum/catalog";
import { AgentAvatar } from "./Avatar";
import { Interview } from "./Interview";
import { seatNote } from "./RosterFocus";
import { SheetClose } from "./SheetClose";

export type SeatModalTarget =
  | { kind: "instructions" }
  | { kind: "seat"; seat: Seat };

type Phase = "prompt" | "confirm" | "interview" | "remove";

type Props = {
  target: SeatModalTarget;
  prompt: string;
  transitionName?: string;
  focusSeat?: SeatFocus;
  onChangePrompt: (prompt: string) => void;
  onChangeSeat?: (seat: Seat) => void;
  onSave: () => void | Promise<void>;
  onClose: () => void;
  onRemove?: () => void;
  onInterviewComplete: (result: InterviewResult) => void;
};

export function SeatModal({
  target,
  prompt,
  transitionName,
  focusSeat,
  onChangePrompt,
  onChangeSeat,
  onSave,
  onClose,
  onRemove,
  onInterviewComplete,
}: Props) {
  const [phase, setPhase] = useState<Phase>("prompt");
  const hasPrompt = prompt.trim().length > 0;
  const subject = target.kind === "seat" ? interviewSubject(target) : null;

  function requestInterview() {
    if (hasPrompt) setPhase("confirm");
    else setPhase("interview");
  }

  function body() {
    switch (phase) {
      case "interview":
        if (!subject) return editor();
        return (
          <Interview
            subject={subject}
            onComplete={(result) => {
              onInterviewComplete(result);
              setPhase("prompt");
            }}
          />
        );
      case "confirm":
        return <EraseWarning onConfirm={() => setPhase("interview")} />;
      case "remove":
        if (target.kind === "seat" && onRemove) {
          return (
            <RemoveSeatWarning
              name={target.seat.name}
              onCancel={() => setPhase("prompt")}
              onConfirm={onRemove}
            />
          );
        }
        return editor();
      case "prompt":
        return editor();
      default: {
        const _exhaustive: never = phase;
        return _exhaustive;
      }
    }
  }

  function editor() {
    return (
      <DetailsEditor
        target={target}
        prompt={prompt}
        focusSeat={focusSeat}
        onChangePrompt={onChangePrompt}
        onChangeSeat={onChangeSeat}
        subject={subject}
        onInterview={requestInterview}
        onInterviewComplete={onInterviewComplete}
        onSave={onSave}
        onRemove={onRemove ? () => setPhase("remove") : undefined}
      />
    );
  }

  return (
    <div
      className="overlay"
      role="dialog"
      aria-label={target.kind === "instructions" ? "Instructions" : `Configure ${target.seat.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet sheet-details" style={{ viewTransitionName: transitionName }}>
        <SheetClose onClose={onClose} />
        {body()}
      </div>
    </div>
  );
}

function DetailsEditor({
  target,
  prompt,
  focusSeat,
  onChangePrompt,
  onChangeSeat,
  subject,
  onInterview,
  onInterviewComplete,
  onSave,
  onRemove,
}: {
  target: SeatModalTarget;
  prompt: string;
  focusSeat?: SeatFocus;
  onChangePrompt: (prompt: string) => void;
  onChangeSeat?: (seat: Seat) => void;
  subject: InterviewSubject | null;
  onInterview: () => void;
  onInterviewComplete: (result: InterviewResult) => void;
  onSave: () => void | Promise<void>;
  onRemove?: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [writing, setWriting] = useState(false);
  const direct = target.kind === "instructions";
  const showInterview = !direct && prompt.trim().length === 0 && !writing;
  return (
    <>
      <div className="details-page">
        <aside className="details-side">
          {identity(
            target,
            focusSeat,
            onChangeSeat,
            direct ? null : showInterview ? (
              <button type="button" className="ghost-btn" onClick={() => setWriting(true)} disabled={saving}>
                Write
              </button>
            ) : (
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  if (prompt.trim().length === 0) setWriting(false);
                  else onInterview();
                }}
                disabled={saving}
              >
                Interview
              </button>
            ),
          )}
        </aside>
        <div className="details-main">
          {showInterview && subject ? (
            <div className="prompt-interview">
              <Interview subject={subject} onComplete={onInterviewComplete} />
            </div>
          ) : (
            <div className="field prompt-field">
              <label htmlFor="seat-prompt">{direct ? "Instructions" : "Prompt"}</label>
              <textarea
                id="seat-prompt"
                className="prompt-area"
                value={prompt}
                placeholder={
                  direct
                    ? "Added to the system prompt. Leave this blank to add nothing."
                    : "Write the prompt."
                }
                onChange={(e) => onChangePrompt(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>
      <div className="row-actions sheet-footer">
        {onRemove ? (
          <button type="button" className="danger-btn" onClick={onRemove} disabled={saving}>
            Remove seat
          </button>
        ) : null}
        <button
          type="button"
          className="solid-btn"
          disabled={saving}
          onClick={() => {
            const result = onSave();
            if (!(result instanceof Promise)) return;
            setSaving(true);
            void result.finally(() => setSaving(false));
          }}
        >
          {saving ? "Saving" : "Save"}
        </button>
      </div>
    </>
  );
}

function identity(
  target: SeatModalTarget,
  focusSeat: SeatFocus | undefined,
  onChangeSeat: ((seat: Seat) => void) | undefined,
  mode: ReactNode,
) {
  switch (target.kind) {
    case "instructions":
      return <InstructionsDetails />;
    case "seat":
      return (
        <CoworkerDetails
          seat={target.seat}
          focusSeat={focusSeat}
          onChange={onChangeSeat}
          mode={mode}
        />
      );
    default: {
      const _exhaustive: never = target;
      return _exhaustive;
    }
  }
}

function InstructionsDetails() {
  return (
    <>
      <div className="details-side-top">
        <p className="eyebrow">Instructions · optional</p>
      </div>
      <h2 className="details-name">Instructions</h2>
      <p className="help">
        This text is added to the system prompt. Leave it empty and nothing is added. Hiring does not
        wait on it.
      </p>
    </>
  );
}

function CoworkerDetails({
  seat,
  focusSeat,
  onChange,
  mode,
}: {
  seat: Seat;
  focusSeat?: SeatFocus;
  onChange?: (seat: Seat) => void;
  mode: ReactNode;
}) {
  const job = chipById(seat.jobChip);
  const chips = [seat.jobChip, ...seat.functionChips, ...seat.metadataChips]
    .map((id) => chipById(id))
    .filter((c): c is Chip => Boolean(c));
  return (
    <>
      <div className="details-side-top">
        <p className="eyebrow">{job?.name ?? seat.jobChip}</p>
        {mode}
      </div>
      <div className="details-identity">
        <div className="chair details-avatar" aria-hidden="true">
          <AgentAvatar seed={seat.id} name={seat.name} />
        </div>
        <h2 className="details-name">{seat.name}</h2>
      </div>
      {chips.length > 0 ? (
        <div className="chip-row">
          {chips.map((chip) => (
            <span key={chip.id} className={`tag ${chip.flagForYou ? "flag" : ""}`}>
              {chip.name}
              {chip.flagForYou ? " · flag for you" : ""}
            </span>
          ))}
        </div>
      ) : null}
      {focusSeat ? <p className="help">{seatNote(focusSeat)}</p> : null}
      <div className="field">
        <label htmlFor="seat-name">Name</label>
        <input
          id="seat-name"
          value={seat.name}
          onChange={(e) => onChange?.({ ...seat, name: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="when">When to consider</label>
        <textarea
          id="when"
          value={seat.whenToConsider}
          onChange={(e) => onChange?.({ ...seat, whenToConsider: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="weight">Weight</label>
        <select
          id="weight"
          value={seat.weight}
          onChange={(e) => onChange?.({ ...seat, weight: e.target.value as Weight })}
        >
          <option value="consider">consider</option>
          <option value="stronglyConsider">strongly consider</option>
        </select>
        <span className="help">{weightHelp(seat.weight)}</span>
      </div>
      <div className="field">
        <label id="tools-label" htmlFor="tools">
          Tools (can touch)
        </label>
        <ToolSelect
          value={seat.tools}
          onChange={(tools) => onChange?.({ ...seat, tools })}
        />
      </div>
    </>
  );
}

function ToolSelect({
  value,
  onChange,
}: {
  value: string[];
  onChange: (tools: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuBox, setMenuBox] = useState<{ top: number; left: number; width: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const options = useMemo(() => toolOptions(value), [value]);
  const selected = new Set(value);
  const summary = value.length > 0 ? value.join(" · ") : "None selected";

  useLayoutEffect(() => {
    if (!open) {
      setMenuBox(null);
      return;
    }
    function place() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const menuHeight = 240;
      const gap = 6;
      const below = rect.bottom + gap;
      const top = below + menuHeight > window.innerHeight - 12 ? Math.max(12, rect.top - gap - menuHeight) : below;
      setMenuBox({ top, left: rect.left, width: rect.width });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      const node = e.target;
      if (!(node instanceof Node)) return;
      if (rootRef.current?.contains(node) || menuRef.current?.contains(node)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  function toggle(tool: string) {
    if (selected.has(tool)) onChange(value.filter((t) => t !== tool));
    else onChange([...value, tool]);
  }

  const menu =
    open && menuBox ? (
      <ul
        ref={menuRef}
        id="tools-list"
        className="multi-select-menu"
        role="listbox"
        aria-labelledby="tools-label"
        aria-multiselectable="true"
        style={{ top: menuBox.top, left: menuBox.left, width: menuBox.width }}
      >
        {options.map((tool) => {
          const on = selected.has(tool);
          return (
            <li key={tool} role="option" aria-selected={on}>
              <button type="button" onClick={() => toggle(tool)}>
                <i className="multi-select-check" data-on={on ? "true" : "false"} />
                {tool}
              </button>
            </li>
          );
        })}
      </ul>
    ) : null;

  return (
    <div className="multi-select" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        id="tools"
        className="multi-select-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="tools-list"
        aria-labelledby="tools-label"
        onClick={() => setOpen((next) => !next)}
      >
        <span data-empty={value.length === 0 ? "true" : "false"}>{summary}</span>
      </button>
      {menu ? createPortal(menu, document.body) : null}
    </div>
  );
}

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

function EraseWarning({ onConfirm }: { onConfirm: () => void }) {
  return (
    <>
      <p className="eyebrow">Replace prompt</p>
      <h2 className="q-prompt">Interviewing will erase the current prompt.</h2>
      <p className="help">The interview writes a new prompt from the answers. The text here will be replaced.</p>
      <div className="row-actions">
        <button type="button" className="solid-btn" onClick={onConfirm}>
          Erase and interview
        </button>
      </div>
    </>
  );
}

export function RemoveSeatWarning({
  name,
  onCancel,
  onConfirm,
}: {
  name: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <p className="eyebrow">Remove seat</p>
      <h2 className="q-prompt">Remove {name} from the table?</h2>
      <p className="help">This coworker leaves the table. You can seat them again later.</p>
      <div className="row-actions">
        <button type="button" className="text-btn" onClick={onCancel}>
          Keep seat
        </button>
        <button type="button" className="solid-btn danger" onClick={onConfirm}>
          Remove seat
        </button>
      </div>
    </>
  );
}

function interviewSubject(target: Extract<SeatModalTarget, { kind: "seat" }>): InterviewSubject {
  return {
    kind: "seat",
    name: target.seat.name,
    jobChip: target.seat.jobChip,
    functionChips: target.seat.functionChips,
    metadataChips: target.seat.metadataChips,
  };
}
