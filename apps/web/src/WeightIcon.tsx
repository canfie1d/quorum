import { TokenGlyph } from "./TokenIcon";

export function WeightIcon() {
  return (
    <svg viewBox="0 0 64 74" aria-hidden="true">
      <defs>
        <linearGradient id="table-weight-brass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f3ddb0" />
          <stop offset="36%" stopColor="#c9a56a" />
          <stop offset="100%" stopColor="#8d6b38" />
        </linearGradient>
        <mask id="table-weight-ring" maskUnits="userSpaceOnUse">
          <circle cx="32" cy="16" r="11" fill="#fff" />
          <circle cx="32" cy="16" r="5.2" fill="#000" />
        </mask>
      </defs>
      <circle cx="32" cy="16" r="11" fill="url(#table-weight-brass)" mask="url(#table-weight-ring)" />
      <path
        fill="url(#table-weight-brass)"
        d="M10 24h44a4.5 4.5 0 0 1 4.3 5.8L52.4 58a6 6 0 0 1-5.8 4.6H17.4a6 6 0 0 1-5.8-4.6L5.7 29.8A4.5 4.5 0 0 1 10 24z"
      />
      <g transform="translate(22 36)">
        <TokenGlyph />
      </g>
    </svg>
  );
}
