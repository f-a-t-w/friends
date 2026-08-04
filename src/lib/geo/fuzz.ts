import "server-only";

import { createHmac } from "node:crypto";

/**
 * Location privacy.
 *
 * A user's precise position is never written to disk. It exists only in memory
 * for the duration of the request that sets it; what gets stored — and what the
 * map API returns — is the centre of a ~25km grid cell.
 *
 * Two properties matter:
 *
 *  1. **Deterministic, not random.** Re-rolling a random offset on every read
 *     lets an observer average many samples back down to the true position.
 *     Snapping to a fixed cell gives a value that never moves while the user
 *     stays inside the cell, so repeated observation reveals nothing new.
 *
 *  2. **Secretly offset.** A grid on round coordinates is public knowledge: a
 *     displayed point tells you exactly which 25km square someone is in, and
 *     someone near a boundary is pinned much more tightly than 25km. Shifting
 *     each user's grid by an offset derived from an app secret means an
 *     attacker cannot reconstruct the cell edges.
 */

export const CELL_KM = 25;

const KM_PER_DEGREE_LAT = 111.32;
/** Beyond this the longitude cell would blow up towards the poles. */
const MAX_LAT = 85;

export type Coordinates = { lat: number; lon: number };

function locationSalt(): string {
  const salt = process.env.LOCATION_SALT;
  if (!salt) {
    throw new Error(
      "LOCATION_SALT is not set — refusing to store locations with a guessable grid. See .env.example.",
    );
  }
  return salt;
}

/** Two stable values in [0, 1) unique to this user and this deployment. */
function gridOffsets(userId: string): [number, number] {
  const digest = createHmac("sha256", locationSalt())
    .update(`grid:${userId}`)
    .digest();
  return [
    digest.readUInt32BE(0) / 0x100000000,
    digest.readUInt32BE(4) / 0x100000000,
  ];
}

/** Centre of the offset cell containing `value`. */
function snap(value: number, cell: number, offset: number): number {
  return (Math.floor(value / cell - offset) + offset + 0.5) * cell;
}

function wrapLongitude(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Reduces a precise coordinate to the centre of that user's ~25km cell.
 * Stable: the same input always produces the same output, and nearby inputs
 * usually produce an identical output.
 */
export function fuzzLocation(
  { lat, lon }: Coordinates,
  userId: string,
): Coordinates {
  const [latOffset, lonOffset] = gridOffsets(userId);

  const clampedLat = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
  const latCell = CELL_KM / KM_PER_DEGREE_LAT;
  const fuzzedLat = Math.max(
    -MAX_LAT,
    Math.min(MAX_LAT, snap(clampedLat, latCell, latOffset)),
  );

  // Longitude degrees shrink towards the poles, so the cell width has to be
  // computed from a latitude. Using the already-snapped latitude — not the
  // caller's — keeps the cell width constant for everyone in the same row,
  // which is what makes the result stable as the user moves within the cell.
  const cosLat = Math.max(Math.cos((fuzzedLat * Math.PI) / 180), 0.01);
  const lonCell = CELL_KM / (KM_PER_DEGREE_LAT * cosLat);
  const fuzzedLon = wrapLongitude(snap(wrapLongitude(lon), lonCell, lonOffset));

  return {
    lat: Number(fuzzedLat.toFixed(5)),
    lon: Number(fuzzedLon.toFixed(5)),
  };
}

/** Great-circle distance in km, used by tests and the nearest-city lookup. */
export function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
