import { useEffect, useRef, useState } from "react";
import { pickProjectDirectory } from "./api";
import {
  TABLE_SEAT_CAPACITY,
  type Seat,
  type SeatJevMeta,
} from "@quorum/schema";
import { AgentAvatar } from "./Avatar";
import { formatChance, rectSeatPositions } from "./format";
import { PageIcon } from "./PageIcon";
import { bioAnchor, bioShift, SeatBio, type SeatState } from "./SeatBio";
import { seatViewTransitionName } from "./viewTransition";
import { WeightIcon } from "./WeightIcon";

const SEAT_RING = { halfW: 41, halfH: 37 };
const GHOST_RING = { halfW: 26, halfH: 19 };

type Props = {
  root: string;
  seated: Seat[];
  benched: Seat[];
  ghosts: Array<{ name: string }>;
  selectedId: string | null;
  expandedId: string | null;
  detailId: string | null;
  litSeatIds: string[];
  skippedSeatIds: string[];
  seatJevMeta: Record<string, SeatJevMeta>;
  seatSpawnP: Record<string, number>;
  instructionsFilled: boolean;
  instructionsOpen: boolean;
  onOpenInstructions: () => void;
  onSelectSeat: (id: string) => void;
  onOpenPrompt: (id: string) => void;
  onCloseCard: () => void;
  onSelectEmptySeat: () => void;
  onOpenRoot: (path: string) => void | Promise<void>;
  onOpenLoad: () => void;
  loadOpen: boolean;
};

function stateFor(id: string, lit: string[], skipped: string[]): SeatState {
  if (lit.includes(id)) return "lit";
  if (skipped.includes(id)) return "skipped";
  return "idle";
}

