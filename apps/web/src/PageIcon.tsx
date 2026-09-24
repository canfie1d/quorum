export function PageIcon() {
  return (
    <svg viewBox="0 0 48 62" aria-hidden="true">
      <defs>
        <linearGradient id="table-page-paper" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#f7f1e4" />
          <stop offset="100%" stopColor="#e7d8bc" />
        </linearGradient>
      </defs>
      <path fill="#cbb892" d="M8 5.2h22.5L40 15.2V56.8H8z" />
      <path fill="url(#table-page-paper)" d="M8 4h22l10 10.4V56H8z" />
      <path fill="#d9c7a4" d="M30 4v10.4H40z" />
      <g className="page-rule" fill="#6a5330">
        <rect x="13" y="22" width="22" height="1.3" />
        <rect x="13" y="28" width="18" height="1.3" />
        <rect x="13" y="34" width="20" height="1.3" />
        <rect x="13" y="40" width="14" height="1.3" />
      </g>
    </svg>
  );
}
