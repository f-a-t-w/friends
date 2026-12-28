import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIN_VISIBLE_SPAN_METERS } from "./map-theme";
import { limitZoom, privacyMaxZoom } from "./privacy-zoom";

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

/** Like MapLibre: moving fires "move", and can land just above the target. */
function fakeMap(zoom: number, maxZoom: number, limit: number) {
  let moves = 0;
  const map = {
    getZoom: () => zoom,
    getMaxZoom: () => maxZoom,
    setMaxZoom(next: number) {
      maxZoom = next;
      if (zoom > next) moveTo(next);
    },
    zoomTo: (next: number) => moveTo(next),
  };
  function moveTo(next: number) {
    zoom = next + Number.EPSILON * 4;
    moves++;
    assert.ok(moves < 100, "the limit keeps moving the map");
    limitZoom(map, limit);
  }
  return map;
}

describe("limitZoom", () => {
  it("settles when the zoom lands a rounding error above the limit", () => {
    // The first limit is within the threshold of the current one, which is
    // where the page used to freeze. The second one has to move the map.
    for (const limit of [7.263735696677254, 6.5]) {
      const map = fakeMap(7.269, 7.269017231414125, limit);
      limitZoom(map, limit);
      assert.ok(map.getZoom() <= limit + 0.01);
    }
  });
});
