import { distinctManagerTitle, type Seat, type SeatJevMeta } from "@table/schema";
import { chipById, seatPrompt } from "@table/catalog";
import { SheetClose } from "./SheetClose";

export type SeatState = "idle" | "lit" | "skipped" | "ghost";
export type BioAnchor = "below" | "above" | "right";
export type BioShift = "center" | "east" | "west";

type ManagerBioProps = {
  kind: "manager";
  title: string;
  filled: boolean;
  promptBlurb: string;
  transitionName?: string;
  anchor: BioAnchor;
  shift?: BioShift;
  onOpenDetails: () => void;
  onClose: () => void;
};

type CoworkerBioProps = {
  kind: "seat";
  seat: Seat;
  state: SeatState;
  meta?: SeatJevMeta;
  transitionName?: string;
  anchor: BioAnchor;
  shift?: BioShift;
  positionAnchor?: string;
  onOpenDetails: () => void;
  onClose: () => void;
};

export type SeatBioProps = ManagerBioProps | CoworkerBioProps;

export function SeatBio(props: SeatBioProps) {
  switch (props.kind) {
    case "manager":
      return <ManagerCard {...props} />;
    case "seat":
      return <CoworkerCard {...props} />;
    default: {
      const _exhaustive: never = props;
      return _exhaustive;
    }
  }
}

function ManagerCard({
  title,
  filled,
  promptBlurb,
  transitionName,
  anchor,
  shift = "center",
  onOpenDetails,
  onClose,
}: ManagerBioProps) {
  const extraTitle = distinctManagerTitle(title);
  return (
    <div
      className="seat-bio"
      data-anchor={anchor}
      data-shift={shift}
      data-kind="manager"
      style={{ viewTransitionName: transitionName }}
    >
      <div className="plaque manager-card-head">
        <SheetClose onClose={onClose} />
        <b>YOU</b>
        <span>team lead</span>
      </div>
      <div className="manager-card-body">
        {filled && extraTitle ? <p className="seat-bio-role">{extraTitle}</p> : null}
        <p className="seat-bio-when">
          {filled ? "Teammates read you through this prompt." : "Fill this seat before you add anyone else."}
        </p>
        {promptBlurb ? <p className="seat-bio-quote">{promptBlurb}</p> : null}
        <button type="button" className="ghost-btn" onClick={onOpenDetails}>
          Configure
        </button>
      </div>
    </div>
  );
}

function CoworkerCard({
  seat,
  state,
  meta,
  transitionName,
  anchor,
  shift = "center",
  positionAnchor,
  onOpenDetails,
  onClose,
}: CoworkerBioProps) {
  const job = chipById(seat.jobChip);
  const jobName = job?.name ?? seat.jobChip;
  const showJob = jobName.toLowerCase() !== seat.name.toLowerCase();
  const status = coworkerStatus(state, meta);
  const promptBlurb = blurb(seatPrompt(seat));
  const bio = seat.whenToConsider.trim();

  return (
    <div
      className="seat-bio"
      data-anchor={anchor}
      data-shift={shift}
      data-kind="seat"
      style={{ viewTransitionName: transitionName, positionAnchor }}
    >
      <div className="seat-card-head">
        <SheetClose onClose={onClose} />
        <span>{seat.name}</span>
      </div>
      <div className="seat-card-body">
        {showJob ? <p className="seat-bio-role">{jobName}</p> : null}
        {status ? <StatusPill tone={status.tone} label={status.label} /> : null}
        <p className="seat-bio-when">{bio || "No bio yet."}</p>
        {promptBlurb ? <p className="seat-bio-quote">{promptBlurb}</p> : null}
        <button type="button" className="ghost-btn" onClick={onOpenDetails}>
          Configure
        </button>
      </div>
    </div>
  );
}

function StatusPill({
  tone,
  label,
}: {
  tone: "lit" | "out" | "over";
  label: string;
}) {
  return (
    <p className="bio-status" data-tone={tone}>
      <i />
      {label}
    </p>
  );
}

function coworkerStatus(
  state: SeatState,
  meta: SeatJevMeta | undefined,
): { tone: "lit" | "out" | "over"; label: string } | null {
  if (meta?.overridden) return { tone: "over", label: "Overridden — they ran" };
  if (state === "lit") return { tone: "lit", label: "In on the last prompt" };
  if (state === "skipped") {
    if (typeof meta?.p === "number") return { tone: "out", label: `Sat out · ${Math.round(meta.p * 100)}% match` };
    return { tone: "out", label: "Sat out" };
  }
  return null;
}

function blurb(text: string, max = 140): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max).trim()}…`;
}

export function bioAnchor(pos?: { x: number; y: number }, bench = false): BioAnchor {
  if (bench) return "above";
  if (pos && pos.y > 0) return "above";
  return "below";
}

export function bioShift(pos?: { x: number; y: number }): BioShift {
  if (!pos) return "center";
  if (pos.x < -8) return "east";
  if (pos.x > 8) return "west";
  return "center";
}
