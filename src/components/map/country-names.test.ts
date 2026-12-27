import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { countryShapeName } from "./country-names";
import { GEO_ASSETS } from "./geo-assets";

const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));

// Too small to have a shape of its own at this scale.
const WITHOUT_SHAPE = ["Gibraltar"];

describe("country names", () => {
  it("finds a shape for the country in every place label", () => {
    const shapes = new Set(
      read(`public${GEO_ASSETS.countries}`).features.map(
        (feature: { properties: { name: string } }) => feature.properties.name,
      ),
    );
    const missing = new Set<string>();
    for (const { n, c } of read("src/lib/geo/cities.json")) {
      for (const label of [`${n}, ${c}`, c]) {
        if (!shapes.has(countryShapeName(label))) missing.add(c);
      }
    }
    assert.deepEqual([...missing], WITHOUT_SHAPE);
  });
});
