type Props = {
  className?: string;
};

export function TokenGlyph() {
  return (
    <g>
      <circle cx="10" cy="10" r="10" fill="#5c3c1e" />
      <circle cx="10" cy="10" r="7.2" fill="#e8cf96" />
      <ellipse cx="7.2" cy="7.2" rx="2.4" ry="1.5" fill="#fff6e4" opacity="0.85" />
    </g>
  );
}

export function TokenIcon({ className }: Props) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
      <TokenGlyph />
    </svg>
  );
}
