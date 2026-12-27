import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { MAP_WORKER_SHARED_URL, MAP_WORKER_URL } from "./worker-url";

test("the served MapLibre worker matches the installed package", async () => {
  for (const url of [MAP_WORKER_URL, MAP_WORKER_SHARED_URL]) {
    const name = url.split("/").pop();
    const [served, installed] = await Promise.all([
      readFile(`public${url}`),
      readFile(`node_modules/maplibre-gl/dist/${name}`),
    ]);
    assert.ok(served.equals(installed), `${url} is out of date`);
  }
});
