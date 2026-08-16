/**
 * Fetches Natural Earth vector data (public domain) and writes the two trimmed
 * artifacts the app actually ships:
 *
 *   public/geo/countries.geojson      — local offline atlas fallback outlines
 *   public/geo/country-labels.geojson — local offline country-name anchors
 *   public/geo/major-cities.geojson   — local offline major-city labels
 *   src/lib/geo/cities.json           — offline city search + reverse labels
 *
 * The outputs are committed, so this only needs re-running to refresh the data.
 * The MapLibre fallback uses the public labels; the complete city data remains
 * server-side for search and reverse labels.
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

function ringArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function ringCentroid(ring) {
  let area = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    x += (x1 + x2) * cross;
    y += (y1 + y2) * cross;
  }
  return area === 0 ? ring[0] : [x / (3 * area), y / (3 * area)];
}

function largestOuterRing(geometry) {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons
    .map((polygon) => polygon[0])
    .reduce((largest, ring) =>
      Math.abs(ringArea(ring)) > Math.abs(ringArea(largest)) ? ring : largest,
    );
}

function countryLabelCoordinates(feature) {
  const { LABEL_X: labelX, LABEL_Y: labelY } = feature.properties;
  if (Number.isFinite(labelX) && Number.isFinite(labelY)) {
    return [Number(labelX.toFixed(3)), Number(labelY.toFixed(3))];
  }
  // Natural Earth provides LABEL_X/Y, but retain a sensible fallback for a
  // future source that does not. The largest land polygon prevents islands
  // from pulling a country label far from its main landmass.
  return roundCoords(ringCentroid(largestOuterRing(feature.geometry)), 3);
}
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

const countryLabels = {
  type: "FeatureCollection",
  features: countriesRaw.features.map((f) => ({
    type: "Feature",
    properties: { name: f.properties.NAME ?? f.properties.ADMIN },
    geometry: {
      type: "Point",
      coordinates: countryLabelCoordinates(f),
    },
  })),
};
await writeFile(
  path.join(root, "public", "geo", "country-labels.geojson"),
  JSON.stringify(countryLabels),
);
console.log(
  `[geo] country-labels.geojson — ${countryLabels.features.length} labels`,
);

// --- Cities: the complete gazetteer stays server-side. Search runs on the
// server so the client never downloads it; the map gets only the largest 300.
// Population rank deliberately controls which labels enter as the user zooms.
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

const majorCities = {
  type: "FeatureCollection",
  features: cities.slice(0, 300).map((city, rank) => ({
    type: "Feature",
    properties: { name: city.n, population: city.p, rank },
    geometry: {
      type: "Point",
      coordinates: [city.lon, city.lat],
    },
  })),
};
await writeFile(
  path.join(root, "public", "geo", "major-cities.geojson"),
  JSON.stringify(majorCities),
);
console.log(
  `[geo] major-cities.geojson — ${majorCities.features.length} labels`,
);