export function RoundTable({
  root,
  seated,
  benched,
  ghosts,
  selectedId,
  expandedId,
  detailId,
  litSeatIds,
  skippedSeatIds,
  seatJevMeta,
  seatSpawnP,
  instructionsFilled,
  instructionsOpen,
  onOpenInstructions,
  onSelectSeat,
  onOpenPrompt,
  onCloseCard,
  onSelectEmptySeat,
  onOpenRoot,
  onOpenLoad,
  loadOpen,
}: Props) {
  const emptyCount = Math.max(0, TABLE_SEAT_CAPACITY - seated.length);
  const seats = rectSeatPositions(
    TABLE_SEAT_CAPACITY,
    SEAT_RING.halfW,
    SEAT_RING.halfH,
  );
  const ghostSpots = rectSeatPositions(
    Math.max(ghosts.length, 1),
    GHOST_RING.halfW,
    GHOST_RING.halfH,
  );
  const showBench = benched.length > 0 || seated.length >= TABLE_SEAT_CAPACITY;
  const weightRef = useRef<HTMLButtonElement>(null);
  const liftWeight = () => animateWeight(weightRef.current, "up");
  const dropWeight = (event: {
    currentTarget: HTMLButtonElement;
    relatedTarget: EventTarget | null;
  }) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    animateWeight(event.currentTarget, "down");
  };
  const liftPage = (event: { currentTarget: HTMLButtonElement }) =>
    animatePage(event.currentTarget, "up");
  const dropPage = (event: {
    currentTarget: HTMLButtonElement;
    relatedTarget: EventTarget | null;
  }) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    animatePage(event.currentTarget, "down");
  };
  return (
    <div className="table-scene">
      <div className="table-fit">
        <div className="table-wrap">
          <svg className="table-svg" viewBox="0 0 140 80" aria-hidden="true">
            <defs>
              <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0.12">
                <stop offset="0%" stopColor="#3a2414" />
                <stop offset="22%" stopColor="#5c3c24" />
                <stop offset="48%" stopColor="#6a4a2c" />
                <stop offset="78%" stopColor="#4a301c" />
                <stop offset="100%" stopColor="#24140c" />
              </linearGradient>
              <linearGradient id="felt" x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#243028" />
                <stop offset="100%" stopColor="#121814" />
              </linearGradient>
              <radialGradient id="sheen" cx="30%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.1" />
                <stop offset="55%" stopColor="#ffffff" stopOpacity="0.02" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect
              x="21.4"
              y="18.4"
              width="97.2"
              height="45.2"
              rx="3.2"
              fill="#1a100c"
            />
            <rect
              x="20"
              y="17"
              width="100"
              height="46"
              rx="3.4"
              fill="url(#wood)"
            />
            <rect
              x="21.4"
              y="18.3"
              width="97.2"
              height="43.4"
              rx="2.8"
              fill="none"
              stroke="#c9a56a"
              strokeWidth="0.8"
              opacity="0.85"
            />
            <rect
              x="25.5"
              y="21.2"
              width="89"
              height="37.6"
              rx="2.2"
              fill="url(#felt)"
              opacity="0.55"
            />
            <rect
              x="42"
              y="26"
              width="56"
              height="28"
              rx="1.1"
              fill="none"
              stroke="#c9a56a"
              strokeWidth="0.22"
              opacity="0.32"
            />
            <rect
              x="20"
              y="17"
              width="100"
              height="46"
              rx="3.4"
              fill="url(#sheen)"
            />
          </svg>
          <button
            type="button"
            ref={weightRef}
            className={`table-weight${loadOpen ? " open" : ""}`}
            onClick={onOpenLoad}
            onPointerEnter={liftWeight}
            onPointerLeave={dropWeight}
            onFocus={liftWeight}
            onBlur={dropWeight}
            aria-expanded={loadOpen}
            aria-label="Table load"
            title="Table load"
          >
            <span className="table-weight-shadow" />
            <span className="table-weight-dust" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
              <span />
            </span>
            <WeightIcon />
          </button>
          <button
            type="button"
            className={`table-page${instructionsOpen ? " open" : ""}${instructionsFilled ? " filled" : ""}`}
            onClick={onOpenInstructions}
            onPointerEnter={liftPage}
            onPointerLeave={dropPage}
            onFocus={liftPage}
            onBlur={dropPage}
            aria-expanded={instructionsOpen}
            aria-label="Instructions"
            title="Instructions"
          >
            <span className="table-page-shadow" />
            <PageIcon />
          </button>
          {seated.map((seat, i) => {
            const pos = seats[i] ?? { x: 0, y: 0 };
            const state = stateFor(seat.id, litSeatIds, skippedSeatIds);
            return (
              <SeatButton
                key={seat.id}
                seat={seat}
                selected={selectedId === seat.id}
                expanded={expandedId === seat.id}
                detailOpen={detailId === seat.id}
                state={state}
                pos={pos}
                meta={seatJevMeta?.[seat.id]}
                spawnP={seatSpawnP[seat.id] ?? 0}
                onSelect={() => onSelectSeat(seat.id)}
                onOpenPrompt={() => onOpenPrompt(seat.id)}
                onClose={onCloseCard}
              />
            );
          })}
          {Array.from({ length: emptyCount }, (_, i) => {
            const pos = seats[seated.length + i] ?? { x: 0, y: 0 };
            return (
              <button
                key={`empty-${i}`}
                type="button"
                className="seat empty add"
                style={{ left: `${50 + pos.x}%`, top: `${50 + pos.y}%` }}
                onClick={onSelectEmptySeat}
                aria-label="Add a coworker"
              >
                <div className="chair">+</div>
                <div className="seat-name">add</div>
              </button>
            );
          })}
          {ghosts.map((ghost, i) => {
            const pos = ghostSpots[i] ?? { x: 0, y: 0 };
            return (
              <div
                key={`ghost-${ghost.name}-${i}`}
                className="ghost-seat"
                data-state="ghost"
                style={{ left: `${50 + pos.x}%`, top: `${50 + pos.y}%` }}
                title="Ad-hoc ghost — not a Table seat"
              >
                <div className="chair">
                  <AgentAvatar seed={ghost.name} name={ghost.name} />
                </div>
                <div className="seat-name">{ghost.name} · ghost</div>
              </div>
            );
          })}
          <ProjectField root={root} onOpenRoot={onOpenRoot} />
        </div>
      </div>
      {showBench ?
        <OverflowBench
          seats={benched}
          selectedId={selectedId}
          expandedId={expandedId}
          detailId={detailId}
          litSeatIds={litSeatIds}
          skippedSeatIds={skippedSeatIds}
          seatJevMeta={seatJevMeta}
          seatSpawnP={seatSpawnP}
          onCloseCard={onCloseCard}
          showAdd={seated.length >= TABLE_SEAT_CAPACITY}
          onSelectSeat={onSelectSeat}
          onOpenPrompt={onOpenPrompt}
          onSelectEmptySeat={onSelectEmptySeat}
        />
      : null}
    </div>
  );
}

