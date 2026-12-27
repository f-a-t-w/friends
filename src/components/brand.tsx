/** The logo: a heavy, slab-footed W. Drawn, so it also works as an icon. */
export const FAT_W = {
  viewBox: "0 0 92 68",
  /** Heavy downstrokes, lighter upstrokes, then the slabs on top. */
  strokes: [
    { d: "M17 10L31 57M46 14L60 57", width: 19 },
    { d: "M31 57L46 14M60 57L75 10", width: 13 },
    { d: "M6 7H31M63 7H86", width: 11 },
  ],
} as const;

/** The W set in a line of text, a little taller than the capitals around it. */
export function FatW() {
  return (
    <svg
      viewBox={FAT_W.viewBox}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="-mr-[0.05em] inline-block h-[0.86em] w-auto align-[-0.06em]"
    >
      {FAT_W.strokes.map(({ d, width }) => (
        <path key={d} d={d} strokeWidth={width} />
      ))}
    </svg>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span
      className="font-heading whitespace-nowrap leading-none text-foreground"
      style={{ fontSize: size }}
    >
      <span className="sr-only">friends around the World</span>
      <span aria-hidden="true">
        friends around the <FatW />
        orld
      </span>
    </span>
  );
}
