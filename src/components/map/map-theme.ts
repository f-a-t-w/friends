export const MAP_THEME = {
  background: "#05070f",
  ocean: "#80d1d9",
  land: "#517349",
  landStroke: "#192417",
  city: "#192417",
  cityHalo: "#abe39f",
  accent: "#5b8cff",
  foreground: "#d8ecf7",
} as const;

/** Broad initial view of the world. */
export const HOME_VIEW = { center: [8, 28] as [number, number], zoom: 1.4 };

/** A roster selection may focus an area, never an exact point. */
export const FOCUS_ZOOM = 6;

/** Prevent low-detail approximate locations from appearing street-precise. */
export const MIN_VISIBLE_SPAN_METERS = 250_000;
export const MIN_MAP_ZOOM = 1;
export const ABSOLUTE_MAX_MAP_ZOOM = 9;
