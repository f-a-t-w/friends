import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CELL_KM, fuzzLocation, haversineKm } from "./fuzz";

process.env.LOCATION_SALT ??= "test-salt-not-a-real-secret";

const USER_A = "11111111-1111-1111-1111-111111111111";
const USER_B = "22222222-2222-2222-2222-222222222222";

const PLACES = {
  berlin: { lat: 52.52, lon: 13.405 },
  quito: { lat: -0.1807, lon: -78.4678 },
  reykjavik: { lat: 64.1466, lon: -21.9426 },
  wellington: { lat: -41.2866, lon: 174.7756 },
  suva: { lat: -18.1416, lon: 178.4419 },
  tromso: { lat: 69.6492, lon: 18.9553 },
  nullIsland: { lat: 0, lon: 0 },
};

// Half the diagonal of a 25km cell: the furthest a true point can sit from the
// centre it snaps to.
const MAX_DISPLACEMENT_KM = Math.SQRT2 * (CELL_KM / 2);

describe("fuzzLocation", () => {
  it("is deterministic", () => {
    for (const place of Object.values(PLACES)) {
      const first = fuzzLocation(place, USER_A);
      const second = fuzzLocation(place, USER_A);
      assert.deepEqual(first, second);
    }
  });

  it("never displaces a point by more than half a cell diagonal", () => {
    for (const [name, place] of Object.entries(PLACES)) {
      const fuzzed = fuzzLocation(place, USER_A);
      const distance = haversineKm(place, fuzzed);
      assert.ok(
        distance <= MAX_DISPLACEMENT_KM + 0.5,
        `${name}: displaced ${distance.toFixed(2)}km, expected <= ${MAX_DISPLACEMENT_KM.toFixed(2)}km`,
      );
    }
  });

  it("actually coarsens — never returns the input unchanged", () => {
    for (const place of Object.values(PLACES)) {
      const fuzzed = fuzzLocation(place, USER_A);
      assert.notDeepEqual(fuzzed, place);
      assert.ok(haversineKm(place, fuzzed) > 0.05);
    }
  });

  it("gives different users different grids for the same point", () => {
    const a = fuzzLocation(PLACES.berlin, USER_A);
    const b = fuzzLocation(PLACES.berlin, USER_B);
    assert.notDeepEqual(a, b);
  });

  it("does not leak small movements: most nearby points collapse together", () => {
    // 200 points scattered within ~5km of Berlin. A jittering implementation
    // would return ~200 distinct values; a grid returns a small handful.
    const samples = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const angle = (i / 200) * Math.PI * 2;
      const radiusKm = 5 * ((i % 17) / 17);
      const point = {
        lat: PLACES.berlin.lat + (radiusKm / 111.32) * Math.sin(angle),
        lon:
          PLACES.berlin.lon +
          (radiusKm /
            (111.32 * Math.cos((PLACES.berlin.lat * Math.PI) / 180))) *
            Math.cos(angle),
      };
      const fuzzed = fuzzLocation(point, USER_A);
      samples.add(`${fuzzed.lat},${fuzzed.lon}`);
    }
    assert.ok(
      samples.size <= 6,
      `expected a handful of distinct cells, got ${samples.size}`,
    );
  });

  it("averaging many observations cannot recover the true point", () => {
    // The core anti-jitter property: repeat observation is information-free.
    const observations = Array.from({ length: 500 }, () =>
      fuzzLocation(PLACES.berlin, USER_A),
    );
    const unique = new Set(observations.map((o) => `${o.lat},${o.lon}`));
    assert.equal(unique.size, 1);
  });

  it("keeps output within valid coordinate bounds, including the poles", () => {
    const extremes = [
      { lat: 89.9, lon: 12 },
      { lat: -89.9, lon: -12 },
      { lat: 0, lon: 179.99 },
      { lat: 0, lon: -179.99 },
      ...Object.values(PLACES),
    ];
    for (const place of extremes) {
      const { lat, lon } = fuzzLocation(place, USER_A);
      assert.ok(lat >= -90 && lat <= 90, `lat out of range: ${lat}`);
      assert.ok(lon >= -180 && lon <= 180, `lon out of range: ${lon}`);
      assert.ok(Number.isFinite(lat) && Number.isFinite(lon));
    }
  });

  it("wraps rather than clipping across the antimeridian", () => {
    // Suva sits just west of 180°; whichever cell it lands in must still be a
    // legal longitude and stay near Fiji, not flip to the other hemisphere.
    const fuzzed = fuzzLocation(PLACES.suva, USER_A);
    assert.ok(haversineKm(PLACES.suva, fuzzed) <= MAX_DISPLACEMENT_KM + 0.5);
  });

  it("holds the displacement bound at high latitude", () => {
    // Longitude degrees are ~2.8x narrower at Tromsø than at the equator; if the
    // cell width weren't latitude-corrected this would blow past the bound.
    const distance = haversineKm(
      PLACES.tromso,
      fuzzLocation(PLACES.tromso, USER_A),
    );
    assert.ok(
      distance <= MAX_DISPLACEMENT_KM + 0.5,
      `displaced ${distance.toFixed(2)}km`,
    );
  });

  it("resolution is genuinely ~25km, not finer", () => {
    // Sweep a line and confirm consecutive distinct cells are about a cell apart.
    const centres: Array<{ lat: number; lon: number }> = [];
    for (let i = 0; i <= 400; i++) {
      const point = { lat: 52.52, lon: 13.0 + i * 0.01 };
      const fuzzed = fuzzLocation(point, USER_A);
      const last = centres[centres.length - 1];
      if (!last || last.lat !== fuzzed.lat || last.lon !== fuzzed.lon) {
        centres.push(fuzzed);
      }
    }
    assert.ok(centres.length >= 2, "expected the sweep to cross cells");
    for (let i = 1; i < centres.length; i++) {
      const step = haversineKm(centres[i - 1], centres[i]);
      assert.ok(
        Math.abs(step - CELL_KM) < 1,
        `cell spacing was ${step.toFixed(2)}km, expected ~${CELL_KM}km`,
      );
    }
  });
});
