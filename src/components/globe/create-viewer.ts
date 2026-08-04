import "./cesium-setup";

import {
  ArcType,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  Color,
  ColorMaterialProperty,
  ConstantProperty,
  CustomDataSource,
  DistanceDisplayCondition,
  GeoJsonDataSource,
  Ion,
  LabelStyle,
  NearFarScalar,
  VerticalOrigin,
  Viewer,
} from "cesium";
import {
  GLOBE_THEME,
  GRATICULE_STEP_DEGREES,
  HOME_ALTITUDE_METERS,
  LAND_TOP_METERS,
  MARKER_HEIGHT_METERS,
  MAX_ZOOM_METERS,
  MIN_ZOOM_METERS,
} from "@/lib/globe-theme";

// Cesium ships a default Ion token and will happily call api.cesium.com through
// it. Blanking it makes any accidental Ion code path fail loudly instead of
// silently phoning home on our users' behalf.
Ion.defaultAccessToken = "";

export function createViewer(container: HTMLDivElement): Viewer {
  // Cesium always builds a credit container; give it a detached node since all
  // our UI is React. (Natural Earth is public domain and Cesium's own credit is
  // surfaced in the app's about text instead.)
  const creditContainer = document.createElement("div");

  const viewer = new Viewer(container, {
    // No imagery layer at all — the globe is drawn from vector data.
    baseLayer: false,
    // Must be false: with the picker enabled Cesium builds its default provider
    // view models, which are Ion-backed, and requests them regardless of
    // baseLayer.
    baseLayerPicker: false,
    // Default geocoder is an Ion service.
    geocoder: false,
    // skyBox:false also suppresses Sun and Moon, and skips downloading the six
    // star-field textures.
    skyBox: false,
    // Off deliberately: with no imagery layer, Cesium's atmosphere shell renders
    // over the country polygons and hides them entirely. The rim glow is done
    // in CSS instead (see MapView).
    skyAtmosphere: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    animation: false,
    timeline: false,
    fullscreenButton: false,
    vrButton: false,
    projectionPicker: false,
    infoBox: false,
    selectionIndicator: false,
    scene3DOnly: true,
    // The scene is static between interactions, so only render on demand.
    requestRenderMode: true,
    msaaSamples: 4,
    creditContainer,
    // An alpha-enabled context lets the scene background be transparent, so the
    // CSS halo painted behind the canvas shows through around the limb.
    contextOptions: { webgl: { alpha: true } },
  });

  const { scene } = viewer;
  const { globe } = scene;

  // Transparent rather than the space colour, so the CSS halo behind the canvas
  // is visible around the globe.
  scene.backgroundColor = Color.TRANSPARENT;
  globe.baseColor = Color.fromCssColorString(GLOBE_THEME.ocean);
  globe.showGroundAtmosphere = false;
  // No day/night terminator — a friends map shouldn't have half its people in
  // the dark.
  globe.enableLighting = false;
  globe.showWaterEffect = false;
  scene.fog.enabled = false;
  scene.sunBloom = false;
  scene.highDynamicRange = false;
  scene.skyBox = undefined;
  scene.sun = undefined;
  scene.moon = undefined;
  scene.skyAtmosphere = undefined;

  const controller = scene.screenSpaceCameraController;
  controller.minimumZoomDistance = MIN_ZOOM_METERS;
  controller.maximumZoomDistance = MAX_ZOOM_METERS;
  // Keep the camera looking straight down at the globe: tilt and free-look turn
  // a map into a flight simulator.
  controller.enableTilt = false;
  controller.enableLook = false;
  controller.enableTranslate = false;
  // No terrain, so nothing to collide with.
  controller.enableCollisionDetection = false;
  controller.inertiaSpin = 0.55;
  controller.inertiaZoom = 0.6;

  viewer.camera.setView({
    destination: Cartesian3.fromDegrees(8, 28, HOME_ALTITUDE_METERS),
  });

  return viewer;
}

/**
 * minimumZoomDistance only constrains the zoom *input handler* — it does not
 * apply to camera.flyTo/setView. This re-asserts the floor every frame so no
 * programmatic move (ours or a stray one) can ever descend past the precision
 * we actually have.
 */
export function enforceZoomFloor(viewer: Viewer): () => void {
  return viewer.scene.preRender.addEventListener(() => {
    const { camera } = viewer;
    const carto = Cartographic.fromCartesian(camera.positionWC);
    if (process.env.NODE_ENV !== "production" && carto) {
      // Probe for scripts/verify.mjs, which asserts the floor actually holds.
      (
        window as unknown as { __globeCameraHeight?: number }
      ).__globeCameraHeight = carto.height;
    }
    if (!carto || carto.height >= MIN_ZOOM_METERS) return;
    camera.setView({
      destination: Cartesian3.fromDegrees(
        CesiumMath.toDegrees(carto.longitude),
        CesiumMath.toDegrees(carto.latitude),
        MIN_ZOOM_METERS,
      ),
    });
  });
}

/**
 * Draws the landmasses from Natural Earth 1:110m vector data.
 *
 * Getting this to render reliably took some doing, so the reasoning is worth
 * recording:
 *
 *  - A flat polygon at height 0 is coplanar with the globe surface, loses the
 *    depth test, and its fill silently never draws.
 *  - Raising it to a fixed height doesn't help on its own: a non-extruded
 *    polygon is a single-sided surface, so whether the fill survives backface
 *    culling depends on the winding of each GeoJSON ring.
 *  - `clampToGround` renders correctly but routes all 177 polygons through
 *    `GroundPrimitive`, which built asynchronously and left continents visibly
 *    patchy on slower renderers.
 *
 * Extruding between two heights sidesteps all three: the result is a closed
 * solid with a top, sides and bottom, so it always has a front face to show,
 * never fights the globe surface, and stays on the plain primitive path. The
 * slab is invisible as relief at globe scale but gives continents a pleasing
 * edge when zoomed in.
 *
 * One more trap: the loader hard-codes `ArcType.RHUMB`, which fails to
 * triangulate these extruded polygons — the outlines draw but the fill silently
 * does not. GEODESIC is required.
 */

