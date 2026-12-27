import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AVATAR_ICON_NAMES, iconArt, initials, leafColor } from "./avatar";

describe("avatar", () => {
  it("falls back to initials for a missing or unknown icon", () => {
    assert.equal(iconArt(null), undefined);
    assert.equal(iconArt("no-such-icon"), undefined);
    assert.equal(iconArt("toString"), undefined);
    for (const name of AVATAR_ICON_NAMES) assert.ok(iconArt(name)?.filled);
  });

  it("keeps a person's colour stable", () => {
    assert.equal(leafColor("mara"), leafColor("mara"));
    assert.match(leafColor("mara"), /^#[0-9a-f]{6}$/);
  });

  it("takes the first and last initial", () => {
    assert.equal(initials("Mara von Lindt"), "ML");
    assert.equal(initials("ada"), "AD");
    assert.equal(initials("  "), "?");
  });
});
