import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIN_VISIBLE_SPAN_METERS } from "./map-theme";
import { privacyMaxZoom } from "./privacy-zoom";

const METERS_PER_PIXEL_AT_ZOOM_ZERO = 156_543.033_928_040_97;

function visibleShortEdgeMeters(
  latitude: number,
  width: number,
  height: number,
  zoom: number,
) {
  return (
    (Math.min(width, height) *
      METERS_PER_PIXEL_AT_ZOOM_ZERO *
      Math.cos((latitude * Math.PI) / 180)) /
    2 ** zoom
  );
}

describe("privacyMaxZoom", () => {
  it("keeps at least the minimum ground span visible", () => {
    for (const [latitude, width, height] of [
      [0, 1440, 900],
      [52.52, 1280, 860],
      [70, 390, 844],
      [-41.2, 360, 640],
    ]) {
      const zoom = privacyMaxZoom(latitude, width, height);
      const span = visibleShortEdgeMeters(latitude, width, height, zoom);
      assert.ok(
        span >= MIN_VISIBLE_SPAN_METERS - 1,
        `${latitude}° / ${width}×${height}: ${Math.round(span)}m visible`,
      );
    }
  });

  it("caps closer at high latitudes and narrow viewports", () => {
    assert.ok(privacyMaxZoom(70, 390, 844) < privacyMaxZoom(0, 390, 844));
    assert.ok(privacyMaxZoom(0, 390, 844) < privacyMaxZoom(0, 1440, 900));
  });
});