export async function loadCountries(viewer: Viewer): Promise<void> {
  const land = Color.fromCssColorString(GLOBE_THEME.land);

  const dataSource = await GeoJsonDataSource.load("/geo/countries.geojson", {
    fill: land,
    stroke: Color.fromCssColorString(GLOBE_THEME.landStroke),
    strokeWidth: 1,
    clampToGround: false,
  });
  // The fetch above is slow enough that a remount can destroy the viewer while
  // it's in flight.
  if (viewer.isDestroyed()) return;
  dataSource.name = "countries";

  const fill = new ColorMaterialProperty(land);
  const outlineColor = new ConstantProperty(
    Color.fromCssColorString(GLOBE_THEME.landStroke).withAlpha(0.9),
  );
  const arcType = new ConstantProperty(ArcType.GEODESIC);
  const top = new ConstantProperty(LAND_TOP_METERS);
  const bottom = new ConstantProperty(0);
  const yes = new ConstantProperty(true);

  const entities = dataSource.entities;
  // Batch: assigning per-entity without this fires a definitionChanged storm.
  entities.suspendEvents();
  for (const entity of entities.values) {
    if (!entity.polygon) continue;
    entity.polygon.material = fill;
    entity.polygon.arcType = arcType;
    entity.polygon.height = top;
    entity.polygon.extrudedHeight = bottom;
    entity.polygon.outline = yes;
    entity.polygon.outlineColor = outlineColor;
  }
  entities.resumeEvents();

  await viewer.dataSources.add(dataSource);
  viewer.scene.requestRender();
}

/**
 * A faint latitude/longitude grid. Drawn as plain polylines above the land
 * slab — parallels are built from densely sampled points with `ArcType.NONE`
 * because a geodesic between two points at the same latitude cuts a great
 * circle rather than following the parallel.
 */
export function loadGraticule(viewer: Viewer): CustomDataSource {
  const source = new CustomDataSource("graticule");
  const material = new ColorMaterialProperty(
    Color.fromCssColorString(GLOBE_THEME.graticule).withAlpha(0.28),
  );
  const height = LAND_TOP_METERS + 1_000;
  const step = GRATICULE_STEP_DEGREES;

  const add = (coordinates: number[]) => {
    source.entities.add({
      polyline: {
        positions: Cartesian3.fromDegreesArrayHeights(coordinates),
        width: 1,
        material,
        arcType: ArcType.NONE,
      },
    });
  };

  source.entities.suspendEvents();

  // Meridians, pole to pole.
  for (let lon = -180; lon < 180; lon += step) {
    const points: number[] = [];
    for (let lat = -90; lat <= 90; lat += 2) points.push(lon, lat, height);
    add(points);
  }

  // Parallels, skipping the poles where they collapse to a point.
  for (let lat = -60; lat <= 60; lat += step) {
    const points: number[] = [];
    for (let lon = -180; lon <= 180; lon += 2) points.push(lon, lat, height);
    add(points);
  }

  source.entities.resumeEvents();
  viewer.dataSources.add(source);
  viewer.scene.requestRender();
  return source;
}

type CityLabel = { n: string; lat: number; lon: number; p: number };

/**
 * Distance at which a city's label appears, scaled by population — big cities
 * carry from far out, small ones only once you're close. Without this the
 * labels either clutter the whole globe or none show at all.
 */
function labelRange(population: number): number {
  if (population > 5_000_000) return 7_000_000;
  if (population > 1_500_000) return 3_000_000;
  if (population > 500_000) return 1_400_000;
  return 700_000;
}

/**
 * City labels, shown only when zoomed in. At the 200km floor the globe is
 * otherwise a featureless plane with no way to tell where you are.
 */
export async function loadCityLabels(viewer: Viewer): Promise<void> {
  const response = await fetch("/geo/city-labels.json");
  if (!response.ok || viewer.isDestroyed()) return;
  const cities = (await response.json()) as CityLabel[];
  if (viewer.isDestroyed()) return;

  const source = new CustomDataSource("city-labels");
  const fillColor = Color.fromCssColorString("#c3cee8");
  const outlineColor = Color.fromCssColorString(GLOBE_THEME.space);
  const dotColor = Color.fromCssColorString("#8ea3d6");

  source.entities.suspendEvents();
  for (const city of cities) {
    const range = labelRange(city.p);
    const condition = new DistanceDisplayCondition(0, range);
    source.entities.add({
      // Just below the marker layer so friend pins always win.
      position: Cartesian3.fromDegrees(
        city.lon,
        city.lat,
        MARKER_HEIGHT_METERS - 2_000,
      ),
      point: {
        pixelSize: 3,
        color: dotColor,
        distanceDisplayCondition: condition,
      },
      label: {
        text: city.n,
        font: "500 12px system-ui, sans-serif",
        fillColor,
        outlineColor,
        outlineWidth: 3,
        style: LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cartesian2(0, -12),
        verticalOrigin: VerticalOrigin.BOTTOM,
        distanceDisplayCondition: condition,
        translucencyByDistance: new NearFarScalar(range * 0.55, 1, range, 0),
      },
    });
  }
  source.entities.resumeEvents();

  await viewer.dataSources.add(source);
  viewer.scene.requestRender();
}
