"use client";

import type { ComponentProps } from "react";
import { preloadModule } from "react-dom";
import { FriendsMap } from "./map";
import { MAP_WORKER_SHARED_URL, MAP_WORKER_URL } from "./worker-url";

/**
 * The map, imported statically on purpose. MapLibre only touches the browser
 * from an effect, so the server can render the empty frame, and the HTML then
 * lists the map's script with the page's own. Behind next/dynamic the browser
 * would not learn about it until those had arrived and run, and React would
 * hold the Suspense fallback for another 300ms.
 */
export function MapCanvas(props: ComponentProps<typeof FriendsMap>) {
  // The worker's files, which are otherwise only discovered once the map runs.
  preloadModule(MAP_WORKER_URL, { as: "script" });
  preloadModule(MAP_WORKER_SHARED_URL, { as: "script" });
  return <FriendsMap {...props} />;
}
