import type { StyleSpecification } from "maplibre-gl";
import { GEO_ASSETS } from "./geo-assets";
import { MAP_THEME } from "./map-theme";
import { WORLD_OVERVIEW } from "./world-overview";

/**
 * Without a glyph server MapLibre draws text with the page's own fonts, so the
 * offline atlas uses the app's. A hosted style has to bring its glyphs.
 */
export const MAP_FONT = process.env.NEXT_PUBLIC_MAP_STYLE_URL
  ? ["Open Sans Semibold", "Arial Unicode MS Bold"]
  : // The first name sets the weight, the second is the family to look up.
    ["Karla Medium", "Karla"];

const NO_FEATURES: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/**
 * Production must set NEXT_PUBLIC_MAP_STYLE_URL to a first-party hosted,
 * OSM-derived style. Keeping that URL configurable avoids baking a third-party
 * tile provider into the client and prevents a silent privacy regression.
 *
 * The local fallback keeps the map usable without network access during setup.
 * It uses the app's existing, vendored broad-scale geographic context only;
 * it is intentionally not a street map.
 *
 * It opens on simplified outlines bundled with the map code, so the first draw
 * needs no further requests. `FALLBACK_DETAIL` replaces them afterwards.
 */
const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  name: "Friends offline atlas",
  projection: { type: "globe" },
  sources: {
    countries: {
      type: "geojson",
      data: WORLD_OVERVIEW,
      attribution: "Map data: Natural Earth",
    },
    countryLabels: {
      type: "geojson",
      data: NO_FEATURES,
    },
    majorCities: {
      type: "geojson",
      data: NO_FEATURES,
    },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": MAP_THEME.ocean },
    },
    {
      // A pale band along the coast, as printed maps have. The land covers the
      // half that falls inside it.
      id: "coast",
      type: "line",
      source: "countries",
      layout: { "line-join": "round" },
      paint: { "line-color": MAP_THEME.coast, "line-width": 12 },
    },
    {
      id: "countries-fill",
      type: "fill",
      source: "countries",
      paint: {
        "fill-color": MAP_THEME.land,
        // The outline layer below already covers the edges.
        "fill-antialias": false,
      },
    },
    {
      id: "countries-outline",
      type: "line",
      source: "countries",
      paint: {
        "line-color": MAP_THEME.landStroke,
        "line-width": 1,
      },
    },
    {
      id: "country-labels",
      type: "symbol",
      source: "countryLabels",
      minzoom: 4,
      maxzoom: 6,
      layout: {
        "text-field": ["get", "name"],
        "text-font": MAP_FONT,
        "text-size": ["interpolate", ["linear"], ["zoom"], 3, 12, 5, 14],
        "text-max-width": 10,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": MAP_THEME.label,
        "text-halo-color": MAP_THEME.halo,
        "text-halo-width": 1.5,
      },
    },
    {
      id: "major-city-labels-world",
      type: "symbol",
      source: "majorCities",
      minzoom: 3.6,
      maxzoom: 5,
      filter: ["<", ["get", "rank"], 50],
      layout: {
        "text-field": ["get", "name"],
        "text-font": MAP_FONT,
        "text-size": 12,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": MAP_THEME.label,
        "text-halo-color": MAP_THEME.halo,
        "text-halo-width": 1.5,
      },
    },
    {
      id: "major-city-labels-regional",
      type: "symbol",
      source: "majorCities",
      minzoom: 5,
      maxzoom: 6,
      filter: ["<", ["get", "rank"], 150],
      layout: {
        "text-field": ["get", "name"],
        "text-font": MAP_FONT,
        "text-size": 13,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": MAP_THEME.label,
        "text-halo-color": MAP_THEME.halo,
        "text-halo-width": 1.5,
      },
    },
    {
      id: "major-city-labels-local",
      type: "symbol",
      source: "majorCities",
      minzoom: 6,
      filter: ["<", ["get", "rank"], 300],
      layout: {
        "text-field": ["get", "name"],
        "text-font": MAP_FONT,
        "text-size": 14,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": MAP_THEME.label,
        "text-halo-color": MAP_THEME.halo,
        "text-halo-width": 1.5,
      },
    },
  ],
};

/**
 * Full-resolution data per fallback source, loaded once the map is on screen.
 * No label layer is visible at the opening zoom, so labels can wait too.
 */
export const FALLBACK_DETAIL: Record<string, string> = {
  countries: GEO_ASSETS.countries,
  countryLabels: GEO_ASSETS.countryLabels,
  majorCities: GEO_ASSETS.majorCities,
};

export function mapStyle(): StyleSpecification | string {
  return process.env.NEXT_PUBLIC_MAP_STYLE_URL || FALLBACK_STYLE;
}

export const usingConfiguredOsmStyle = Boolean(
  process.env.NEXT_PUBLIC_MAP_STYLE_URL,
);
