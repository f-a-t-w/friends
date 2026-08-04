import { avatarColors, initials } from "@/lib/avatar";

/**
 * Paints an avatar pin to an offscreen canvas for use as a Cesium billboard
 * image. Cesium's BillboardGraphics.image accepts an HTMLCanvasElement
 * directly, and our avatars are generated rather than uploaded, so markers need
 * no image loading at all.
 */

const SIZE = 128;
const PIN_HEIGHT = 158;

const cache = new Map<string, HTMLCanvasElement>();

function drawPinPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  const tipY = PIN_HEIGHT - 6;
  // Tangent points where the tail leaves the circle, so the join is smooth
  // rather than a triangle stuck onto a disc.
  const dy = tipY - cy;
  const alpha = Math.asin(Math.min(1, r / dy));
  const theta = Math.PI / 2 - alpha;

  ctx.beginPath();
  ctx.arc(cx, cy, r, theta, Math.PI - theta, true);
  ctx.lineTo(cx, tipY);
  ctx.closePath();
}

export function markerCanvas(
  seed: string,
  displayName: string,
  options: { selected?: boolean } = {},
): HTMLCanvasElement {
  const key = `${seed}|${displayName}|${options.selected ? "sel" : ""}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * dpr;
  canvas.height = PIN_HEIGHT * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(dpr, dpr);

  const colors = avatarColors(seed);
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const r = SIZE / 2 - 10;

  // Drop shadow on the pin silhouette.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  drawPinPath(ctx, cx, cy, r + 5);
  ctx.fillStyle = options.selected ? "#ffffff" : "rgba(233,238,250,0.92)";
  ctx.fill();
  ctx.restore();

  // Accent halo on the selected marker.
  if (options.selected) {
    ctx.save();
    drawPinPath(ctx, cx, cy, r + 8);
    ctx.strokeStyle = "rgba(91,140,255,0.9)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Avatar disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const gradient = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  gradient.addColorStop(0, colors.from);
  gradient.addColorStop(1, colors.to);
  ctx.fillStyle = gradient;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  // Initials.
  const text = initials(displayName);
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  ctx.font = `600 ${text.length > 1 ? 44 : 54}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 1);

  cache.set(key, canvas);
  return canvas;
}

/** Cluster bubble shown when several friends overlap at the current zoom. */
export function clusterCanvas(count: number): HTMLCanvasElement {
  const key = `cluster:${count}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const size = 72;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const canvas = document.createElement("canvas");
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(dpr, dpr);

  const c = size / 2;
  ctx.beginPath();
  ctx.arc(c, c, c - 10, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(91,140,255,0.22)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, c - 16, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(11,16,32,0.94)";
  ctx.fill();
  ctx.strokeStyle = "rgba(122,162,255,0.95)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#e8ecf7";
  ctx.font = "600 24px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(count), c, c + 1);

  cache.set(key, canvas);
  return canvas;
}

export const MARKER_PIXEL_SIZE = { width: 44, height: 54 };
