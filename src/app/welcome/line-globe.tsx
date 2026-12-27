"use client";

import { useEffect, useRef } from "react";
import { drawMarker } from "@/components/map/marker-canvas";
import { LEAF } from "@/lib/avatar";
import {
  type GlobeLine,
  outlines,
  projection,
  turned,
  type View,
} from "./globe-geometry";

/** Made-up friends. The seeds only pick the leaf colours. */
const PINS = [
  { lon: -9.1, lat: 38.7, seed: "lisbon", icon: "boat" },
  { lon: 135.5, lat: 34.7, seed: "osaka", icon: "cat" },
  { lon: -73.6, lat: 45.5, seed: "montreal", icon: "bicycle" },
  { lon: 36.8, lat: -1.3, seed: "nairobi", icon: "sun" },
  { lon: -70.7, lat: -33.4, seed: "santiago", icon: "mountain" },
  { lon: 174.8, lat: -41.3, seed: "wellington", icon: "bird" },
  { lon: 24.9, lat: 60.2, seed: "helsinki", icon: "book" },
  { lon: 77.2, lat: 28.6, seed: "delhi", icon: "cup" },
  { lon: -122.4, lat: 37.8, seed: "sf", icon: "camera" },
  { lon: 18.4, lat: -33.9, seed: "capetown", icon: "music" },
  { lon: 106.8, lat: -6.2, seed: "jakarta", icon: "star" },
  { lon: -43.2, lat: -22.9, seed: "rio", icon: "ball" },
];

/** Meridians every 20 degrees and parallels every 15. */
const GRID: GlobeLine[] = [
  ...Array.from({ length: 18 }, (_, i) =>
    Array.from({ length: 51 }, (_, j): [number, number] => [
      i * 20 - 180,
      j * 3 - 75,
    ]),
  ),
  ...Array.from({ length: 11 }, (_, i) =>
    Array.from({ length: 121 }, (_, j): [number, number] => [
      j * 3 - 180,
      i * 15 - 75,
    ]),
  ),
];

/** Where the drawing is back at full strength, 1 being the edge of the words. */
const FADE_END = 1.15;

/** Europe and Africa, from a little to the north, where most of the land is. */
const START: View = { lon: 12, lat: 18 };
/** How far the globe turns by itself on arrival, as a hint that it moves. */
const ARRIVAL_TURN = 50;

/**
 * A globe in line art that follows the pointer: left and right spin it, up
 * and down tilt it. It stays still for people who ask
 * for reduced motion.
 */
export function LineGlobe() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    // Thousands of thin strokes are slow on a weak GPU. This asks the browser to
    // draw them on the CPU, which was ten times faster without a real GPU.
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let coast: GlobeLine[] = [];
    let borders: GlobeLine[] = [];
    const view = {
      ...START,
      lon: START.lon + (reduced.matches ? 0 : ARRIVAL_TURN),
    };
    let target = START;
    let frame = 0;
    let before = 0;
    let last: { x: number; y: number } | null = null;

    function draw() {
      if (!canvas || !ctx) return;
      const { clientWidth: width, clientHeight: height } = canvas;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      if (canvas.width !== Math.round(width * ratio)) {
        canvas.width = Math.round(width * ratio);
      }
      if (canvas.height !== Math.round(height * ratio)) {
        canvas.height = Math.round(height * ratio);
      }
      const radius = Math.min(height * 0.46, width * 0.8);
      const style = getComputedStyle(canvas);
      const project = projection(view);
      const line = style.getPropertyValue("--landing-line");

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(width / 2, height / 2);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = line;

      const strokeAll = (lines: GlobeLine[], size: number, alpha: number) => {
        ctx.beginPath();
        for (const points of lines) {
          let drawing = false;
          for (const [pointLon, lat] of points) {
            const at = project(pointLon, lat);
            if (at.z < 0) {
              drawing = false;
              continue;
            }
            if (drawing) ctx.lineTo(at.x * radius, at.y * radius);
            else ctx.moveTo(at.x * radius, at.y * radius);
            drawing = true;
          }
        }
        ctx.globalAlpha = alpha;
        ctx.lineWidth = size;
        ctx.stroke();
        ctx.globalAlpha = 1;
      };
      strokeAll(GRID, 1, 0.16);
      strokeAll(borders, 0.9, 0.42);
      strokeAll(coast, 1.4, 1);

      // The drawing steps back behind the words in the middle.
      const clearX = Math.min(400, width * 0.6);
      const clearY = Math.min(320, height * 0.36);
      const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, FADE_END);
      fade.addColorStop(0.7 / FADE_END, "rgb(0 0 0 / 0.2)");
      fade.addColorStop(1, "#000");
      ctx.save();
      ctx.globalCompositeOperation = "destination-in";
      ctx.scale(clearX, clearY);
      ctx.fillStyle = fade;
      ctx.fillRect(-width, -height, width * 2, height * 2);
      ctx.restore();

      // Solid underneath, so no stars show through the globe.
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = style.getPropertyValue("--landing-globe");
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const size = Math.min(1, radius / 360);
      for (const pin of PINS) {
        const at = project(pin.lon, pin.lat);
        if (at.z <= 0) continue;
        ctx.save();
        // Pins fade in over the edge, and out again before they reach the words.
        const fromWords = Math.hypot(
          (at.x * radius) / clearX,
          (at.y * radius) / clearY,
        );
        ctx.globalAlpha = Math.max(
          0,
          Math.min(1, at.z * 5, (fromWords - 0.88) * 20),
        );
        ctx.translate(at.x * radius, at.y * radius);
        ctx.scale(size, size);
        ctx.translate(-LEAF.centerX, -LEAF.height + 1);
        drawMarker(ctx, pin.seed, "", pin.icon);
        ctx.restore();
      }
    }

    function tick(now: number) {
      const elapsed = Math.min(now - before, 50);
      before = now;
      const step = 1 - Math.exp(-elapsed / 260);
      view.lon += (target.lon - view.lon) * step;
      view.lat += (target.lat - view.lat) * step;
      const settled =
        Math.hypot(target.lon - view.lon, target.lat - view.lat) < 0.02;
      if (settled) Object.assign(view, target);
      draw();
      frame = settled ? 0 : requestAnimationFrame(tick);
    }

    function start() {
      if (frame) return;
      before = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function onPointerMove(event: PointerEvent) {
      const from = last;
      last = { x: event.clientX, y: event.clientY };
      if (!from || reduced.matches) return;
      target = turned(target, event.clientX - from.x, event.clientY - from.y);
      start();
    }
    // Coming back in elsewhere, or a new touch, isn't a movement.
    function forget() {
      last = null;
    }

    start();
    const resize = new ResizeObserver(() => draw());
    resize.observe(canvas);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerdown", forget);
    document.documentElement.addEventListener("pointerleave", forget);

    // The outlines the map opens with, so they are cached by the time someone
    // signs in. The page is complete without them.
    let cancelled = false;
    void import("@/components/map/world-overview")
      .then(({ WORLD_OVERVIEW }) => {
        if (cancelled) return;
        ({ coast, borders } = outlines(WORLD_OVERVIEW));
        start();
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", forget);
      document.documentElement.removeEventListener("pointerleave", forget);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <canvas ref={ref} className="size-full" />
    </div>
  );
}
