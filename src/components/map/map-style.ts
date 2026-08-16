import type { StyleSpecification } from "maplibre-gl";
import { MAP_THEME } from "./map-theme";

/**
 * Production must set NEXT_PUBLIC_MAP_STYLE_URL to a first-party hosted,
 * OSM-derived style. Keeping that URL configurable avoids baking a third-party
 * tile provider into the client and prevents a silent privacy regression.
 *
 * The local fallback keeps the map usable without network access during setup.
 * It uses the app's existing, vendored broad-scale geographic context only;
 * it is intentionally not a street map.
 */
const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  name: "Friends offline atlas",
  projection: { type: "globe" },
  sources: {
    countries: {
      type: "geojson",
      data: "/geo/countries.geojson",
    },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": MAP_THEME.ocean },
    },
    {
      id: "countries-fill",
      type: "fill",
      source: "countries",
      paint: {
        "fill-color": MAP_THEME.land,
        "fill-opacity": 0.96,
      },
    },
    {
      id: "countries-outline",
      type: "line",
      source: "countries",
      paint: {
        "line-color": MAP_THEME.landStroke,
        "line-width": 0.75,
        "line-opacity": 0.82,
      },
    },
  ],
};

export function mapStyle(): StyleSpecification | string {
  return process.env.NEXT_PUBLIC_MAP_STYLE_URL || FALLBACK_STYLE;
}

export const usingConfiguredOsmStyle = Boolean(
  process.env.NEXT_PUBLIC_MAP_STYLE_URL,
);
