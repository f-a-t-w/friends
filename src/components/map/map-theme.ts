/** `ocean` mirrors `--sea` in globals.css. */
export const MAP_THEME = {
  ocean: "#cfe3da",
  coast: "#ddebe3",
  land: "#fcfbf4",
  /** Countries with a friend in them. Mirrors `--accent-soft` in globals.css. */
  landWithFriends: "#e9e3f6",
  landStroke: "#a9c4ae",
  label: "#4d6655",
  person: "#23402c",
  halo: "#fcfbf4",
  /** Marks the approximate area around the selected friend. */
  area: "#b7a5e6",
} as const;

/** Opening view for someone who hasn't set a location. */
export const WORLD_CENTER: [number, number] = [8, 28];

/** Opening view around someone's own area, wide enough to see who is near. */
export const HOME_ZOOM = 3.2;

/** The zoom at which the whole globe fills most of a map this size. */
export function worldZoom(widthPx: number, heightPx: number): number {
  const diameter = 0.9 * Math.min(widthPx, heightPx);
  return Math.max(MIN_MAP_ZOOM, Math.log2((diameter * Math.PI) / 512));
}

/** A roster selection may focus an area, never an exact point. */
export const FOCUS_ZOOM = 6;

/** Prevent low-detail approximate locations from appearing street-precise. */
export const MIN_VISIBLE_SPAN_METERS = 250_000;
export const MIN_MAP_ZOOM = 1;
export const ABSOLUTE_MAX_MAP_ZOOM = 9;