function folderName(path: string): string {
  const trimmed = path.trim().replace(/[/\\]+$/, "");
  return trimmed.split(/[/\\]/).filter(Boolean).pop() ?? "";
}

function ProjectField({
  root,
  onOpenRoot,
}: {
  root: string;
  onOpenRoot: (path: string) => void | Promise<void>;
}) {
  const [value, setValue] = useState(root);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const committing = useRef(false);
  const name = folderName(value);

  useEffect(() => {
    setValue(root);
  }, [root]);

  async function commit(next: string) {
    const path = next.trim();
    if (!path || path === root) return;
    setError(null);
    committing.current = true;
    try {
      await onOpenRoot(path);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Check the path and try again.",
      );
    } finally {
      committing.current = false;
    }
  }

  async function chooseFolder() {
    if (picking) return;
    setPicking(true);
    setError(null);
    try {
      const picked = await pickProjectDirectory(value.trim() || root);
      if (!picked) return;
      setValue(picked);
      if (picked !== root) await onOpenRoot(picked);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Check the path and try again.",
      );
    } finally {
      setPicking(false);
    }
  }

  return (
    <form
      className="center-project"
      onSubmit={(event) => {
        event.preventDefault();
        void commit(value);
      }}
    >
      <label htmlFor="project-path">Project</label>
      <div className="project-path">
        <input
          id="project-path"
          value={value}
          placeholder="/path/to/repo"
          spellCheck={false}
          title={root}
          aria-describedby={error ? "project-path-error" : undefined}
          onChange={(event) => setValue(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={() => {
            if (committing.current) return;
            setValue(root);
            setError(null);
          }}
        />
        {name ?
          <span className="project-name" aria-hidden="true">
            {name}
          </span>
        : null}
      </div>
      <button
        type="button"
        className="project-choose text-btn"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => void chooseFolder()}
        disabled={picking}
      >
        {picking ? "Choosing a folder…" : "Choose folder"}
      </button>
      {error ?
        <span className="center-error" id="project-path-error">
          {error}
        </span>
      : null}
    </form>
  );
}

function OverflowBench({
  seats,
  selectedId,
  expandedId,
  detailId,
  litSeatIds,
  skippedSeatIds,
  seatJevMeta,
  seatSpawnP,
  showAdd,
  onSelectSeat,
  onOpenPrompt,
  onCloseCard,
  onSelectEmptySeat,
}: {
  seats: Seat[];
  selectedId: string | null;
  expandedId: string | null;
  detailId: string | null;
  litSeatIds: string[];
  skippedSeatIds: string[];
  seatJevMeta: Record<string, SeatJevMeta>;
  seatSpawnP: Record<string, number>;
  showAdd: boolean;
  onSelectSeat: (id: string) => void;
  onOpenPrompt: (id: string) => void;
  onCloseCard: () => void;
  onSelectEmptySeat: () => void;
}) {
  return (
    <div className="bench">
      <div className="bench-rail" aria-hidden="true" />
      <p className="bench-label">Bench</p>
      <div className="bench-seats">
        {seats.map((seat) => (
          <SeatButton
            key={seat.id}
            seat={seat}
            selected={selectedId === seat.id}
            expanded={expandedId === seat.id}
            detailOpen={detailId === seat.id}
            state={stateFor(seat.id, litSeatIds, skippedSeatIds)}
            bench
            meta={seatJevMeta?.[seat.id]}
            spawnP={seatSpawnP[seat.id] ?? 0}
            onSelect={() => onSelectSeat(seat.id)}
            onOpenPrompt={() => onOpenPrompt(seat.id)}
            onClose={onCloseCard}
          />
        ))}
        {showAdd ?
          <button
            type="button"
            className="seat empty bench-add add"
            onClick={onSelectEmptySeat}
            aria-label="Add a coworker"
          >
            <div className="chair">+</div>
            <div className="seat-name">add</div>
          </button>
        : null}
      </div>
    </div>
  );
}

