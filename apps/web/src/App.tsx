import { useEffect, useMemo, useState } from "react";
import type { Harness, Seat } from "@table/schema";
import { CATALOG_CHIPS } from "@table/catalog";
import {
  addSeat,
  applyManager,
  fetchProject,
  openRepo,
  removeSeat,
  saveHarness,
  sendSkipFeedback,
  type ProjectSnapshot,
} from "./api";
import { AddCoworker } from "./AddCoworker";
import { healthLabel } from "./format";
import { CoworkerInspector, EmptyInspector, ManagerInspector } from "./Inspector";
import { Interview } from "./Interview";
import { ResultsStrip } from "./ResultsStrip";
import { RoundTable } from "./RoundTable";
import { SkipFeedback } from "./SkipFeedback";

type Selection = "12" | string | null;

export function App() {
  const [snap, setSnap] = useState<ProjectSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [path, setPath] = useState("");
  const [selection, setSelection] = useState<Selection>("12");
  const [hiring, setHiring] = useState(false);
  const [interview, setInterview] = useState(false);
  const [draft, setDraft] = useState<Harness | null>(null);

  useEffect(() => {
    void fetchProject()
      .then((s) => {
        setSnap(s);
        setDraft(s.harness);
        setPath(s.root);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setHiring(false);
      setInterview(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const harness = draft ?? snap?.harness;
  const seated = useMemo(() => harness?.seats.filter((s) => s.placement === "seated") ?? [], [harness]);
  const bench = useMemo(() => harness?.seats.filter((s) => s.placement === "bench") ?? [], [harness]);
  const selectedSeat = harness?.seats.find((s) => s.id === selection);

  async function persist(next: Harness) {
    const saved = await saveHarness(next);
    setSnap(saved);
    setDraft(saved.harness);
  }

  async function connect(target: string) {
    setError(null);
    const opened = await openRepo(target);
    setSnap(opened);
    setDraft(opened.harness);
    setPath(opened.root);
  }

  if (!snap || !harness) {
    return (
      <div className="connect">
        <p className="eyebrow">Table</p>
        <h1>Sit at 12. Hire the harness.</h1>
        <p className="help">
          v1 is local — pick a Claude Code project folder. No auth. The picture is how you manage the
          teammates.
        </p>
        {error ? <p className="help">{error}</p> : <p className="help">Starting… if the API is down, enter a path.</p>}
        <div className="connect-row">
          <input value={path} placeholder="/path/to/repo" onChange={(e) => setPath(e.target.value)} />
          <button type="button" className="solid-btn" onClick={() => void connect(path)}>
            Open
          </button>
        </div>
      </div>
    );
  }

  const catalog = snap.catalog.length ? snap.catalog : CATALOG_CHIPS;

  return (
    <div className="app">
      <header className="topbar">
        <div className="wordmark">
          <h1>Table</h1>
          <p>{snap.root}</p>
        </div>
        <div className="top-actions">
          <span className="health-pin" data-status={snap.health.status} title={snap.health.reasons.map((r) => r.detail).join("\n")}>
            <i />
            {healthLabel(snap.health.status)}
          </span>
          <button type="button" className="ghost-btn" onClick={() => setInterview(true)}>
            Interview
          </button>
          <button type="button" className="solid-btn" onClick={() => setHiring(true)}>
            Add coworker
          </button>
        </div>
      </header>
      <ResultsStrip results={snap.results} />
      <div className="stage">
        <div className="canvas">
          <RoundTable
            title={harness.manager.title}
            seated={seated}
            ghosts={snap.lighting.ghosts}
            selectedId={selection}
            litSeatIds={snap.lighting.litSeatIds}
            skippedSeatIds={snap.lighting.skippedSeatIds}
            onSelectManager={() => setSelection("12")}
            onSelectSeat={(id) => setSelection(id)}
          />
          <div className="bench">
            <span className="bench-label">Bench</span>
            {bench.length === 0 ? <span className="help">empty</span> : null}
            {bench.map((seat) => (
              <button
                key={seat.id}
                type="button"
                className={`bench-chip ${selection === seat.id ? "selected" : ""}`}
                data-state={snap.lighting.litSeatIds.includes(seat.id) ? "lit" : "idle"}
                onClick={() => setSelection(seat.id)}
              >
                {seat.name}
              </button>
            ))}
            <button type="button" className="add-chip" onClick={() => setHiring(true)}>
              + coworker
            </button>
          </div>
        </div>
        {selection === "12" ? (
          <ManagerInspector
            manager={harness.manager}
            onChange={(manager) => setDraft({ ...harness, manager })}
            onSave={() => void persist(harness)}
          />
        ) : selectedSeat ? (
          <CoworkerInspector
            seat={selectedSeat}
            catalog={catalog}
            onChange={(seat) =>
              setDraft({
                ...harness,
                seats: harness.seats.map((s) => (s.id === seat.id ? seat : s)),
              })
            }
            onSave={() => void persist(harness)}
            onRemove={() =>
              void removeSeat(selectedSeat.id).then((s) => {
                setSnap(s);
                setDraft(s.harness);
                setSelection("12");
              })
            }
          />
        ) : (
          <EmptyInspector harness={harness} />
        )}
      </div>
      {snap.health.reasons.length > 0 ? (
        <ul className="reason-list">
          {snap.health.reasons.slice(0, 4).map((r) => (
            <li key={r.code}>{r.detail}</li>
          ))}
        </ul>
      ) : null}
      <SkipFeedback
        pending={snap.results.pendingSkipFeedback}
        seatName={(id) => harness.seats.find((s) => s.id === id)?.name ?? id}
        onAnswer={(item, markedWrong) =>
          void sendSkipFeedback({ runId: item.runId, seatId: item.seatId, markedWrong }).then((s) => {
            setSnap(s);
            setDraft(s.harness);
          })
        }
      />
      {hiring ? (
        <AddCoworker
          catalog={catalog}
          onClose={() => setHiring(false)}
          onHire={(input) =>
            void addSeat(input).then((s) => {
              setSnap(s);
              setDraft(s.harness);
              setHiring(false);
              const hired = s.harness.seats.at(-1);
              if (hired) setSelection(hired.id);
            })
          }
        />
      ) : null}
      {interview ? (
        <Interview
          onClose={() => setInterview(false)}
          onApplyManager={async (manager, project) => {
            const s = await applyManager(manager, project);
            setSnap(s);
            setDraft(s.harness);
            setSelection("12");
          }}
          onAcceptSeat={async (seat: Seat) => {
            const s = await addSeat({
              name: seat.name,
              placement: seat.placement,
              jobChip: seat.jobChip,
              functionChips: seat.functionChips,
              metadataChips: seat.metadataChips,
              weight: seat.weight,
              promptMode: seat.promptMode,
              promptBody: seat.promptBody,
            });
            setSnap(s);
            setDraft(s.harness);
          }}
        />
      ) : null}
    </div>
  );
}
