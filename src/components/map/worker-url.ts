/**
 * MapLibre's worker, copied unmodified from node_modules/maplibre-gl/dist. The
 * files are cached forever, so when upgrading MapLibre put the new copies in a
 * folder named after the new version and change it here.
 */
export const MAP_WORKER_VERSION = "6.23.1";
export const MAP_WORKER_URL = `/map/${MAP_WORKER_VERSION}/maplibre-gl-worker.mjs`;
export const MAP_WORKER_SHARED_URL = `/map/${MAP_WORKER_VERSION}/maplibre-gl-shared.mjs`;
