/**
 * Copies Cesium's runtime static assets into public/cesium.
 *
 * Cesium resolves Workers/, Assets/, ThirdParty/ and Widgets/ at runtime
 * relative to window.CESIUM_BASE_URL — they are fetched by the browser, not
 * bundled. Next 16 defaults to Turbopack and refuses to build if a webpack
 * config is present, so the classic CopyWebpackPlugin recipe is unavailable;
 * this runs as a predev/prebuild step instead.
 *
 * The source must be Build/Cesium — Source/ ships no Workers/ directory.
 */
import { cp, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(root, "node_modules", "cesium", "Build", "Cesium");
const to = path.join(root, "public", "cesium");

const DIRS = ["Workers", "Assets", "ThirdParty", "Widgets"];

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

if (!(await exists(from))) {
  console.error(
    `[cesium] ${from} not found — is the cesium package installed?`,
  );
  process.exit(1);
}

// Skip when already populated so `next dev` restarts stay fast. Delete
// public/cesium to force a refresh after upgrading cesium.
if (await exists(path.join(to, "Workers"))) {
  console.log("[cesium] public/cesium already populated, skipping copy");
  process.exit(0);
}

await mkdir(to, { recursive: true });
for (const dir of DIRS) {
  await cp(path.join(from, dir), path.join(to, dir), { recursive: true });
  console.log(`[cesium] copied ${dir}`);
}
console.log(`[cesium] assets ready at ${path.relative(root, to)}`);
