"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { FriendsMap } from "./map";

// MapLibre owns WebGL and browser workers, so it must only load in the browser.
const LazyMap = dynamic(
  () => import("./map").then((module) => module.FriendsMap),
  {
    ssr: false,
    loading: () => (
      <div className="grid size-full place-items-center">
        <p className="text-[13px] text-faint">Loading the map…</p>
      </div>
    ),
  },
);

export function MapCanvas(props: ComponentProps<typeof FriendsMap>) {
  return <LazyMap {...props} />;
}
