import {
  Cartesian2,
  Cartesian3,
  CustomDataSource,
  type Entity,
  HorizontalOrigin,
  NearFarScalar,
  SceneTransforms,
  VerticalOrigin,
  type Viewer,
} from "cesium";
import { MARKER_HEIGHT_METERS } from "@/lib/globe-theme";
import type { FriendMarker } from "@/lib/locations";
import {
  clusterCanvas,
  MARKER_PIXEL_SIZE,
  markerCanvas,
} from "./marker-canvas";

export const FRIENDS_DATA_SOURCE = "friends";

/**
 * Clustering lives on DataSource, not on viewer.entities — so friend markers go
 * into their own CustomDataSource.
 */
export async function createMarkerLayer(
  viewer: Viewer,
): Promise<CustomDataSource> {
  const source = new CustomDataSource(FRIENDS_DATA_SOURCE);
  await viewer.dataSources.add(source);

  const clustering = source.clustering;
  clustering.enabled = true;
  clustering.pixelRange = 34;
  clustering.minimumClusterSize = 3;
  clustering.clusterBillboards = true;
  clustering.clusterLabels = false;
  clustering.clusterPoints = false;
  clustering.clusterEvent.addEventListener((entities, cluster) => {
    cluster.label.show = false;
    cluster.point.show = false;
    cluster.billboard.show = true;
    cluster.billboard.image = clusterCanvas(
      entities.length,
    ) as unknown as string;
    cluster.billboard.width = 36;
    cluster.billboard.height = 36;
    cluster.billboard.verticalOrigin = VerticalOrigin.CENTER;
    cluster.billboard.horizontalOrigin = HorizontalOrigin.CENTER;
    // Same reasoning as individual markers — otherwise clusters near the limb
    // get clipped by the globe.
    cluster.billboard.disableDepthTestDistance = Number.POSITIVE_INFINITY;
  });

  return source;
}

function billboardFor(marker: FriendMarker, selected: boolean) {
  return {
    image: markerCanvas(marker.avatarSeed, marker.displayName, {
      selected,
    }) as unknown as string,
    width: MARKER_PIXEL_SIZE.width,
    height: MARKER_PIXEL_SIZE.height,
    verticalOrigin: VerticalOrigin.BOTTOM,
    horizontalOrigin: HorizontalOrigin.CENTER,
    // Markers sit only a few km above the extruded landmasses, which at globe
    // viewing distance is far below depth-buffer resolution — so they flicker
    // in and out behind the continent they stand on. Taking them out of the
    // depth test entirely fixes that; the far hemisphere is then hidden
    // explicitly by updateMarkerVisibility instead.
    disableDepthTestDistance: Number.POSITIVE_INFINITY,
    scaleByDistance: new NearFarScalar(1_000_000, 1.0, 20_000_000, 0.62),
  };
}

/** Reconciles the entity set against the current marker list. */
export function syncMarkers(
  source: CustomDataSource,
  markers: FriendMarker[],
  selectedId: string | null,
) {
  const entities = source.entities;
  entities.suspendEvents();

  const seen = new Set<string>();
  for (const marker of markers) {
    seen.add(marker.id);
    const existing = entities.getById(marker.id);
    const position = Cartesian3.fromDegrees(
      marker.lon,
      marker.lat,
      MARKER_HEIGHT_METERS,
    );
    const selected = marker.id === selectedId;

    if (existing) {
      existing.position = position as never;
      if (existing.billboard) {
        existing.billboard.image = markerCanvas(
          marker.avatarSeed,
          marker.displayName,
          { selected },
        ) as never;
      }
    } else {
      entities.add({
        id: marker.id,
        position,
        billboard: billboardFor(marker, selected),
      });
    }
  }

  for (const entity of [...entities.values]) {
    if (!seen.has(entity.id)) entities.remove(entity);
  }

  entities.resumeEvents();
}

const scratchWindow = new Cartesian2();
const scratchNormal = new Cartesian3();
const scratchToCamera = new Cartesian3();
const scratchPosition = new Cartesian3();

/**
 * A point on (or just above) the ellipsoid faces the camera exactly when the
 * outward surface normal there has a positive dot product with the vector to
 * the camera. This is what stands in for depth testing on the markers.
 */
function facesCamera(viewer: Viewer, position: Cartesian3): boolean {
  const { scene } = viewer;
  const normal = scene.ellipsoid.geodeticSurfaceNormal(position, scratchNormal);
  if (!normal) return true;
  const toCamera = Cartesian3.subtract(
    scene.camera.positionWC,
    position,
    scratchToCamera,
  );
  return Cartesian3.dot(normal, toCamera) > 0;
}

/**
 * Hides markers on the far side of the globe. Runs per rendered frame, which
 * with requestRenderMode means only while the camera is actually moving.
 */
export function updateMarkerVisibility(
  viewer: Viewer,
  source: CustomDataSource,
): void {
  const time = viewer.clock.currentTime;
  for (const entity of source.entities.values) {
    const position = entity.position?.getValue(time, scratchPosition);
    if (!position) continue;
    const visible = facesCamera(viewer, position);
    if (entity.show !== visible) entity.show = visible;
  }
}

export type ScreenPosition = { x: number; y: number };

/**
 * Projects a world position to CSS pixel coordinates, or null when the point is
 * on the far side of the globe.
 *
 * worldToWindowCoordinates happily returns a point for positions behind the
 * globe, so the hemisphere test has to be done explicitly: a surface point is
 * visible exactly when the outward normal there points towards the camera.
 */
export function projectToScreen(
  viewer: Viewer,
  lon: number,
  lat: number,
): ScreenPosition | null {
  const position = Cartesian3.fromDegrees(lon, lat, MARKER_HEIGHT_METERS);
  if (!facesCamera(viewer, position)) return null;

  const window = SceneTransforms.worldToWindowCoordinates(
    viewer.scene,
    position,
    scratchWindow,
  );
  if (!window) return null;
  return { x: window.x, y: window.y };
}

export function entityMarkerId(picked: unknown): string | null {
  const id = (picked as { id?: Entity | Entity[] } | undefined)?.id;
  if (!id) return null;
  // Clusters hand back an array of the entities they contain.
  if (Array.isArray(id)) return null;
  return typeof id.id === "string" ? id.id : null;
}
