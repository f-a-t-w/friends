"use client";

import {
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  type CustomDataSource,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  type Viewer,
} from "cesium";
import { useCallback, useEffect, useRef, useState } from "react";
import { FOCUS_ALTITUDE_METERS, MIN_ZOOM_METERS } from "@/lib/globe-theme";
import type { FriendMarker } from "@/lib/locations";
import {
  createViewer,
  enforceZoomFloor,
  loadCityLabels,
  loadCountries,
  loadGraticule,
} from "./create-viewer";
import { MarkerCard } from "./marker-card";
import {
  createMarkerLayer,
  entityMarkerId,
  projectToScreen,
  syncMarkers,
  updateMarkerVisibility,
} from "./marker-layer";
import "cesium/Source/Widgets/widgets.css";

export type GlobeHandle = {
  focusOn: (lon: number, lat: number) => void;
};

type Props = {
  markers: FriendMarker[];
  /** Enables click-to-drop-a-pin, used by the location picker. */
  pickMode?: boolean;
  onPick?: (coords: { lat: number; lon: number }) => void;
  /** Rendered as a distinct pin — the signed-in user's own position. */
  pin?: { lat: number; lon: number } | null;
  focusUserId?: string | null;
  onReady?: (handle: GlobeHandle) => void;
  className?: string;
};

