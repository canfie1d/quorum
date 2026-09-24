import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { SheetClose } from "./SheetClose";

const STORAGE_KEY = "quorum.splash.dismissed";

const BEATS = [
  {
    kicker: "The picture",
    title: "Coworkers sit around the table.",
    body: "The coworkers you seat are written into the project as agents and hooks Claude Code runs.",
  },
  {
    kicker: "Instructions",
    title: "Write the page, or leave it blank.",
    body: "What you write is added to the system prompt. Hiring does not wait on a blank page.",
  },
  {
    kicker: "Each prompt",
    title: "Pull in who the work needs.",
    body: "On each prompt, matching seats are used. The rest are skipped, and you can mark a skip as wrong.",
  },
  {
    kicker: "Proof",
    title: "The picture has to hold up.",
    body: "Health stays unproven until you have enough work prompts. Then you can see whether the right seats were considered.",
  },
] as const;

type BeatIndex = 0 | 1 | 2 | 3;
type SeatId = "a" | "b" | "c" | "d";
type SeatTone = "idle" | "used" | "skipped" | "dim";
type LabelPlace = "above" | "below" | "left" | "right";

const SEATS: Array<{ id: SeatId; x: number; y: number; place: LabelPlace }> = [
  { id: "a", x: 40, y: 74, place: "left" },
  { id: "b", x: 78, y: 32, place: "above" },
  { id: "c", x: 122, y: 32, place: "above" },
  { id: "d", x: 160, y: 74, place: "right" },
];

type SplashProps = {
  onClose: () => void;
};

export function splashWasDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberSplashDismissed(): void {
  try {
    localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // Private mode and blocked storage should still let the splash close.
  }
}

