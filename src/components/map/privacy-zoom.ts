import {
  ABSOLUTE_MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  MIN_VISIBLE_SPAN_METERS,
} from "./map-theme";

const METERS_PER_PIXEL_AT_ZOOM_ZERO = 156_543.033_928_040_97;

/**
 * The highest safe Web Mercator zoom for a viewport. Locations are stored only
 * to roughly 25km, so the smaller viewport dimension must continue to show at
 * least 250km of ground. Unlike a fixed maxZoom, this accounts for latitude
 * and narrow mobile viewports.
 */
export function privacyMaxZoom(
  latitude: number,
  viewportWidth: number,
  viewportHeight: number,
): number {
  const shortEdge = Math.max(1, Math.min(viewportWidth, viewportHeight));
  const clampedLatitude = Math.max(-85, Math.min(85, latitude));
  const metersAtLatitude =
    METERS_PER_PIXEL_AT_ZOOM_ZERO * Math.cos((clampedLatitude * Math.PI) / 180);
  const zoom = Math.log2(
    (shortEdge * metersAtLatitude) / MIN_VISIBLE_SPAN_METERS,
  );

  return Math.min(ABSOLUTE_MAX_MAP_ZOOM, Math.max(MIN_MAP_ZOOM, zoom));
}
