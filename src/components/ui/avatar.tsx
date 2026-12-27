import {
  ICON_SCALE,
  iconArt,
  initials,
  LEAF,
  leafColor,
  MARKER_INK,
  MARKER_PAPER,
} from "@/lib/avatar";

type Props = {
  seed: string;
  name: string;
  /** The person's chosen icon. Their initials are shown without one. */
  icon?: string | null;
  /** Height in pixels. The leaf is a little narrower than it is tall. */
  size?: number;
  className?: string;
};

/**
 * Inline SVG so avatars cost zero network requests and render identically on
 * the server and client. Decorative: the person's name is always beside it.
 */
export function Avatar({ seed, name, icon, size = 44, className }: Props) {
  const art = iconArt(icon);

  return (
    <svg
      width={(size * LEAF.width) / LEAF.height}
      height={size}
      viewBox={`0 0 ${LEAF.width} ${LEAF.height}`}
      className={className ? `shrink-0 ${className}` : "shrink-0"}
      aria-hidden="true"
      fill="none"
      stroke={MARKER_INK}
      strokeWidth={LEAF.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={LEAF.body} fill={leafColor(seed)} />
      <path d={LEAF.stem} />
      {art ? (
        <g
          transform={`translate(${LEAF.centerX} ${LEAF.centerY}) scale(${ICON_SCALE}) translate(-12 -12)`}
          strokeWidth={1.7}
        >
          <path d={art.filled} fill={MARKER_PAPER} />
          {art.lines && <path d={art.lines} />}
        </g>
      ) : (
        <text
          x={LEAF.centerX}
          y={LEAF.centerY + 6}
          textAnchor="middle"
          fill={MARKER_INK}
          stroke="none"
          fontSize="16.5"
          fontFamily="var(--font-young-serif), Georgia, serif"
        >
          {initials(name)}
        </text>
      )}
    </svg>
  );
}