function jevNoteFor(state: SeatState, meta?: SeatJevMeta): string | null {
  if (meta?.overridden) return "overridden";
  if (state === "skipped" && typeof meta?.p === "number")
    return `${Math.round(meta.p * 100)}% match`;
  return null;
}

function SeatButton({
  seat,
  selected,
  expanded,
  detailOpen,
  state,
  pos,
  bench = false,
  meta,
  spawnP,
  onSelect,
  onOpenPrompt,
  onClose,
}: {
  seat: Seat;
  selected: boolean;
  expanded: boolean;
  detailOpen: boolean;
  state: SeatState;
  pos?: { x: number; y: number };
  bench?: boolean;
  meta?: SeatJevMeta;
  spawnP: number;
  onSelect: () => void;
  onOpenPrompt: () => void;
  onClose: () => void;
}) {
  const jevNote = jevNoteFor(state, meta);
  const vtName = seatViewTransitionName(seat.id);
  return (
    <div
      className={`seat ${selected ? "selected" : ""} ${expanded ? "expanded" : ""}`}
      data-state={state}
      data-overridden={meta?.overridden ? "true" : undefined}
      style={
        pos ? { left: `${50 + pos.x}%`, top: `${50 + pos.y}%` } : undefined
      }
    >
      <button
        type="button"
        className="seat-hit"
        onClick={() => {
          document.documentElement.dataset.vtAnchor = bioAnchor(pos, bench);
          onSelect();
        }}
        aria-expanded={expanded}
        title={`About ${formatChance(spawnP)} of work prompts run this agent (est.)`}
      >
        <div className="chair">
          <AgentAvatar seed={seat.id} name={seat.name} />
        </div>
        <div
          className="seat-name"
          style={{
            viewTransitionName: expanded || detailOpen ? undefined : vtName,
            visibility: expanded ? "hidden" : "visible",
            anchorName: `--${vtName}`,
          }}
        >
          {seat.name}
        </div>
        <div
          className="seat-odds"
          style={{ visibility: expanded ? "hidden" : "visible" }}
        >
          {formatChance(spawnP)}
        </div>
        {jevNote ?
          <div
            className="seat-jev"
            style={{ visibility: expanded ? "hidden" : "visible" }}
          >
            {jevNote}
          </div>
        : null}
      </button>
      {expanded ?
        <SeatBio
          kind="seat"
          seat={seat}
          state={state}
          meta={meta}
          transitionName={detailOpen ? undefined : vtName}
          anchor={bioAnchor(pos, bench)}
          shift={bioShift(pos)}
          positionAnchor={
            bioAnchor(pos, bench) === "above" ? `--${vtName}` : undefined
          }
          onOpenDetails={onOpenPrompt}
          onClose={onClose}
        />
      : null}
    </div>
  );
}

const WEIGHT_LIFT = {
  duration: 780,
  easing: "cubic-bezier(0.72, 0, 0.08, 1)",
  fill: "forwards",
} as const;
const WEIGHT_DROP = {
  duration: 150,
  easing: "cubic-bezier(0.15, 0.9, 0.3, 1)",
  fill: "forwards",
} as const;
const WEIGHT_LIFT_Y = "-28px";
const PAGE_LIFT = {
  duration: 750,
  easing: "cubic-bezier(0.22, 1.12, 0.36, 1)",
  fill: "forwards",
} as const;
const PAGE_FALL = {
  duration: 660,
  easing: "linear",
  fill: "forwards",
} as const;
const PAGE_UP = "translateY(-12px) rotate(2deg)";
const DUST_POOF = { duration: 520, easing: "linear", fill: "none" } as const;
const DUST_MOTES = [
  { x: 0, y: 5, scaleX: 1.05, scaleY: 0.85 },
  { x: -16, y: 1, scaleX: 1.1, scaleY: 0.95 },
  { x: -22, y: -3, scaleX: 0.7, scaleY: 0.65 },
  { x: 16, y: 1, scaleX: 1.05, scaleY: 0.9 },
  { x: 22, y: -3, scaleX: 0.65, scaleY: 0.6 },
] as const;

