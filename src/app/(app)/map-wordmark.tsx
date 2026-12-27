"use client";

import { useEffect, useRef, useState } from "react";
import type { MapHandle } from "@/components/map/map";
import { cn } from "@/components/ui/controls";

const NAME = "friends";

/**
 * The app's name over the map: dark on the globe, light on the night sky. Each
 * letter decides for itself, so it stays readable where the globe's edge runs
 * through the word.
 */
export function MapWordmark({ map }: { map: MapHandle | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  // One character per letter: "1" on the globe, "0" on the sky.
  const [onGlobe, setOnGlobe] = useState("0".repeat(NAME.length));

  useEffect(() => {
    if (!map) return;
    return map.watchView((isOnGlobe) => {
      const letters = Array.from(ref.current?.children ?? []);
      setOnGlobe(
        letters
          .map((letter) => {
            const { left, top, width, height } = letter.getBoundingClientRect();
            return isOnGlobe(left + width / 2, top + height / 2) ? "1" : "0";
          })
          .join(""),
      );
    });
  }, [map]);

  return (
    <p className="font-heading pointer-events-none absolute left-5 top-4 text-[1.75rem] leading-none">
      <span className="sr-only">{NAME}</span>
      <span ref={ref} aria-hidden="true">
        {Array.from(NAME, (letter, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: the letters are fixed
            key={index}
            className={cn(
              "transition-colors duration-150",
              onGlobe[index] === "1"
                ? "text-foreground [text-shadow:0_0_6px_var(--surface),0_0_6px_var(--surface)]"
                : "text-surface",
            )}
          >
            {letter}
          </span>
        ))}
      </span>
    </p>
  );
}
