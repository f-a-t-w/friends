import {
  ICON_SCALE,
  iconArt,
  initials,
  LEAF,
  leafColor,
  MARKER_INK,
  MARKER_PAPER,
} from "@/lib/avatar";

/**
 * Paints leaf markers for the MapLibre symbol layers, from the same path data
 * as the `Avatar` component. Everything is generated, so markers need no image
 * loading at all.
 */

/** Must match the family next/font declares in the root layout. */
export const MARKER_FONT = '16.5px "Young Serif", Georgia, serif';

export const MARKER_PIXEL_RATIO =
  Math.min(globalThis.devicePixelRatio || 1, 2) * 1.25;

function paint(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): ImageData | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * MARKER_PIXEL_RATIO);
  canvas.height = Math.ceil(height * MARKER_PIXEL_RATIO);
  // The pixels are only ever read back, so keep them off the GPU: each readback
  // from an accelerated canvas stalls the main thread for tens of milliseconds.
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.scale(MARKER_PIXEL_RATIO, MARKER_PIXEL_RATIO);
  ctx.strokeStyle = MARKER_INK;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  draw(ctx);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function drawLeaf(ctx: CanvasRenderingContext2D, color: string) {
  ctx.lineWidth = LEAF.strokeWidth;
  const body = new Path2D(LEAF.body);
  ctx.fillStyle = color;
  ctx.fill(body);
  ctx.stroke(body);
  ctx.stroke(new Path2D(LEAF.stem));
}

function drawText(ctx: CanvasRenderingContext2D, text: string) {
  ctx.fillStyle = MARKER_INK;
  ctx.font = MARKER_FONT;
  ctx.textAlign = "center";
  ctx.fillText(text, LEAF.centerX, LEAF.centerY + 6);
}

/** Draws a marker into the `LEAF` box at the current position. */
export function drawMarker(
  ctx: CanvasRenderingContext2D,
  seed: string,
  displayName: string,
  icon: string | null,
) {
  ctx.strokeStyle = MARKER_INK;
  drawLeaf(ctx, leafColor(seed));
  const art = iconArt(icon);
  if (!art) {
    drawText(ctx, initials(displayName));
    return;
  }
  ctx.translate(LEAF.centerX, LEAF.centerY);
  ctx.scale(ICON_SCALE, ICON_SCALE);
  ctx.translate(-12, -12);
  ctx.lineWidth = 1.7;
  const filled = new Path2D(art.filled);
  ctx.fillStyle = MARKER_PAPER;
  ctx.fill(filled);
  ctx.stroke(filled);
  if (art.lines) ctx.stroke(new Path2D(art.lines));
}

export function markerImage(
  seed: string,
  displayName: string,
  icon: string | null,
): ImageData | null {
  return paint(LEAF.width, LEAF.height, (ctx) =>
    drawMarker(ctx, seed, displayName, icon),
  );
}

/** Overlapping leaves with a count, for several friends close together. */
export function clusterImage(count: string): ImageData | null {
  const spread = 9;
  return paint(LEAF.width + spread * 2, LEAF.height, (ctx) => {
    for (const [x, color] of [
      [0, "#f5d06a"],
      [spread * 2, "#c7b8ec"],
      [spread, MARKER_PAPER],
    ] as const) {
      ctx.save();
      ctx.translate(x, 0);
      drawLeaf(ctx, color);
      if (x === spread) drawText(ctx, count);
      ctx.restore();
    }
  });
}
