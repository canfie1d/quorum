import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RosterFocus, SeatFocus } from "@quorum/schema";
import { fetchLoad } from "./api";
import { TokenIcon } from "./TokenIcon";
import { formatAgents, formatChance, formatTokens } from "./format";
import { SheetClose } from "./SheetClose";

type Props = {
  live: RosterFocus;
  closing: boolean;
  onClose: () => void;
  onClosed: () => void;
};

export function LoadSheet({ live, closing, onClose, onClosed }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState<RosterFocus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const weight = document.querySelector(".table-weight");
    if (!sheet || !(weight instanceof HTMLElement)) return;
    sheet.style.animation = "none";
    const from = weight.getBoundingClientRect();
    const to = sheet.getBoundingClientRect();
    const x = from.left + from.width / 2 - to.left;
    const y = from.top + from.height / 2 - to.top;
    sheet.style.transformOrigin = `${x}px ${y}px`;
    void sheet.offsetWidth;
    sheet.style.animation = "";
  }, []);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    void fetchLoad()
      .then((data) => {
        if (cancelled) return;
        setReport(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const focus = report ?? live;
  const pileExtra = Math.max(0, focus.worstTokens - focus.expectedTokens);
  const alwaysRest =
    focus.alwaysBreakdown.cards +
    focus.alwaysBreakdown.skillChrome +
    focus.alwaysBreakdown.leadBrief;
  const maxExpected = Math.max(...focus.seats.map((s) => s.expectedTokens), 1);

  return (
    <div
      className="overlay load-overlay"
      data-closing={closing ? "true" : undefined}
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div
        ref={sheetRef}
        className="sheet load-sheet"
        data-closing={closing ? "true" : undefined}
        role="dialog"
        aria-labelledby="load-sheet-heading"
        aria-busy={busy}
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={(e) => {
          if (
            e.target !== e.currentTarget ||
            e.animationName !== "load-sheet-out"
          )
            return;
          onClosed();
        }}
      >
        <SheetClose onClose={onClose} />
        <div className="load-sheet-head">
          <div>
            <p className="eyebrow" id="load-sheet-heading">
              Table load
            </p>
            <p className="help">
              Extra tokens a work prompt pays for this table. The roster is
              always on, then whoever runs.
            </p>
          </div>
          <p className="focus-value">
            {formatTokens(focus.expectedTokens)}
            <TokenIcon className="token-mark" />
          </p>
        </div>
        <p className="help load-caption">
          {busy && !report ?
            "Counting compiled files and recent work prompts…"
          : mixCaption(focus)}
        </p>
        {error ?
          <p className="help load-error">Unable to check load. {error}</p>
        : null}

        <LoadStack
          segments={[
            {
              id: "protocol",
              tokens: focus.alwaysBreakdown.protocol,
              label: "Protocol",
            },
            { id: "skill", tokens: alwaysRest, label: "Roster" },
            {
              id: "files",
              tokens: focus.expectedSpawnParts.file,
              label: "Agent files",
            },
            {
              id: "findings",
              tokens: focus.expectedSpawnParts.findings,
              label: "Findings",
            },
            {
              id: "tools",
              tokens: focus.expectedSpawnParts.tools,
              label: "Tools",
            },
            { id: "pile", tokens: pileExtra, label: "Pile-up extra" },
          ]}
          detail
        />
        <ul className="load-legend">
          <li>
            <i data-part="protocol" />
            Protocol {formatTokens(focus.alwaysBreakdown.protocol)}
          </li>
          <li>
            <i data-part="skill" />
            Roster {formatTokens(alwaysRest)}
          </li>
          <li>
            <i data-part="files" />
            Agent files {formatTokens(focus.expectedSpawnParts.file)}
          </li>
          <li>
            <i data-part="findings" />
            Findings {formatTokens(focus.expectedSpawnParts.findings)}
          </li>
          <li>
            <i data-part="tools" />
            Tools {formatTokens(focus.expectedSpawnParts.tools)}
          </li>
          {pileExtra > 0 ?
            <li>
              <i data-part="pile" />
              Pile-up extra {formatTokens(pileExtra)}
            </li>
          : null}
        </ul>

        <dl className="load-scenarios">
          <div>
            <dt>Typical</dt>
            <dd>{formatTokens(focus.expectedTokens)}</dd>
            <p>
              {formatAgents(focus.expectedSpawns)} agents run. About{" "}
              {formatAgents(focus.expectedMatches)} seats match; a match sits
              out when the tokens aren't worth the risk of poor work.
            </p>
          </div>
          <div>
            <dt>If they pile up</dt>
            <dd>{formatTokens(focus.worstTokens)}</dd>
            <p>
              All {focus.worstSpawns} can run — every agent file, plus tools and
              findings — when each one is worth bringing in.
            </p>
          </div>
          <div>
            <dt>Always on</dt>
            <dd>{formatTokens(focus.alwaysTokens)}</dd>
            <p>
              Locked protocol {formatTokens(focus.alwaysBreakdown.protocol)},
              roster cards {formatTokens(focus.alwaysBreakdown.cards)}
              {focus.alwaysBreakdown.leadBrief > 0 ?
                `, instructions ${formatTokens(focus.alwaysBreakdown.leadBrief)}`
              : ""}
              . Paid even when nobody runs.
            </p>
          </div>
        </dl>

        {focus.seats.length > 0 ?
          <section
            className="load-coworkers"
            aria-labelledby="load-coworkers-heading"
          >
            <p className="eyebrow" id="load-coworkers-heading">
              Coworkers
            </p>
            <p className="help">
              Extra is the card plus the chance they run times the cost of a
              run. A run is the agent file, tool turns, and a findings
              writeback.
            </p>
            <ul className="load-rows">
              {focus.seats.map((seat) => {
                const open = openId === seat.seatId;
                return (
                  <li key={seat.seatId} data-open={open ? "true" : undefined}>
                    <button
                      type="button"
                      className="load-row"
                      aria-expanded={open}
                      onClick={() => setOpenId(open ? null : seat.seatId)}
                    >
                      <span className="load-row-name">
                        {seat.name}
                        {seat.stub ?
                          <em>stub</em>
                        : null}
                      </span>
                      <span className="load-row-meter" aria-hidden="true">
                        <i
                          style={{
                            width: `${Math.max(6, (seat.expectedTokens / maxExpected) * 100)}%`,
                          }}
                        />
                      </span>
                      <span className="load-row-stats">
                        <span title="How often this seat would run">
                          {formatChance(seat.spawnP)}
                        </span>
                        <span title="Estimated extra tokens from this seat">
                          {formatTokens(seat.expectedTokens)}
                        </span>
                      </span>
                    </button>
                    {open ?
                      <SeatLoadDetail seat={seat} />
                    : null}
                  </li>
                );
              })}
            </ul>
          </section>
        : <p className="help">
            No coworkers. The skill still loads the protocol on every work
            prompt.
          </p>
        }

        {focus.clusters.length > 0 ?
          <section
            className="load-overlap"
            aria-labelledby="load-overlap-heading"
          >
            <p className="eyebrow" id="load-overlap-heading">
              Overlap
            </p>
            <ul>
              {focus.clusters.map((cluster) => (
                <li key={cluster.seatIds.join("-")}>
                  {joinNames(cluster.names)} watch similar work — more than one
                  can run; a redundant run sits out when the tokens aren't worth
                  it.
                </li>
              ))}
            </ul>
          </section>
        : null}
      </div>
    </div>
  );
}

function SeatLoadDetail({ seat }: { seat: SeatFocus }) {
  const tools =
    seat.tools.length > 0 ? seat.tools.join(", ") : "no tools listed";
  return (
    <div className="load-detail">
      <dl>
        <div>
          <dt>Card</dt>
          <dd>{formatTokens(seat.alwaysTokens)}</dd>
        </div>
        <div>
          <dt>A run</dt>
          <dd>{formatTokens(seat.spawnTokens)}</dd>
        </div>
        <div>
          <dt>Runs</dt>
          <dd>{formatChance(seat.spawnP)}</dd>
        </div>
      </dl>
      <ul className="load-parts">
        <li>Agent file {formatTokens(seat.fileTokens)}</li>
        <li>Findings writeback {formatTokens(seat.findingsTokens)}</li>
        <li>
          Tools {formatTokens(seat.toolTokens)} · {tools}
        </li>
      </ul>
      <p className="help">{seatRunNote(seat)}</p>
    </div>
  );
}

function seatRunNote(seat: SeatFocus): string {
  const often = matchLine(seat);
  if (seat.overlapNames.length > 0) {
    return `${often} On work that also matches ${joinNames(seat.overlapNames)}, this seat may sit out when another run isn't worth the tokens.`;
  }
  return often;
}

function matchLine(seat: SeatFocus): string {
  switch (seat.matchSource) {
    case "observed":
      return `${formatChance(seat.observed ?? seat.matchP)} of recent consults ran them.`;
    case "work":
      return `About ${formatChance(seat.matchP)} of recent work prompts would run them.`;
    case "prior":
      return `About ${formatChance(seat.matchP)} of work would run them, guessed from job weight.`;
    default: {
      const _exhaustive: never = seat.matchSource;
      return _exhaustive;
    }
  }
}

function mixCaption(focus: RosterFocus): string {
  const files =
    focus.measured ?
      "Counted from agent files."
    : "Guessed from prompt length and tool lists.";
  switch (focus.mixSource) {
    case "observed":
      return `${files} Match rates from recent consults.`;
    case "work":
      return `${files} Match rates from the last ${focus.workSampleCount} work prompts.`;
    case "prior":
      return `${files} Match rates guessed from job weight. After a few work prompts this gets sharper.`;
    case "mixed":
      return `${files} Some seats use recent work, others still use job-weight guesses.`;
    default: {
      const _exhaustive: never = focus.mixSource;
      return _exhaustive;
    }
  }
}

export function LoadStack({
  segments,
  detail = false,
}: {
  segments: Array<{ id: string; tokens: number; label: string }>;
  detail?: boolean;
}) {
  return (
    <div
      className={detail ? "load-stack load-stack-detail" : "load-stack"}
      role="img"
      aria-label={segments
        .filter((s) => s.tokens > 0)
        .map((s) => `${s.label} ${formatTokens(s.tokens)}`)
        .join(", ")}
    >
      {segments.map((segment) => (
        <span
          key={segment.id}
          data-part={segment.id}
          title={`${segment.label} ${formatTokens(segment.tokens)}`}
          style={{ flexGrow: Math.max(0, Math.round(segment.tokens)) }}
        />
      ))}
    </div>
  );
}

function joinNames(names: string[]): string {
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}
