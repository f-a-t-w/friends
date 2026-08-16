/**
 * Fetches Natural Earth vector data (public domain) and writes the two trimmed
 * artifacts the app actually ships:
 *
 *   public/geo/countries.geojson  — local offline atlas fallback outlines
 *   src/lib/geo/cities.json       — offline city search + reverse labels
 *
 * The outputs are committed, so this only needs re-running to refresh the data.
 * The MapLibre fallback reads only the country outlines; server-side city data
 * remains the offline search and reverse-label gazetteer.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson";

async function fetchJson(name) {
  console.log(`[geo] fetching ${name}`);
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

/** Drops coordinate precision; ~1e-3 deg is ~100m, far finer than we draw. */
function roundCoords(node, places) {
  if (typeof node[0] === "number") {
    return [Number(node[0].toFixed(places)), Number(node[1].toFixed(places))];
  }
  return node.map((child) => roundCoords(child, places));
}

// --- Countries: 1:50m. 1:110m is lighter but its coastlines are visibly
// polygonal once you zoom to the 200km floor; 1:10m is thousands of rings and
// seconds of worker tessellation time for detail nobody can see at this scale.
const countriesRaw = await fetchJson("ne_50m_admin_0_countries.geojson");
const countries = {
  type: "FeatureCollection",
  features: countriesRaw.features.map((f) => ({
    type: "Feature",
    // Everything except the name is dead weight on the wire — NE ships ~90
    // properties per feature.
    properties: { name: f.properties.NAME ?? f.properties.ADMIN },
    geometry: {
      type: f.geometry.type,
      coordinates: roundCoords(f.geometry.coordinates, 3),
    },
  })),
};

await mkdir(path.join(root, "public", "geo"), { recursive: true });
await writeFile(
  path.join(root, "public", "geo", "countries.geojson"),
  JSON.stringify(countries),
);
console.log(`[geo] countries.geojson — ${countries.features.length} features`);

// --- Cities: stays server-side. Search runs on the server so the client never
// downloads the whole gazetteer.
const placesRaw = await fetchJson("ne_50m_populated_places_simple.geojson");
const cities = placesRaw.features
  .map((f) => {
    const p = f.properties;
    const [lon, lat] = f.geometry.coordinates;
    return {
      n: p.name,
      c: p.adm0name,
      r: p.adm1name && p.adm1name !== p.name ? p.adm1name : undefined,
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      p: p.pop_max ?? 0,
    };
  })
  .filter((c) => c.n && c.c)
  .sort((a, b) => b.p - a.p);

await mkdir(path.join(root, "src", "lib", "geo"), { recursive: true });
await writeFile(
  path.join(root, "src", "lib", "geo", "cities.json"),
  JSON.stringify(cities),
);
console.log(`[geo] cities.json — ${cities.length} cities`);
