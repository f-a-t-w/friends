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

type ZoomLimited = {
  getMaxZoom(): number;
  setMaxZoom(zoom: number): unknown;
};

/**
 * Applies a zoom limit from a map's "move" listener. `setMaxZoom` also brings
 * the map back when it is already past the limit. Don't move the camera here as
 * well: its zoom can land a rounding error above the limit, and since moving
 * fires "move" again, correcting that never ends and freezes the page.
 */
export function limitZoom(map: ZoomLimited, maxZoom: number) {
  if (Math.abs(map.getMaxZoom() - maxZoom) > 0.01) map.setMaxZoom(maxZoom);
}
