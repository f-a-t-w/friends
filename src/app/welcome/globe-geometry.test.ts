import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { outlines, projection, turned } from "./globe-geometry";

describe("landing globe", () => {
  const start = { lon: 0, lat: 0 };
  /** Where the place first in the middle ends up. */
  const after = (dx: number, dy: number) =>
    projection(turned(start, dx, dy))(0, 0);

  it("spins sideways with the pointer", () => {
    assert.ok(after(100, 0).x > 0);
    assert.ok(after(-100, 0).x < 0);
  });

  it("tilts up and down with the pointer", () => {
    // Screen y grows downwards.
    assert.ok(after(0, -100).y < 0);
    assert.ok(after(0, 100).y > 0);
  });

  it("never tips over a pole", () => {
    assert.ok(turned(start, 0, 1e6).lat < 90);
    assert.ok(turned(start, 0, -1e6).lat > -90);
  });

  it("draws a shared border once", () => {
    const square = (x: number) => [
      [
        [x, 0],
        [x + 1, 0],
        [x + 1, 1],
        [x, 1],
        [x, 0],
      ],
    ];
    const { coast, borders } = outlines({
      type: "FeatureCollection",
      features: [0, 1].map((x) => ({
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: square(x) },
      })),
    });
    const edges = (lines: unknown[][]) =>
      lines.reduce((sum, line) => sum + line.length - 1, 0);
    assert.equal(edges(borders), 1);
    assert.equal(edges(coast), 6);
  });
});
