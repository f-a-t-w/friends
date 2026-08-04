"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { Globe } from "./globe";

// Cesium touches window/WebGL at module scope, so it can only load in the
// browser. `ssr: false` is illegal in a Server Component, which is why this
// thin client wrapper exists.
const LazyGlobe = dynamic(() => import("./globe").then((m) => m.Globe), {
  ssr: false,
  loading: () => (
    <div className="grid size-full place-items-center">
      <p className="text-[13px] text-faint">Loading the globe…</p>
    </div>
  ),
});

export function GlobeCanvas(props: ComponentProps<typeof Globe>) {
  return <LazyGlobe {...props} />;
}
