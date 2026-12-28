import { cn } from "@/lib/utils";

/** The heavy, slab-footed W that starts "World". */
export const FAT_W = {
  viewBox: "0 0 92 68",
  /** Heavy downstrokes, lighter upstrokes, then the slabs on top. */
  strokes: [
    { d: "M17 10L31 57M46 14L60 57", width: 19 },
    { d: "M31 57L46 14M60 57L75 10", width: 13 },
    { d: "M6 7H31M63 7H86", width: 11 },
  ],
} as const;

/**
 * The round logo: a globe with "f-a-t W" on it. It is a mask filled with the text
 * colour, so it goes dark or light together with the words next to it.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-[1.6em] shrink-0 bg-current mask-[url(/logo.svg)] mask-contain mask-center mask-no-repeat",
        className,
      )}
    />
  );
}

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

/** Takes the text colour around it, so it works on paper and on the night sky. */
export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span
      className="font-heading whitespace-nowrap leading-none"
      style={{ fontSize: size }}
    >
      <span className="sr-only">friends around the World</span>
      <span aria-hidden="true">
        {/* Hides the line globe behind the logo. Elsewhere the colour isn't set. */}
        <span className="mx-auto mb-[0.4em] flex w-fit rounded-full bg-(--landing-globe)">
          <Logo className="size-[3.4em]" />
        </span>
        friends around the <FatW />
        orld
      </span>
    </span>
  );
}
