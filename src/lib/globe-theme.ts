/**
 * The globe's palette. Mirrors the CSS custom properties in globals.css —
 * Cesium needs real color values, not var() references.
 */
export const GLOBE_THEME = {
  space: "#05070f",
  ocean: "#080d20",
  land: "#26365e",
  landStroke: "#546ca6",
  graticule: "#4a6099",
  markerRing: "#ffffff",
} as const;

/** Spacing of the latitude/longitude grid, in degrees. */
export const GRATICULE_STEP_DEGREES = 30;

/**
 * Country polygons are extruded from the ellipsoid up to this height. See
 * loadCountries for why they are extruded rather than flat.
 */
export const LAND_TOP_METERS = 5_000;

/**
 * Friend markers sit above the land slab so they are never swallowed by the
 * continent they stand on. Tilt is disabled, so the camera looks straight down
 * and this offset causes no visible parallax.
 */
export const MARKER_HEIGHT_METERS = 12_000;

/**
 * Camera altitude floor, in metres.
 *
 * Locations are only ever known to ~25km, so letting someone zoom to street
 * level would imply a precision the data does not have. At 200km the visible
 * span is a few hundred kilometres across — a 25km cell is a small dot, which
 * honestly represents what we know.
 */
export const MIN_ZOOM_METERS = 200_000;
export const MAX_ZOOM_METERS = 42_000_000;

/** Altitude used when flying to a specific friend. */
export const FOCUS_ALTITUDE_METERS = 900_000;

/** Altitude for the opening view of the whole globe. */
export const HOME_ALTITUDE_METERS = 24_000_000;
