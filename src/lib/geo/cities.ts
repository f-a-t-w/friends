import "server-only";

import citiesData from "./cities.json";
import { haversineKm } from "./fuzz";

type RawCity = {
  n: string;
  c: string;
  r?: string;
  lat: number;
  lon: number;
  p: number;
};

export type City = {
  name: string;
  country: string;
  region?: string;
  lat: number;
  lon: number;
  population: number;
};

// Sorted by population descending in the source file, so scanning in order
// naturally surfaces the city people usually mean.
const CITIES: RawCity[] = citiesData as RawCity[];

/**
 * Natural Earth spells cities with their local diacritics — Ōsaka, São Paulo,
 * Montréal, İzmir — but people type plain ASCII. Decomposing and dropping the
 * combining marks makes "osaka" match "Ōsaka".
 */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

// Built once at module load; 1251 entries is nothing, and it keeps every
// keystroke off the normalize path.
const FOLDED = CITIES.map((raw) => ({
  name: fold(raw.n),
  full: `${fold(raw.n)}, ${fold(raw.c)}`,
}));

function toCity(raw: RawCity): City {
  return {
    name: raw.n,
    country: raw.c,
    region: raw.r,
    lat: raw.lat,
    lon: raw.lon,
    population: raw.p,
  };
}

export function formatCity(city: City): string {
  return `${city.name}, ${city.country}`;
}

/**
 * Offline city search — no geocoding API, no key, no network. Prefix matches
 * rank above substring matches, and both are already population-ordered.
 */
export function searchCities(query: string, limit = 8): City[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];

  const prefix: City[] = [];
  const contains: City[] = [];

  for (let i = 0; i < CITIES.length; i++) {
    const { name, full } = FOLDED[i];
    if (name.startsWith(q)) {
      prefix.push(toCity(CITIES[i]));
      if (prefix.length >= limit) break;
    } else if (contains.length < limit && full.includes(q)) {
      contains.push(toCity(CITIES[i]));
    }
  }

  return [...prefix, ...contains].slice(0, limit);
}

/**
 * Human-readable label for a coordinate, resolved against the same offline
 * gazetteer. Deliberately coarse: a fuzzed point is up to ~18km from where the
 * person actually is, so we only name a city when one is plausibly close and
 * otherwise fall back to the country.
 */
export function describeLocation(lat: number, lon: number): string | null {
  let nearest: RawCity | null = null;
  let nearestKm = Number.POSITIVE_INFINITY;

  for (const raw of CITIES) {
    // Cheap bounding-box reject before the trig.
    if (Math.abs(raw.lat - lat) > 3) continue;
    const km = haversineKm({ lat, lon }, { lat: raw.lat, lon: raw.lon });
    if (km < nearestKm) {
      nearestKm = km;
      nearest = raw;
    }
  }

  if (!nearest) return null;
  // Big cities carry further: "near London" reads fine from 60km out, "near
  // Chur" does not.
  const reach = nearest.p > 2_000_000 ? 90 : nearest.p > 400_000 ? 55 : 35;
  if (nearestKm <= reach) return `${nearest.n}, ${nearest.c}`;
  return nearest.c;
}

/** Used by the seed script to scatter demo friends across the world. */
export function topCities(count: number): City[] {
  return CITIES.slice(0, count).map(toCity);
}
