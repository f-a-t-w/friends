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
    countryLabels: {
      type: "geojson",
      data: "/geo/country-labels.geojson",
    },
    majorCities: {
      type: "geojson",
      data: "/geo/major-cities.geojson",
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
    {
      id: "country-labels",
      type: "symbol",
      source: "countryLabels",
      minzoom: 4,
      maxzoom: 6,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Arial Unicode MS Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 0, 9, 5, 13],
        "text-max-width": 10,
        "text-transform": "uppercase",
        "text-letter-spacing": 0.06,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": MAP_THEME.foreground,
        "text-halo-color": MAP_THEME.background,
        "text-halo-width": 1,
        "text-opacity": 0.8,
      },
    },
    {
      id: "major-city-labels-world",
      type: "symbol",
      source: "majorCities",
      minzoom: 4,
      maxzoom: 5,
      filter: ["<", ["get", "rank"], 50],
      layout: {
        "text-field": ["concat", "• ", ["get", "name"]],
        "text-font": ["Arial Unicode MS Regular"],
        "text-size": 10,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": MAP_THEME.city,
        "text-halo-color": MAP_THEME.cityHalo,
        "text-halo-width": 1,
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
        "text-field": ["concat", "• ", ["get", "name"]],
        "text-font": ["Arial Unicode MS Regular"],
        "text-size": 11,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": MAP_THEME.city,
        "text-halo-color": MAP_THEME.cityHalo,
        "text-halo-width": 1,
      },
    },
    {
      id: "major-city-labels-local",
      type: "symbol",
      source: "majorCities",
      minzoom: 6,
      filter: ["<", ["get", "rank"], 300],
      layout: {
        "text-field": ["concat", "• ", ["get", "name"]],
        "text-font": ["Arial Unicode MS Regular"],
        "text-size": 12,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": MAP_THEME.city,
        "text-halo-color": MAP_THEME.cityHalo,
        "text-halo-width": 1,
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
