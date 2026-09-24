import { useState } from "react";
import { saveJevSettings, type JevMode, type JevSettings } from "./api";
import { SheetClose } from "./SheetClose";

type JevSettingsDialogProps = {
  current: JevSettings;
  onSaved: (next: JevSettings) => void;
  onClose: () => void;
};

export function JevSettingsDialog({ current, onSaved, onClose }: JevSettingsDialogProps) {
  const [mode, setMode] = useState<JevMode>(current.mode);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsKey = mode === "hosted" && !current.hasKey && !apiKey.trim();

  async function save(clearKey = false) {
    setSaving(true);
    setError(null);
    try {
      const next = await saveJevSettings({
        mode: clearKey ? "local" : mode,
        ...(clearKey ? { apiKey: null } : apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      });
      onSaved(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="overlay consent-overlay"
      role="presentation"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <form
        className="sheet consent-sheet jev-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jev-heading"
        onSubmit={(e) => {
          e.preventDefault();
          if (!needsKey) void save();
        }}
      >
        <SheetClose onClose={onClose} />
        <p className="eyebrow">Roster decider</p>
        <h2 className="q-prompt" id="jev-heading">
          Which Jev picks coworkers?
        </h2>
        <fieldset className="jev-modes">
          <legend className="sr-only">Jev</legend>
          <label className="jev-mode">
            <input
              type="radio"
              name="jev-mode"
              value="local"
              checked={mode === "local"}
              onChange={() => setMode("local")}
            />
            <span>
              <strong>Local (jeff)</strong>
              <span className="help">
                Runs on this computer. Free, and prompts stay here. Good at matching roles; weak at weighing token cost.
              </span>
            </span>
          </label>
          <label className="jev-mode">
            <input
              type="radio"
              name="jev-mode"
              value="hosted"
              checked={mode === "hosted"}
              onChange={() => setMode("hosted")}
            />
            <span>
              <strong>Hosted (TypeSafe)</strong>
              <span className="help">
                More accurate. Needs a TypeSafe API key, and each prompt is sent to TypeSafe.
              </span>
            </span>
          </label>
        </fieldset>
        {mode === "hosted" ? (
          <div className="field">
            <label htmlFor="jev-key">TypeSafe API key</label>
            <input
              id="jev-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={current.hasKey ? `Saved, ends in ${current.keyHint ?? "…"}` : "Paste your key"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <p className="help">Saved for your user in ~/.quorum/jev.json, never in the project.</p>
          </div>
        ) : null}
        {error ? (
          <p className="help jev-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="row-actions">
          {current.hasKey ? (
            <button type="button" className="danger-btn" disabled={saving} onClick={() => void save(true)}>
              Forget key
            </button>
          ) : null}
          <button type="button" className="text-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="solid-btn" disabled={saving || needsKey}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
