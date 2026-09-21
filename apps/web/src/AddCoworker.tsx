import { useMemo, useState } from "react";
import type { Chip } from "@table/schema";
import { composePrompt, composeSeat, composeWhenToConsider, groupChips, resolveChips } from "@table/catalog";
import type { Seat } from "@table/schema";

type Props = {
  catalog: Chip[];
  onClose: () => void;
  onHire: (input: {
    name?: string;
    placement: Seat["placement"];
    jobChip: string;
    functionChips: string[];
    metadataChips: string[];
    promptMode?: Seat["promptMode"];
    promptBody?: string;
  }) => void;
};

export function AddCoworker({ catalog, onClose, onHire }: Props) {
  const [query, setQuery] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [functionIds, setFunctionIds] = useState<string[]>([]);
  const [metadataIds, setMetadataIds] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [fork, setFork] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [promptOpen, setPromptOpen] = useState(false);

  const q = query.trim().toLowerCase();
  const jobs = catalog.filter((c) => c.kind === "job" && (!q || matches(c, q)));
  const functions = catalog.filter((c) => c.kind === "function" && (!q || matches(c, q)));
  const metadata = catalog.filter((c) => c.kind === "metadata" && (!q || matches(c, q)));

  const preview = useMemo(() => {
    if (!jobId) return null;
    try {
      const { job, functions: fns, metadata: meta } = resolveChips(jobId, functionIds, metadataIds);
      const seat = composeSeat({
        id: "preview",
        name: name || undefined,
        placement: "seated",
        jobChip: jobId,
        functionChips: functionIds,
        metadataChips: metadataIds,
        promptMode: fork ? "fork" : "template",
        promptBody: fork ? prompt : undefined,
      });
      return {
        seat,
        when: composeWhenToConsider(job, fns, meta),
        prompt: fork && prompt ? prompt : composePrompt(job, fns, meta),
      };
    } catch {
      return null;
    }
  }, [jobId, functionIds, metadataIds, name, fork, prompt]);

  function toggle(list: string[], id: string, set: (v: string[]) => void) {
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  return (
    <div
      className="overlay"
      role="dialog"
      aria-label="Add coworker"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-body">
        <p className="eyebrow">Hire from catalog</p>
        <h2 style={{ fontFamily: "var(--serif)", marginTop: 0 }}>Add a coworker</h2>
        <p className="help">
          One job is required. Functions and metadata compose the seat. Prompts are stubs until you fork
          them. Search to cut the list down.
        </p>
        <input
          className="search"
          value={query}
          placeholder="Search jobs, functions, metadata"
          onChange={(e) => setQuery(e.target.value)}
        />
        <ChipKindSection
          title={`Jobs (${jobs.length})`}
          chips={jobs}
          selectedId={jobId}
          onPick={(id) => setJobId(id)}
        />
        <ChipKindSection
          title={`Functions (${functions.length})`}
          chips={functions}
          selectedIds={functionIds}
          onToggle={(id) => toggle(functionIds, id, setFunctionIds)}
        />
        <ChipKindSection
          title={`Metadata (${metadata.length})`}
          chips={metadata}
          selectedIds={metadataIds}
          onToggle={(id) => toggle(metadataIds, id, setMetadataIds)}
        />
        </div>
        {preview ? (
          <div className="preview sheet-footer">
            <p className="eyebrow">Preview</p>
            <div className="field">
              <label htmlFor="hire-name">Seat name</label>
              <input
                id="hire-name"
                value={name}
                placeholder={preview.seat.name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <p className="help">
              <strong>When to consider:</strong> {preview.when}
            </p>
            <p className="help">
              <strong>Tools:</strong> {preview.seat.tools.join(", ") || "—"}
            </p>
            <button type="button" className="text-btn" onClick={() => setPromptOpen((v) => !v)}>
              {promptOpen ? "Hide prompt" : "Show prompt (collapsed by default)"}
            </button>
            {promptOpen ? (
              <textarea
                className="collapsed open"
                value={fork ? prompt : preview.prompt}
                onChange={(e) => {
                  setFork(true);
                  setPrompt(e.target.value);
                }}
              />
            ) : null}
            <div className="row-actions">
              <button
                type="button"
                className="solid-btn"
                onClick={() =>
                  onHire({
                    name: name || preview.seat.name,
                    placement: "seated",
                    jobChip: jobId!,
                    functionChips: functionIds,
                    metadataChips: metadataIds,
                    promptMode: fork ? "fork" : "template",
                    promptBody: fork ? prompt : undefined,
                  })
                }
              >
                Sit at the table
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={() =>
                  onHire({
                    name: name || preview.seat.name,
                    placement: "bench",
                    jobChip: jobId!,
                    functionChips: functionIds,
                    metadataChips: metadataIds,
                    promptMode: fork ? "fork" : "template",
                    promptBody: fork ? prompt : undefined,
                  })
                }
              >
                Keep on the bench
              </button>
              <button type="button" className="text-btn" onClick={onClose}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="sheet-footer row-actions">
            <button type="button" className="text-btn" onClick={onClose}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function matches(chip: Chip, q: string): boolean {
  return `${chip.name} ${chip.description} ${chip.id} ${chip.group}`.toLowerCase().includes(q);
}

function ChipKindSection({
  title,
  chips,
  selectedId,
  selectedIds,
  onPick,
  onToggle,
}: {
  title: string;
  chips: Chip[];
  selectedId?: string | null;
  selectedIds?: string[];
  onPick?: (id: string) => void;
  onToggle?: (id: string) => void;
}) {
  if (chips.length === 0) return null;
  return (
    <section>
      <p className="eyebrow">{title}</p>
      {groupChips(chips).map(({ group, chips: grouped }) => (
        <div key={group}>
          <p className="group-label">{group}</p>
          <div className="catalog-grid">
            {grouped.map((item) => {
              const on = selectedId === item.id || Boolean(selectedIds?.includes(item.id));
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`catalog-card ${on ? "on" : ""}`}
                  onClick={() => (onPick ? onPick(item.id) : onToggle?.(item.id))}
                >
                  <b>
                    {item.name}
                    {item.goldPath ? " · gold" : ""}
                    {item.flagForYou ? " · flag for you" : ""}
                  </b>
                  <span className="help">{item.description}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