function animatePage(page: HTMLButtonElement | null, direction: "up" | "down") {
  if (!page || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return;
  const svg = page.querySelector("svg");
  if (!(svg instanceof SVGElement)) return;
  if (direction === "up") {
    play(svg, readTransform(svg), PAGE_UP, PAGE_LIFT);
    return;
  }
  const from = readTransform(svg);
  if (!isLifted(svg)) {
    play(svg, from, "none", {
      duration: 220,
      easing: "ease-out",
      fill: "none",
    });
    return;
  }
  for (const animation of svg.getAnimations()) animation.cancel();
  svg.animate(
    [
      { transform: from },
      { transform: "translate(-8px, -4px) rotate(-4deg)", offset: 0.45 },
      { transform: "none" },
    ],
    PAGE_FALL,
  );
}

function animateWeight(
  weight: HTMLButtonElement | null,
  direction: "up" | "down",
) {
  if (!weight || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return;
  const svg = weight.querySelector("svg");
  const shadow = weight.querySelector(".table-weight-shadow");
  if (!(svg instanceof SVGElement) || !(shadow instanceof HTMLElement)) return;
  const rising = direction === "up";
  const lifted = isLifted(svg);
  const shadowStyle = getComputedStyle(shadow);
  if (rising) clearDust(weight);
  const motion = play(
    svg,
    readTransform(svg),
    rising ? `translateY(${WEIGHT_LIFT_Y})` : "translateY(0)",
    rising ? WEIGHT_LIFT : WEIGHT_DROP,
  );
  if (!rising && lifted) {
    void motion.finished
      .then(() => {
        poofDust(weight);
      })
      .catch(() => {});
  }
  play(
    shadow,
    {
      width: `${shadow.getBoundingClientRect().width}px`,
      height: shadowStyle.height,
      filter: shadowStyle.filter,
      opacity: shadowStyle.opacity,
    },
    rising ?
      { width: "78px", height: "24px", filter: "blur(10px)", opacity: "0.3" }
    : { width: "30px", height: "10px", filter: "blur(1.5px)", opacity: "1" },
    rising ?
      { ...WEIGHT_LIFT, duration: 900 }
    : { ...WEIGHT_DROP, fill: "none" },
  );
}

function isLifted(el: Element): boolean {
  const value = getComputedStyle(el).transform;
  if (value === "none") return false;
  return new DOMMatrix(value).m42 < -8;
}

function poofDust(weight: HTMLElement) {
  const motes = weight.querySelectorAll(".table-weight-dust span");
  motes.forEach((mote, index) => {
    const moteMotion = DUST_MOTES[index];
    if (!moteMotion) return;
    for (const animation of mote.getAnimations()) animation.cancel();
    const { x, y, scaleX, scaleY } = moteMotion;
    mote.animate(
      [
        { transform: "translate(-50%, -20%) scale(0.35, 0.4)", opacity: 0.9 },
        {
          transform: `translate(calc(-50% + ${x * 0.72}px), calc(-20% + ${y * 0.72}px)) scale(${scaleX * 0.9}, ${scaleY * 0.9})`,
          opacity: 0.72,
          offset: 0.22,
        },
        {
          transform: `translate(calc(-50% + ${x}px), calc(-20% + ${y}px)) scale(${scaleX}, ${scaleY})`,
          opacity: 0.4,
          offset: 0.55,
        },
        {
          transform: `translate(calc(-50% + ${x * 1.08}px), calc(-20% + ${y}px)) scale(${scaleX * 1.12}, ${scaleY * 1.05})`,
          opacity: 0,
        },
      ],
      DUST_POOF,
    );
  });
}

function clearDust(weight: HTMLElement) {
  weight.querySelectorAll(".table-weight-dust span").forEach((mote) => {
    for (const animation of mote.getAnimations()) animation.cancel();
  });
}

function play(
  el: Element,
  from: string | Record<string, string>,
  to: string | Record<string, string>,
  options: KeyframeAnimationOptions,
): Animation {
  const fromFrame = typeof from === "string" ? { transform: from } : from;
  const toFrame = typeof to === "string" ? { transform: to } : to;
  for (const animation of el.getAnimations()) animation.cancel();
  return el.animate([fromFrame, toFrame], options);
}

function readTransform(el: Element): string {
  const value = getComputedStyle(el).transform;
  return value === "none" ? "translateY(0)" : value;
}