export function Splash({ onClose }: SplashProps) {
  const [beat, setBeat] = useState<BeatIndex>(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = BEATS[beat];
  const last = beat === BEATS.length - 1;

  useEffect(() => {
    rootRef.current
      ?.querySelector<HTMLElement>("[data-splash-primary]")
      ?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setBeat((index) => clampBeat(index + 1));
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setBeat((index) => clampBeat(index - 1));
      return;
    }
    if (event.key !== "Tab") return;
    const root = rootRef.current;
    if (!root) return;
    const items = [
      ...root.querySelectorAll<HTMLElement>("button:not(:disabled)"),
    ];
    const first = items[0];
    const lastItem = items[items.length - 1];
    if (!first || !lastItem) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      lastItem.focus();
    } else if (!event.shiftKey && document.activeElement === lastItem) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      ref={rootRef}
      className="splash"
      role="dialog"
      aria-modal="true"
      aria-labelledby="splash-title"
      onKeyDown={onKeyDown}
    >
      <header className="splash-bar">
        <p className="splash-wordmark">Quorum</p>
        <SheetClose onClose={onClose} />
      </header>
      <div className="splash-layout">
        <div className="splash-stage" data-beat={beat} aria-hidden="true">
          <svg className="splash-table" viewBox="0 0 200 160">
            <defs>
              <linearGradient id="splash-wood" x1="0" y1="0" x2="1" y2="0.2">
                <stop offset="0%" stopColor="#3a2414" />
                <stop offset="42%" stopColor="#6a4a2c" />
                <stop offset="100%" stopColor="#24140c" />
              </linearGradient>
              <linearGradient id="splash-felt" x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#243028" />
                <stop offset="100%" stopColor="#121814" />
              </linearGradient>
              <radialGradient id="splash-sheen" cx="32%" cy="28%" r="70%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.14" />
                <stop offset="70%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
            </defs>
            <ellipse
              cx="100"
              cy="132"
              rx="62"
              ry="8"
              className="splash-floor"
            />
            <rect x="60" y="50" width="80" height="48" rx="5" fill="#1a100c" />
            <rect
              x="58"
              y="48"
              width="84"
              height="52"
              rx="5"
              fill="url(#splash-wood)"
            />
            <rect
              x="64"
              y="54"
              width="72"
              height="40"
              rx="3"
              fill="url(#splash-felt)"
            />
            <rect
              x="64"
              y="54"
              width="72"
              height="40"
              rx="3"
              fill="url(#splash-sheen)"
            />
            <rect
              className="splash-inlay"
              x="58"
              y="48"
              width="84"
              height="52"
              rx="5"
            />
            {beat === 1 ?
              <g className="splash-page" transform="rotate(-8 118 74)">
                <path d="M108 64h12l6 6v16h-18z" />
                <path d="M120 64v6h6" />
              </g>
            : null}
            {SEATS.map((seat) => (
              <g
                key={seat.id}
                className={`splash-seat splash-seat-${toneFor(beat, seat.id)}`}
              >
                <circle cx={seat.x} cy={seat.y} r="7.2" />
                <circle cx={seat.x} cy={seat.y} r="2.5" />
              </g>
            ))}
          </svg>
          {beat === 0 ?
            <span
              className="splash-label"
              data-place="above"
              style={{ left: "50%", top: "14%" }}
            >
              Coworkers
            </span>
          : null}
          {beat === 1 ?
            <span
              className="splash-label"
              data-place="below"
              style={{ left: "60%", top: "66%" }}
            >
              Instructions
              <em>Optional</em>
            </span>
          : null}
          {SEATS.map((seat) => {
            const label = labelFor(beat, seat.id);
            if (!label) return null;
            const anchor = labelAnchor(seat);
            return (
              <span
                key={seat.id}
                className="splash-label"
                data-place={seat.place}
                data-tone={label.tone}
                style={{
                  left: `${(anchor.x / 200) * 100}%`,
                  top: `${(anchor.y / 160) * 100}%`,
                }}
              >
                {label.text}
                {label.note ?
                  <em>{label.note}</em>
                : null}
              </span>
            );
          })}
          {beat === 3 ?
            <span className="splash-health">
              <i />
              Unproven
            </span>
          : null}
        </div>
        <div className="splash-copy">
          <ol className="splash-steps">
            {BEATS.map((item, index) => (
              <li key={item.kicker}>
                <button
                  type="button"
                  aria-current={index === beat ? "step" : undefined}
                  aria-label={`${item.kicker}. ${item.title}`}
                  onClick={() => setBeat(clampBeat(index))}
                />
              </li>
            ))}
          </ol>
          <p className="splash-live" aria-live="polite">
            {current.kicker}. {current.title} {current.body}
          </p>
          <div key={beat} className="splash-beat">
            <p className="eyebrow">{current.kicker}</p>
            <h1 id="splash-title">{current.title}</h1>
            <p className="splash-body">{current.body}</p>
          </div>
          <div className="splash-actions">
            {last ? null : (
              <button type="button" className="text-btn" onClick={onClose}>
                Sit down
              </button>
            )}
            <button
              type="button"
              className="solid-btn"
              data-splash-primary
              onClick={() => {
                if (last) onClose();
                else setBeat(clampBeat(beat + 1));
              }}
            >
              {last ? "Sit down" : "Continue"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function labelAnchor(seat: { x: number; y: number; place: LabelPlace }): {
  x: number;
  y: number;
} {
  const gap = 18;
  switch (seat.place) {
    case "below":
      return { x: seat.x, y: seat.y + gap };
    case "above":
      return { x: seat.x, y: seat.y - gap };
    case "left":
      return { x: seat.x - gap, y: seat.y };
    case "right":
      return { x: seat.x + gap, y: seat.y };
    default: {
      const _exhaustive: never = seat.place;
      return _exhaustive;
    }
  }
}

function clampBeat(index: number): BeatIndex {
  if (index <= 0) return 0;
  if (index === 1) return 1;
  if (index === 2) return 2;
  return 3;
}

function toneFor(beat: BeatIndex, id: SeatId): SeatTone {
  switch (beat) {
    case 0:
      return "idle";
    case 1:
      return "dim";
    case 2:
      if (id === "a") return "used";
      if (id === "d") return "skipped";
      return "dim";
    case 3:
      return "idle";
    default: {
      const _exhaustive: never = beat;
      return _exhaustive;
    }
  }
}

function labelFor(
  beat: BeatIndex,
  id: SeatId,
): { text: string; note?: string; tone?: string } | null {
  switch (beat) {
    case 0:
    case 1:
      return null;
    case 2:
      if (id === "a") return { text: "Used", tone: "used" };
      if (id === "d") return { text: "Skipped", tone: "skipped" };
      return null;
    case 3:
      return null;
    default: {
      const _exhaustive: never = beat;
      return _exhaustive;
    }
  }
}
