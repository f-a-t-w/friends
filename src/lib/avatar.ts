/**
 * Everyone's marker: a leaf, coloured from a seed, holding either an icon the
 * person picked or their initials. No uploads, no storage, no network. The same
 * path data is drawn as inline SVG in the DOM and on a canvas for the map.
 *
 * Isomorphic: no server-only imports, safe in client components.
 */

function hash(seed: string): number {
  // FNV-1a, 32-bit.
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const MARKER_INK = "#23402c";
export const MARKER_PAPER = "#fcfbf4";

// Light enough that the ink on top always reads clearly.
const LEAF_COLORS = [
  "#f2a594",
  "#f5d06a",
  "#b9d99a",
  "#c7b8ec",
  "#9fd0d6",
  "#f3b6cc",
  "#e9be8a",
  "#a9c3ee",
];

export function leafColor(seed: string): string {
  return LEAF_COLORS[hash(seed) % LEAF_COLORS.length];
}

/** The leaf in a 48 x 60 box, with a straight stem from its tip to (24, 59). */
export const LEAF = {
  width: 48,
  height: 60,
  body: "M24 51C14.5 44 5 36 5 23.5A19 19 0 0 1 43 23.5C43 36 33.5 44 24 51Z",
  stem: "M24 51V59",
  strokeWidth: 1.9,
  /** Where the icon or initials are centred. */
  centerX: 24,
  centerY: 24,
} as const;

/** Icons are drawn in a 24 x 24 box, scaled by this much inside the leaf. */
export const ICON_SCALE = 1.02;

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

type IconArt = {
  label: string;
  /** Shapes filled with paper, then outlined. */
  filled: string;
  /** Lines only. */
  lines?: string;
};

export const AVATAR_ICONS = {
  cup: {
    label: "Cup",
    filled: "M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z",
    lines: "M16 10h2a2.5 2.5 0 0 1 0 5h-2M8 5V3M12 5V3",
  },
  bicycle: {
    label: "Bicycle",
    filled: circle(5.5, 16, 4) + circle(18.5, 16, 4),
    lines: "M5.5 16l4-8h6l3 8M9.5 8l3 8h-7M12.5 16l3-8V5.5h2.5M8 8h3",
  },
  book: {
    label: "Book",
    filled: "M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1z",
    lines: "M12 6v13",
  },
  cat: {
    label: "Cat",
    filled: "M4 4l5 3h6l5-3v9a8 7.5 0 0 1-16 0z",
    lines: "M9 12v1M15 12v1M10.5 16q1.5 1.2 3 0",
  },
  bird: {
    label: "Bird",
    filled:
      "M4 14c0-6 4-9 8-7 1-3 6-3 7 0l3 1-3 1.5c0 6-4 9-8 9-4 0-7-1.5-7-4.5z",
    lines: "M8 13c2 2 5 2 6-1M10 18.5V22M13 18.5V22M16 7v.5",
  },
  boat: {
    label: "Boat",
    filled: "M3 16h18l-3 5H6zM11 3v11H4zM14 6v8h5z",
  },
  sun: {
    label: "Sun",
    filled: circle(12, 12, 4.5),
    lines:
      "M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3L19 19M5 19l1.7-1.7M17.3 6.7L19 5",
  },
  mountain: {
    label: "Mountains",
    filled: "M2 20L9 6l4 7 2-3 7 10z",
    lines: "M6.5 11l2.5 2 2-2",
  },
  camera: {
    label: "Camera",
    filled: `M3 7h4l2-3h6l2 3h4v12H3z${circle(12, 13, 3.5)}`,
  },
  house: {
    label: "House",
    filled: "M3 11l9-8 9 8h-2v9H5v-9z",
    lines: "M10 20v-6h4v6",
  },
  music: {
    label: "Music",
    filled:
      "M3.5 17.5a3 2.5 0 1 0 6 0a3 2.5 0 1 0-6 0zM13.5 15.5a3 2.5 0 1 0 6 0a3 2.5 0 1 0-6 0z",
    lines: "M9.5 17.5V5l10-2v12.5",
  },
  ball: {
    label: "Ball",
    filled: circle(12, 12, 9),
    lines: "M12 3v18M3 12h18M5.5 5.5c4 4 4 9 0 13M18.5 5.5c-4 4-4 9 0 13",
  },
  key: {
    label: "Key",
    filled: circle(7.5, 8, 4.5),
    lines: "M11 11l9 9M16 16l3-3M13.5 13.5l2-2",
  },
  star: {
    label: "Star",
    filled:
      "M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z",
  },
} as const satisfies Record<string, IconArt>;

export type AvatarIcon = keyof typeof AVATAR_ICONS;

export const AVATAR_ICON_NAMES = Object.keys(AVATAR_ICONS) as AvatarIcon[];

/** Undefined for no icon, or one this version doesn't know: show initials. */
export function iconArt(name: string | null | undefined): IconArt | undefined {
  return name && Object.hasOwn(AVATAR_ICONS, name)
    ? AVATAR_ICONS[name as AvatarIcon]
    : undefined;
}

export function initials(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function generateAvatarSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}