export function Globe({
  markers,
  pickMode = false,
  onPick,
  pin,
  focusUserId,
  onReady,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const sourceRef = useRef<CustomDataSource | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);

  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Read inside the render loop, which must not re-subscribe every render.
  const markersRef = useRef(markers);
  markersRef.current = markers;
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;
  const pinPosRef = useRef(pin);
  pinPosRef.current = pin;
  const pickRef = useRef({ pickMode, onPick });
  pickRef.current = { pickMode, onPick };

  // --- Viewer lifecycle. Deliberately runs once: Cesium owns a WebGL context
  // and rebuilding it on prop changes would be ruinous.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const teardown: Array<() => void> = [];

    // React's dev-mode double effect mounts, unmounts and remounts. Every await
    // below is a point where the cleanup may already have destroyed the viewer,
    // so each one is re-checked — using a destroyed Viewer throws on property
    // access rather than failing gracefully.
    const alive = (viewer: Viewer) => !disposed && !viewer.isDestroyed();

    (async () => {
      const viewer = createViewer(container);
      if (disposed) {
        viewer.destroy();
        return;
      }
      viewerRef.current = viewer;
      teardown.push(enforceZoomFloor(viewer));

      const source = await createMarkerLayer(viewer);
      if (!alive(viewer)) return;
      sourceRef.current = source;
      teardown.push(
        viewer.scene.preRender.addEventListener(() =>
          updateMarkerVisibility(viewer, source),
        ),
      );

      loadGraticule(viewer);

      await loadCountries(viewer);
      if (!alive(viewer)) return;
      // Markers can show as soon as the land is drawn; labels are secondary
      // detail and shouldn't hold up the first paint.
      setReady(true);

      await loadCityLabels(viewer);
    })();

    return () => {
      disposed = true;
      for (const fn of teardown) fn();
      const current = viewerRef.current;
      viewerRef.current = null;
      sourceRef.current = null;
      if (current && !current.isDestroyed()) current.destroy();
    };
  }, []);

  // --- Marker reconciliation.
  useEffect(() => {
    const viewer = viewerRef.current;
    const source = sourceRef.current;
    if (!ready || !viewer || !source) return;
    syncMarkers(source, markers, selectedId);
    viewer.scene.requestRender();
  }, [ready, markers, selectedId]);

  // --- Click handling: marker selection, or dropping a pin in pick mode.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;

    const handler = new ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction((event: { position: unknown }) => {
      const position = event.position as Parameters<
        typeof viewer.scene.pick
      >[0];
      const { pickMode: picking, onPick: pick } = pickRef.current;

      if (!picking) {
        const picked = viewer.scene.pick(position);
        const id = entityMarkerId(picked);
        setSelectedId(id);
        viewer.scene.requestRender();
        return;
      }

      const cartesian = viewer.camera.pickEllipsoid(
        position,
        viewer.scene.ellipsoid,
      );
      if (!cartesian) return;
      const carto = Cartographic.fromCartesian(cartesian);
      pick?.({
        lat: CesiumMath.toDegrees(carto.latitude),
        lon: CesiumMath.toDegrees(carto.longitude),
      });
    }, ScreenSpaceEventType.LEFT_CLICK);

    return () => handler.destroy();
  }, [ready]);

  // --- DOM overlay positioning. Runs in postRender so the card matches the
  // frame just drawn; with requestRenderMode this costs nothing while idle.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;

    const place = (
      element: HTMLElement | null,
      point: { lat: number; lon: number } | null | undefined,
      offset: string,
    ) => {
      if (!element) return;
      if (!point) {
        element.style.visibility = "hidden";
        return;
      }
      const screen = projectToScreen(viewer, point.lon, point.lat);
      if (!screen) {
        element.style.visibility = "hidden";
        return;
      }
      element.style.visibility = "visible";
      element.style.transform = `translate3d(${Math.round(screen.x)}px, ${Math.round(screen.y)}px, 0) ${offset}`;
    };

    return viewer.scene.postRender.addEventListener(() => {
      const selected = selectedRef.current
        ? markersRef.current.find((m) => m.id === selectedRef.current)
        : null;
      place(
        cardRef.current,
        selected ?? null,
        "translate(-50%, calc(-100% - 58px))",
      );
      place(pinRef.current, pinPosRef.current, "translate(-50%, -100%)");
    });
  }, [ready]);

  // --- Imperative focus, exposed to the page (used by "show on map").
  const focusOn = useCallback((lon: number, lat: number) => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(
        lon,
        lat,
        // Clamp our own flights too — minimumZoomDistance does not cover flyTo.
        Math.max(FOCUS_ALTITUDE_METERS, MIN_ZOOM_METERS),
      ),
      duration: 1.4,
    });
  }, []);

  useEffect(() => {
    if (ready) onReady?.({ focusOn });
  }, [ready, onReady, focusOn]);

  useEffect(() => {
    if (!ready || !focusUserId) return;
    const marker = markers.find((m) => m.id === focusUserId);
    if (!marker) return;
    setSelectedId(marker.id);
    focusOn(marker.lon, marker.lat);
  }, [ready, focusUserId, markers, focusOn]);

  const selected = selectedId
    ? markers.find((m) => m.id === selectedId)
    : undefined;

  return (
    <div className={className}>
      {/* Halo behind the transparent canvas — a soft rim of light around the
          globe that a real atmosphere shell can't provide here (it renders over
          the country polygons and hides them). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle 460px at 50% 50%, rgba(91,140,255,0.30) 52%, rgba(91,140,255,0.14) 64%, rgba(91,140,255,0.05) 78%, transparent 100%)",
        }}
      />

      <div
        ref={containerRef}
        className="relative size-full"
        style={{ cursor: pickMode ? "crosshair" : undefined }}
      />

      {!ready && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <p className="text-[13px] text-faint">Loading the globe…</p>
        </div>
      )}

      {/* Own-position pin, positioned imperatively each frame. */}
      <div
        ref={pinRef}
        className="pointer-events-none absolute left-0 top-0 z-10"
        style={{ visibility: "hidden" }}
      >
        <OwnPin />
      </div>

      {/* Selected friend's card. Kept mounted so the transform is stable. */}
      <div
        ref={cardRef}
        className="absolute left-0 top-0 z-20"
        style={{ visibility: selected ? undefined : "hidden" }}
      >
        {selected && (
          <MarkerCard marker={selected} onClose={() => setSelectedId(null)} />
        )}
      </div>
    </div>
  );
}

function OwnPin() {
  return (
    <span className="relative flex size-4 items-center justify-center">
      <span className="absolute size-4 animate-ping rounded-full bg-accent/60" />
      <span className="relative size-3 rounded-full border-2 border-white bg-accent shadow-[0_0_12px_rgba(91,140,255,0.9)]" />
    </span>
  );
}
