"use client";

import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand";
import type { MapHandle } from "@/components/map/map";
import { cn } from "@/components/ui/controls";

const NAME = "friends";
/** The logo, then one part per letter. */
const PARTS = ["logo", ...NAME];

/**
 * The app's name and logo over the map: dark on the globe, light on the night sky.
 * The logo and each letter decide for themselves, so it all stays readable where
 * the globe's edge runs through the word.
 */
export function MapWordmark({ map }: { map: MapHandle | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  // One character per part: "1" on the globe, "0" on the sky.
  const [onGlobe, setOnGlobe] = useState("0".repeat(PARTS.length));

  useEffect(() => {
    if (!map) return;
    return map.watchView((isOnGlobe) => {
      const parts = Array.from(ref.current?.children ?? []);
      setOnGlobe(
        parts
          .map((part) => {
            const { left, top, width, height } = part.getBoundingClientRect();
            return isOnGlobe(left + width / 2, top + height / 2) ? "1" : "0";
          })
          .join(""),
      );
    });
  }, [map]);

  return (
    <p className="font-heading pointer-events-none absolute left-5 top-4 text-[1.75rem] leading-none">
      <span className="sr-only">{NAME}</span>
      <span ref={ref} aria-hidden="true" className="flex items-center">
        {PARTS.map((part, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: the parts are fixed
            key={index}
            className={cn(
              "transition-colors duration-150",
              index === 0 && "mr-2 flex",
              onGlobe[index] === "1"
                ? "text-foreground [text-shadow:0_0_6px_var(--surface),0_0_6px_var(--surface)]"
                : "text-surface",
            )}
          >
            {index === 0 ? <Logo /> : part}
          </span>
        ))}
      </span>
    </p>
  );
}
