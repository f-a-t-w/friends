/**
 * Fetches Natural Earth vector data (public domain) and writes the trimmed
 * artifacts the app actually ships:
 *
 *   public/geo/countries.<hash>.geojson      — offline atlas, full detail
 *   public/geo/country-labels.<hash>.geojson — offline country-name anchors
 *   public/geo/major-cities.<hash>.geojson   — offline major-city labels
 *   src/components/map/world-overview.ts   — simplified outlines, bundled with
 *                                              the map so it draws immediately
 *   src/components/map/geo-assets.ts         — the URLs of the hashed files
 *   src/lib/geo/cities.json                  — city search + reverse labels
 *
 * Files under public/geo are served as immutable (see next.config.ts), so their
 * names carry a content hash: changed data always gets a new URL.
 *
 * The outputs are committed, so this only needs re-running to refresh the data.
 * The MapLibre fallback uses the public labels; the complete city data remains
 * server-side for search and reverse labels.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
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

const geoDir = path.join(root, "public", "geo");
const mapDir = path.join(root, "src", "components", "map");
await mkdir(geoDir, { recursive: true });

/** Writes public/geo/<name>.<hash>.geojson, dropping superseded versions. */
async function writePublicGeo(name, data) {
  const json = JSON.stringify(data);
  const hash = createHash("sha256").update(json).digest("hex").slice(0, 8);
  const file = `${name}.${hash}.geojson`;
  for (const old of await readdir(geoDir)) {
    if (old !== file && old.startsWith(`${name}.`)) {
      await rm(path.join(geoDir, old));
    }
  }
  await writeFile(path.join(geoDir, file), json);
  console.log(`[geo] ${file} — ${data.features.length} features`);
  return `/geo/${file}`;
}

const countriesUrl = await writePublicGeo("countries", countries);

// --- World overview: the same outlines, simplified for the opening view. The
// map swaps in the full-detail file once it has drawn, so this only has to hold
// up at the opening zoom, where a pixel covers a little over 0.25 degrees.
const OVERVIEW_TOLERANCE = 0.1;

/** Douglas-Peucker over an open line; the endpoints always survive. */
function simplifyLine(points, tolerance) {
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    const [ax, ay] = points[first];
    const dx = points[last][0] - ax;
    const dy = points[last][1] - ay;
    const lengthSq = dx * dx + dy * dy;
    let worst = tolerance * tolerance;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      const t = lengthSq
        ? Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSq))
        : 0;
      const distSq = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (distSq > worst) {
        worst = distSq;
        index = i;
      }
    }
    if (index !== -1) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/**
 * Simplifies every ring without opening gaps between neighbours: rings are cut
 * where borders meet, and each shared stretch is simplified in one canonical
 * direction so both countries end up with exactly the same points.
 */
function simplifyShared(features, tolerance) {
  const key = (p) => `${p[0]},${p[1]}`;
  const neighbours = new Map();
  const eachRing = (visit) => {
    for (const { geometry } of features) {
      const polygons =
        geometry.type === "Polygon"
          ? [geometry.coordinates]
          : geometry.coordinates;
      for (const polygon of polygons) for (const ring of polygon) visit(ring);
    }
  };
  eachRing((ring) => {
    for (let i = 0; i < ring.length - 1; i++) {
      const id = key(ring[i]);
      if (!neighbours.has(id)) neighbours.set(id, new Set());
      const around = neighbours.get(id);
      around.add(key(ring[(i || ring.length - 1) - 1]));
      around.add(key(ring[i + 1]));
    }
  });
  const isJunction = (p) => neighbours.get(key(p)).size > 2;

  const simplifyArc = (arc) => {
    const a = key(arc[0]);
    const b = key(arc[arc.length - 1]);
    const flip = a > b || (a === b && key(arc[1]) > key(arc[arc.length - 2]));
    if (!flip) return simplifyLine(arc, tolerance);
    return simplifyLine([...arc].reverse(), tolerance).reverse();
  };

  const simplifyRing = (ring) => {
    const open = ring.slice(0, -1);
    // Without a junction, start from a point any copy of this ring agrees on.
    let start = open.findIndex(isJunction);
    if (start === -1) {
      start = open.reduce(
        (best, p, i) => (key(p) < key(open[best]) ? i : best),
        0,
      );
    }
    const closed = [...open.slice(start), ...open.slice(0, start), open[start]];
    const result = [closed[0]];
    let from = 0;
    for (let i = 1; i < closed.length; i++) {
      if (i < closed.length - 1 && !isJunction(closed[i])) continue;
      result.push(...simplifyArc(closed.slice(from, i + 1)).slice(1));
      from = i;
    }
    return result;
  };

  // One decimal is an error of at most 0.05 degrees, a fifth of a pixel.
  const snapRing = (ring) =>
    roundCoords(ring, 1).filter(
      (p, i, all) => i === 0 || key(p) !== key(all[i - 1]),
    );

  return features.flatMap((feature) => {
    const { type, coordinates } = feature.geometry;
    const polygons = (type === "Polygon" ? [coordinates] : coordinates)
      .map((polygon) =>
        // Drop islands and enclaves too small to cover a visible part of a pixel.
        polygon
          .map((ring) => snapRing(simplifyRing(ring)))
          .filter((ring) => Math.abs(ringArea(ring)) > tolerance ** 2),
      )
      .filter((polygon) => polygon.length > 0);
    if (polygons.length === 0) return [];
    return [
      {
        type: "Feature",
        // The map tints countries by name.
        properties: { name: feature.properties.name },
        geometry: {
          type: "MultiPolygon",
          coordinates: polygons,
        },
      },
    ];
  });
}

const overview = {
  type: "FeatureCollection",
  features: simplifyShared(countries.features, OVERVIEW_TOLERANCE),
};
await writeFile(
  path.join(mapDir, "world-overview.ts"),
  // A string, because type-checking a literal this size takes seconds and
  // JSON.parse is faster than evaluating it.
  `// Generated by scripts/build-geo.mjs. Do not edit.
const json =
  '${JSON.stringify(overview).replaceAll("'", "\\'")}';

export const WORLD_OVERVIEW: GeoJSON.FeatureCollection = JSON.parse(json);
`,
);
console.log(`[geo] world-overview.ts — ${overview.features.length} features`);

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
const countryLabelsUrl = await writePublicGeo("country-labels", countryLabels);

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
const majorCitiesUrl = await writePublicGeo("major-cities", majorCities);

await writeFile(
  path.join(mapDir, "geo-assets.ts"),
  `// Generated by scripts/build-geo.mjs. Do not edit.
export const GEO_ASSETS = {
  countries: "${countriesUrl}",
  countryLabels: "${countryLabelsUrl}",
  majorCities: "${majorCitiesUrl}",
} as const;
`,
);
