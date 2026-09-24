import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { benchSeats, rosterFocus, tableSeats, type Harness, type Seat } from "@quorum/schema";
import {
  CATALOG_CHIPS,
  seatPrompt,
  seatVisiblePrompt,
  type InterviewResult,
} from "@quorum/catalog";
import {
  addSeats,
  addTeam,
  applyManager,
  fetchJevSettings,
  fetchProject,
  FileConsentRequired,
  grantFileConsent,
  NoProjectOpen,
  openRepo,
  pickProjectDirectory,
  removeSeat,
  saveHarness,
  saveInstructions,
  sendSkipFeedback,
  type JevSettings,
  type ProjectSnapshot,
} from "./api";
import { AddCoworker } from "./AddCoworker";
import { FileConsentDialog } from "./FileConsent";
import { healthLabel, healthProofLabel } from "./format";
import { ResultsPanel, SetupTodos } from "./Inspector";
import { JevSettingsDialog } from "./JevSettings";
import { LoadSheet } from "./LoadSheet";
import { RoundTable } from "./RoundTable";
import { SeatModal, type SeatModalTarget } from "./SeatModal";
import { SkipFeedback } from "./SkipFeedback";
import { rememberSplashDismissed, Splash, splashWasDismissed } from "./Splash";
import { withViewTransition, seatViewTransitionName } from "./viewTransition";

type OpenSeat = "manager" | string | null;

