type FileConsentDialogProps = {
  root: string;
  onCreate: () => void;
  onCancel: () => void;
};

export function FileConsentDialog({ root, onCreate, onCancel }: FileConsentDialogProps) {
  const folder = root.split("/").filter(Boolean).pop() ?? root;
  return (
    <div className="overlay consent-overlay" role="presentation">
      <div
        className="sheet consent-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="file-consent-heading"
      >
        <p className="eyebrow">Project folder</p>
        <h2 className="q-prompt" id="file-consent-heading">
          Create files in {folder}?
        </h2>
        <p className="help">
          Quorum adds a harness, Claude instructions, agents, a skill, and hooks to this folder. Each
          folder is asked once.
        </p>
        <p className="consent-path">{root}</p>
        <div className="row-actions">
          <button type="button" className="text-btn" onClick={onCancel}>
            Don&apos;t create
          </button>
          <button type="button" className="solid-btn" onClick={onCreate}>
            Create files
          </button>
        </div>
      </div>
    </div>
  );
}
