"use client";

import { useEffect, useRef, useState } from "react";
import type { MapHandle } from "@/components/map/map";

/**
 * The stars behind the globe, a few of which twinkle. They stop once the globe
 * fills the screen, rather than animating where nobody can see them.
 */
export function NightSky({ map }: { map: MapHandle | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!map) return;
    return map.watchView((isOnGlobe) => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      // The globe is round: with every corner covered, so is all the rest.
      const covered = [box.left + 1, box.right - 1].every((x) =>
        [box.top + 1, box.bottom - 1].every((y) => isOnGlobe(x, y)),
      );
      setVisible(!covered);
    });
  }, [map]);

  return (
    <div ref={ref} aria-hidden="true" className="night-sky absolute inset-0">
      {visible && (
        <>
          <div className="twinkle twinkle-a" />
          <div className="twinkle twinkle-b" />
          <div className="twinkle twinkle-c" />
        </>
      )}
    </div>
  );
}