export function App() {
  const [snap, setSnap] = useState<ProjectSnapshot | null>(null);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [path, setPath] = useState("");
  const [selection, setSelection] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [hiring, setHiring] = useState(false);
  const [openSeat, setOpenSeat] = useState<OpenSeat>(null);
  const [loadOpen, setLoadOpen] = useState(false);
  const [loadClosing, setLoadClosing] = useState(false);
  const [draft, setDraft] = useState<Harness | null>(null);
  const [instructions, setInstructions] = useState("");
  const instructionsRoot = useRef<string | null>(null);
  const [fileAsk, setFileAsk] = useState<{ root: string } | null>(null);
  const [splashOpen, setSplashOpen] = useState(() => !splashWasDismissed());
  const [jev, setJev] = useState<JevSettings | null>(null);
  const [jevOpen, setJevOpen] = useState(false);
  const splashReturnFocus = useRef<HTMLElement | null>(null);
  const draftRef = useRef<Harness | null>(null);
  const snapRef = useRef<ProjectSnapshot | null>(null);
  const fileAskResolve = useRef<((ok: boolean) => void) | null>(null);
  draftRef.current = draft;
  snapRef.current = snap;
  if ((snap?.root ?? null) !== instructionsRoot.current) {
    instructionsRoot.current = snap?.root ?? null;
    setInstructions(snap?.instructions ?? "");
  }

  useEffect(() => {
    fetchJevSettings()
      .then(setJev)
      .catch(() => setJev(null));
  }, []);

  function requestFileConsent(root: string): Promise<boolean> {
    fileAskResolve.current?.(false);
    return new Promise((resolve) => {
      fileAskResolve.current = resolve;
      setFileAsk({ root });
    });
  }

  function settleFileConsent(ok: boolean) {
    const resolve = fileAskResolve.current;
    fileAskResolve.current = null;
    setFileAsk(null);
    resolve?.(ok);
  }

  async function allowFileCreate(root: string): Promise<boolean> {
    const ok = await requestFileConsent(root);
    if (!ok) return false;
    await grantFileConsent(root);
    return true;
  }

  async function writeProject<T>(root: string, run: () => Promise<T>): Promise<T | null> {
    try {
      return await run();
    } catch (err: unknown) {
      if (!(err instanceof FileConsentRequired)) throw err;
      const allowed = await allowFileCreate(err.root || root);
      if (!allowed) return null;
      return await run();
    }
  }

  const openLoad = () => {
    setLoadClosing(false);
    setLoadOpen(true);
  };

  const closeLoad = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLoadClosing(false);
      setLoadOpen(false);
      return;
    }
    setLoadClosing(true);
  };

  const finishLoadClose = () => {
    setLoadClosing(false);
    setLoadOpen(false);
  };

  useEffect(() => {
    let cancelled = false;
    async function load(initial = false) {
      try {
        const s = await fetchProject();
        if (cancelled) return;
        setError(null);
        setSnap(s);
        setPath(s.root);
        const currentDraft = draftRef.current;
        const currentSnap = snapRef.current;
        const dirty =
          Boolean(currentDraft) &&
          Boolean(currentSnap) &&
          JSON.stringify(currentDraft) !== JSON.stringify(currentSnap?.harness);
        if (initial || !dirty) setDraft(s.harness);
      } catch (err: unknown) {
        if (err instanceof NoProjectOpen) return;
        if (initial && !cancelled && err instanceof FileConsentRequired) {
          setPath(err.root);
          setBooting(false);
          const allowed = await allowFileCreate(err.root);
          if (cancelled || !allowed) return;
          try {
            const opened = await openRepo(err.root);
            if (cancelled) return;
            setError(null);
            setSnap(opened);
            setDraft(opened.harness);
            setPath(opened.root);
          } catch (openErr: unknown) {
            if (!cancelled) setError(openErr instanceof Error ? openErr.message : String(openErr));
          }
          return;
        }
        if (initial && !cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (initial && !cancelled) setBooting(false);
      }
    }
    void load(true);
    const id = window.setInterval(() => void load(false), 2000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const openSplash = useCallback(() => {
    splashReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSplashOpen(true);
  }, []);

  const closeSplash = useCallback(() => {
    rememberSplashDismissed();
    setSplashOpen(false);
    const back = splashReturnFocus.current;
    splashReturnFocus.current = null;
    window.requestAnimationFrame(() => back?.focus());
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (splashOpen) {
        closeSplash();
        return;
      }
      if (fileAsk) {
        settleFileConsent(false);
        return;
      }
      if (loadOpen) {
        closeLoad();
        return;
      }
      if (openSeat) {
        collapseCard();
        return;
      }
      if (hiring) {
        setHiring(false);
        return;
      }
      if (expandedId) {
        collapseCard();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openSeat, hiring, expandedId, loadOpen, fileAsk, splashOpen, closeSplash]);

  function collapseCard() {
    withViewTransition(() => {
      setOpenSeat(null);
      setExpandedId(null);
    }, "collapse");
  }

  useEffect(() => {
    if (!expandedId || openSeat || hiring) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const card = document.querySelector(".seat.expanded");
      if (card?.contains(target)) return;
      // Another seat's click handler switches the open card. Closing on
      // pointerdown would flush the DOM first and swallow that click.
      if (target.closest(".seat-hit, .seat.empty, .table-page, .table-weight")) return;
      withViewTransition(() => setExpandedId(null), "collapse");
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [expandedId, openSeat, hiring]);

  const harness = draft ?? snap?.harness;
  const seated = useMemo(() => (harness ? tableSeats(harness) : []), [harness]);
  const benched = useMemo(() => (harness ? benchSeats(harness) : []), [harness]);
  const focus = useMemo(() => {
    if (!harness) return null;
    const prompts = Object.fromEntries(harness.seats.map((s) => [s.id, seatPrompt(s)]));
    return rosterFocus({
      seats: harness.seats,
      prompts,
      stats: snap?.results.seats,
      managerBrief: instructions,
    });
  }, [harness, instructions, snap?.results.seats]);
  const seatSpawnP = useMemo(() => {
    if (!focus) return {};
    return Object.fromEntries(focus.seats.map((s) => [s.seatId, s.spawnP]));
  }, [focus]);
  const seatFocus = useMemo(() => {
    if (!focus) return {};
    return Object.fromEntries(focus.seats.map((s) => [s.seatId, s]));
  }, [focus]);

  async function persist(next: Harness): Promise<boolean> {
    const root = snapRef.current?.root ?? path;
    const saved = await writeProject(root, () => saveHarness(next));
    if (!saved) return false;
    setSnap(saved);
    setDraft(saved.harness);
    return true;
  }

  async function connect(target: string) {
    const opened = await writeProject(target, () => openRepo(target));
    if (!opened) return;
    setError(null);
    setSnap(opened);
    setDraft(opened.harness);
    setPath(opened.root);
  }

  async function chooseFolder() {
    setError(null);
    try {
      const picked = await pickProjectDirectory(path || undefined);
      if (!picked) return;
      setPath(picked);
      await connect(picked);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!snap || !harness) {
    if (booting && !fileAsk && !splashOpen) return null;
    const showConnect = !booting || Boolean(fileAsk);
    return (
      <>
        {showConnect ? (
          <div className="connect" inert={splashOpen || undefined}>
            <p className="eyebrow">Quorum</p>
            <h1>Seat the table.</h1>
            <p className="help">
              v1 is local — pick a Claude Code project folder. No auth. The picture is how you manage the
              teammates.
            </p>
            {error ? (
              <p className="help">{error}</p>
            ) : (
              <p className="help">Pick a folder. Quorum asks once before creating files there.</p>
            )}
            <div className="connect-row">
              <input value={path} placeholder="/path/to/repo" onChange={(e) => setPath(e.target.value)} />
              <button type="button" className="solid-btn" onClick={() => void chooseFolder()}>
                Choose folder
              </button>
              <button
                type="button"
                className="solid-btn"
                onClick={() =>
                  void connect(path).catch((err: unknown) => {
                    setError(err instanceof Error ? err.message : String(err));
                  })
                }
              >
                Open
              </button>
            </div>
            <button type="button" className="text-btn" onClick={openSplash}>
              How this works
            </button>
            {fileAsk ? (
              <FileConsentDialog
                root={fileAsk.root}
                onCreate={() => settleFileConsent(true)}
                onCancel={() => settleFileConsent(false)}
              />
            ) : null}
          </div>
        ) : null}
        {splashOpen ? <Splash onClose={closeSplash} /> : null}
      </>
    );
  }

  const catalog = snap.catalog.length ? snap.catalog : CATALOG_CHIPS;
  const table: Harness = harness;
  const modalTarget = modalTargetFor(openSeat, table);
  const proofCount = healthProofLabel(snap.health.status, snap.results.proof);

  const openInstructions = () => {
    withViewTransition(() => {
      setSelection(null);
      setExpandedId(null);
      setOpenSeat("manager");
    }, "expand");
  };

  const openCoworker = (id: string) => {
    withViewTransition(() => {
      setSelection(id);
      setOpenSeat(id);
    }, "expand");
  };

  const closeDetails = () => {
    collapseCard();
  };

  const toggleCoworker = (id: string) => {
    withViewTransition(
      () => {
        setSelection(id);
        setExpandedId((current) => (current === id ? null : id));
      },
      expandedId === id ? "collapse" : "expand",
    );
  };

  const requestHire = () => {
    setHiring(true);
  };

  const setModalPrompt = (next: string) => {
    if (!modalTarget) return;
    if (modalTarget.kind === "instructions") {
      setInstructions(next);
      return;
    }
    setDraft({
      ...table,
      seats: table.seats.map((s) =>
        s.id === modalTarget.seat.id ? { ...s, promptMode: "fork", promptBody: next } : s,
      ),
    });
  };

  const setModalSeat = (seat: Seat) => {
    setDraft({
      ...table,
      seats: table.seats.map((s) => (s.id === seat.id ? seat : s)),
    });
  };

  const dropSeat = async (id: string) => {
    const s = await writeProject(snap.root, () => removeSeat(id));
    if (!s) return;
    setSnap(s);
    setDraft(s.harness);
    setSelection(null);
    setExpandedId(null);
    setOpenSeat(null);
  };

  const applyInterview = async (result: InterviewResult) => {
    if (result.manager) {
      const manager = {
        ...table.manager,
        ...result.manager,
        prompt: result.prompt,
        interviewCompletedAt: new Date().toISOString(),
      };
      setDraft({
        ...table,
        manager,
        project: { ...table.project, ...result.project },
      });
      const s = await writeProject(snap.root, () => applyManager(manager, result.project));
      if (!s) return;
      setSnap(s);
      setDraft(s.harness);
      setSelection(null);
      return;
    }
    if (!modalTarget || modalTarget.kind !== "seat") return;
    const current = table.seats.find((s) => s.id === modalTarget.seat.id);
    if (!current) return;
    const nextSeat: Seat = {
      ...current,
      promptMode: "fork",
      promptBody: result.prompt,
      whenToConsider: result.seat?.whenToConsider?.trim() || current.whenToConsider,
      weight: result.seat?.weight ?? current.weight,
    };
    const nextHarness: Harness = {
      ...table,
      seats: table.seats.map((s) => (s.id === nextSeat.id ? nextSeat : s)),
    };
    setDraft(nextHarness);
    await persist(nextHarness);
  };

  return (
    <>
    <div className="app" inert={splashOpen || undefined}>
      <header className="topbar">
        <div className="wordmark">
          <h1>Quorum</h1>
        </div>
        <div className="top-actions">
          <button type="button" className="text-btn" onClick={openSplash}>
            How this works
          </button>
          {jev ? (
            <button type="button" className="text-btn" onClick={() => setJevOpen(true)}>
              Jev: {jev.mode === "hosted" ? "Hosted" : "Local"}
            </button>
          ) : null}
          <span
            className="health-pin"
            data-status={snap.health.status}
            tabIndex={0}
            aria-label={`${healthLabel(snap.health.status)}${proofCount ? ` ${proofCount}` : ""}`}
            aria-describedby="health-pin-tip"
          >
            <i />
            {healthLabel(snap.health.status)}
            {proofCount ? <span className="health-count">{proofCount}</span> : null}
            <span className="health-tip" id="health-pin-tip" role="tooltip">
              <ResultsPanel health={snap.health} results={snap.results} />
            </span>
          </span>
        </div>
      </header>
      <div className="stage">
        <div className="canvas">
          {snap.health.reasons.length > 0 ? (
            <div className="canvas-notes">
              <SetupTodos reasons={snap.health.reasons} />
            </div>
          ) : null}
          <RoundTable
            root={snap.root}
            seated={seated}
            benched={benched}
            ghosts={snap.lighting.ghosts}
            selectedId={selection}
            expandedId={expandedId}
            detailId={openSeat}
            litSeatIds={snap.lighting.litSeatIds}
            skippedSeatIds={snap.lighting.skippedSeatIds}
            seatJevMeta={snap.lighting.seatJevMeta ?? {}}
            seatSpawnP={seatSpawnP}
            instructionsFilled={instructions.trim().length > 0}
            instructionsOpen={openSeat === "manager"}
            onOpenInstructions={openInstructions}
            onSelectSeat={toggleCoworker}
            onOpenPrompt={openCoworker}
            onCloseCard={collapseCard}
            onSelectEmptySeat={requestHire}
            onOpenRoot={connect}
            onOpenLoad={openLoad}
            loadOpen={loadOpen}
          />
        </div>
      </div>
      <SkipFeedback
        pending={snap.results.pendingSkipFeedback}
        seatName={(id) => table.seats.find((s) => s.id === id)?.name ?? id}
        onAnswer={(item, markedWrong) =>
          void writeProject(snap.root, () =>
            sendSkipFeedback({ runId: item.runId, seatId: item.seatId, markedWrong }),
          ).then((s) => {
            if (!s) return;
            setSnap(s);
            setDraft(s.harness);
          })
        }
      />
      {hiring ? (
        <AddCoworker
          catalog={catalog}
          title={table.manager.title}
          occupation={table.project.occupation}
          existingJobChips={table.seats.map((s) => s.jobChip)}
          currentSeats={table.seats}
          onClose={() => setHiring(false)}
          onHire={(input) =>
            void writeProject(snap.root, () => addSeats([input])).then((s) => {
              if (!s) return;
              setSnap(s);
              setDraft(s.harness);
              setHiring(false);
              const hiredId = s.hired?.[0] ?? s.harness.seats.at(-1)?.id;
              if (hiredId) toggleCoworker(hiredId);
            })
          }
          onHireTeam={(teamId) =>
            void writeProject(snap.root, () => addTeam(teamId)).then((s) => {
              if (!s) return;
              setSnap(s);
              setDraft(s.harness);
              setHiring(false);
              const hiredId = s.hired?.[0] ?? s.harness.seats.at(-1)?.id;
              if (hiredId) toggleCoworker(hiredId);
            })
          }
        />
      ) : null}
      {loadOpen && focus ? (
        <LoadSheet live={focus} closing={loadClosing} onClose={closeLoad} onClosed={finishLoadClose} />
      ) : null}
      {modalTarget ? (
        <SeatModal
          key={openSeat ?? "seat"}
          target={modalTarget}
          prompt={modalPrompt(modalTarget, instructions)}
          transitionName={openSeat ? seatViewTransitionName(openSeat) : undefined}
          onChangePrompt={setModalPrompt}
          onChangeSeat={setModalSeat}
          onSave={() => {
            if (modalTarget.kind === "instructions") {
              return writeProject(snap.root, () => saveInstructions(instructions)).then((saved) => {
                if (!saved) return;
                setSnap(saved);
                setDraft(saved.harness);
                setInstructions(saved.instructions ?? "");
                collapseCard();
              });
            }
            return persist(table).then((saved) => {
              if (saved) collapseCard();
            });
          }}
          onClose={closeDetails}
          onRemove={modalTarget.kind === "seat" ? () => void dropSeat(modalTarget.seat.id) : undefined}
          onInterviewComplete={(result) => void applyInterview(result)}
          focusSeat={modalTarget.kind === "seat" ? seatFocus[modalTarget.seat.id] : undefined}
        />
      ) : null}
      {jevOpen && jev ? (
        <JevSettingsDialog
          current={jev}
          onSaved={(next) => {
            setJev(next);
            setJevOpen(false);
          }}
          onClose={() => setJevOpen(false)}
        />
      ) : null}
      {fileAsk ? (
        <FileConsentDialog
          root={fileAsk.root}
          onCreate={() => settleFileConsent(true)}
          onCancel={() => settleFileConsent(false)}
        />
      ) : null}
    </div>
    {splashOpen ? <Splash onClose={closeSplash} /> : null}
    </>
  );
}

function modalTargetFor(openSeat: OpenSeat, harness: Harness): SeatModalTarget | null {
  if (openSeat === "manager") return { kind: "instructions" };
  if (!openSeat) return null;
  const seat = harness.seats.find((s) => s.id === openSeat);
  return seat ? { kind: "seat", seat } : null;
}

function modalPrompt(target: SeatModalTarget, instructions: string): string {
  switch (target.kind) {
    case "instructions":
      return instructions;
    case "seat":
      return seatVisiblePrompt(target.seat);
    default: {
      const _exhaustive: never = target;
      return _exhaustive;
    }
  }
}
