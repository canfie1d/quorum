type Props = {
  onClose: () => void;
};

export function SheetClose({ onClose }: Props) {
  return (
    <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <path
          d="M1 1l12 12M13 1 1 13"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}
