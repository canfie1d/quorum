import { useState } from "react";
import { saveJevSettings, type JevSettings } from "./api";
import { SheetClose } from "./SheetClose";

type JevSettingsDialogProps = {
  current: JevSettings;
  onSaved: (next: JevSettings) => void;
  onClose: () => void;
};

export function JevSettingsDialog({ current, onSaved, onClose }: JevSettingsDialogProps) {
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsKey = !current.hasKey && !apiKey.trim();

  async function save(clearKey = false) {
    setSaving(true);
    setError(null);
    try {
      const next = await saveJevSettings(
        clearKey ? { apiKey: null } : apiKey.trim() ? { apiKey: apiKey.trim() } : {},
      );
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
          TypeSafe API key
        </h2>
        <p className="help">Jev asks TypeSafe which coworkers should sit. Each prompt is sent to TypeSafe.</p>
        <div className="field">
          <label htmlFor="jev-key">API key</label>
          <input
            id="jev-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={
              current.fromEnv
                ? `From .env, ends in ${current.keyHint ?? "…"}`
                : current.hasKey
                  ? `Saved, ends in ${current.keyHint ?? "…"}`
                  : "Paste your key"
            }
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          <p className="help">
            {current.fromEnv
              ? "Using TYPESAFE_API_KEY from .env. A key you paste is saved in ~/.quorum/jev.json, never in the project."
              : "Set TYPESAFE_API_KEY in .env, or paste a key. A pasted key is saved in ~/.quorum/jev.json, never in the project."}
          </p>
        </div>
        {error ? (
          <p className="help jev-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="row-actions">
          {current.hasKey && !current.fromEnv ? (
            <button type="button" className="danger-btn" disabled={saving} onClick={() => void save(true)}>
              Forget key
            </button>
          ) : null}
          <button type="button" className="text-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="solid-btn" disabled={saving || needsKey}>
            {saving ? "Saving…" : "Save key"}
          </button>
        </div>
      </form>
    </div>
  );
}
