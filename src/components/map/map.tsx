"use client";

import {
  type GeoJSONSource,
  LngLat,
  type MapLayerMouseEvent,
  Map as MapLibre,
  type MapMouseEvent,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FriendMarker } from "@/lib/locations";
import { mapStyle, usingConfiguredOsmStyle } from "./map-style";
import { FOCUS_ZOOM, HOME_VIEW, MAP_THEME } from "./map-theme";
import { markerCanvas } from "./marker-canvas";
import { MarkerCard } from "./marker-card";
import { privacyMaxZoom } from "./privacy-zoom";

// Turbopack cannot infer MapLibre's worker URL from its package-level
// import.meta.url. Serve the module and its shared dependency locally instead.
setWorkerUrl("/map/maplibre-gl-worker.mjs");

const FRIENDS_SOURCE = "friends";
const OWN_POSITION_SOURCE = "own-position";
const CLUSTERS_LAYER = "friend-clusters";
const CLUSTER_LABEL_LAYER = "friend-cluster-label";
const FRIENDS_LAYER = "friend-markers";
const OWN_POSITION_LAYER = "own-position";

export type MapHandle = {
  focusOn: (lon: number, lat: number) => void;
};

type Props = {
  markers: FriendMarker[];
  /** Enables click-to-drop-a-pin, used by the location picker. */
  pickMode?: boolean;
  onPickAction?: (coords: { lat: number; lon: number }) => void;
  /** The signed-in user's already-fuzzed location. */
  pin?: { lat: number; lon: number } | null;
  focusUserId?: string | null;
  onReadyAction?: (handle: MapHandle) => void;
  className?: string;
};

type PopupMount = { popup: Popup; root: Root };

function markerImageId(marker: FriendMarker, selected: boolean): string {
  return `friend-${marker.id}${selected ? "-selected" : ""}`;
}

function friendsGeoJson(markers: FriendMarker[], selectedId: string | null) {
  return {
    type: "FeatureCollection" as const,
    features: markers.map((marker) => ({
      type: "Feature" as const,
      properties: {
        id: marker.id,
        icon: markerImageId(marker, marker.id === selectedId),
      },
      geometry: {
        type: "Point" as const,
        coordinates: [marker.lon, marker.lat],
      },
    })),
  };
}

function ownPositionGeoJson(pin: Props["pin"]) {
  return {
    type: "FeatureCollection" as const,
    features: pin
      ? [
          {
            type: "Feature" as const,
            properties: {},
            geometry: {
              type: "Point" as const,
              coordinates: [pin.lon, pin.lat],
            },
          },
        ]
      : [],
  };
}

function geoJsonSource(map: MapLibre, id: string): GeoJSONSource | null {
  const source = map.getSource(id);
  return source?.type === "geojson" ? (source as GeoJSONSource) : null;
}

function addOrUpdateImage(
  map: MapLibre,
  id: string,
  marker: FriendMarker,
  selected: boolean,
) {
  const canvas = markerCanvas(marker.avatarSeed, marker.displayName, {
    selected,
  });
  const context = canvas.getContext("2d");
  if (!context) return;

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const options = { pixelRatio: Math.min(globalThis.devicePixelRatio || 1, 2) };
  if (map.hasImage(id)) map.updateImage(id, image);
  else map.addImage(id, image, options);
}

function syncMarkerImages(map: MapLibre, markers: FriendMarker[]) {
  for (const marker of markers) {
    addOrUpdateImage(map, markerImageId(marker, false), marker, false);
    addOrUpdateImage(map, markerImageId(marker, true), marker, true);
  }
}

function addMapLayers(map: MapLibre) {
  map.addSource(FRIENDS_SOURCE, {
    type: "geojson",
    data: friendsGeoJson([], null),
    cluster: true,
    clusterRadius: 38,
    clusterMinPoints: 3,
    clusterMaxZoom: 10,
  });
  map.addSource(OWN_POSITION_SOURCE, {
    type: "geojson",
    data: ownPositionGeoJson(null),
  });

  map.addLayer({
    id: CLUSTERS_LAYER,
    type: "circle",
    source: FRIENDS_SOURCE,
    filter: ["has", "point_count"],
    paint: {
      "circle-color": "#0b1020",
      "circle-radius": ["step", ["get", "point_count"], 18, 10, 22, 50, 27],
      "circle-stroke-color": MAP_THEME.accent,
      "circle-stroke-width": 2,
      "circle-opacity": 0.96,
    },
  });
  map.addLayer({
    id: CLUSTER_LABEL_LAYER,
    type: "symbol",
    source: FRIENDS_SOURCE,
    filter: ["has", "point_count"],
    layout: {
      "text-field": ["get", "point_count_abbreviated"],
      "text-size": 12,
      "text-font": ["Open Sans Semibold", "Arial Unicode MS Bold"],
    },
    paint: { "text-color": MAP_THEME.foreground },
  });
  map.addLayer({
    id: FRIENDS_LAYER,
    type: "symbol",
    source: FRIENDS_SOURCE,
    filter: ["!", ["has", "point_count"]],
    layout: {
      "icon-image": ["get", "icon"],
      "icon-size": 0.35,
      "icon-anchor": "bottom",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });
  map.addLayer({
    id: OWN_POSITION_LAYER,
    type: "circle",
    source: OWN_POSITION_SOURCE,
    paint: {
      "circle-radius": 7,
      "circle-color": MAP_THEME.accent,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
      "circle-blur": 0.08,
    },
  });
}

export function FriendsMap({
  markers,
  pickMode = false,
  onPickAction,
  pin,
  focusUserId,
  onReadyAction,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const popupRef = useRef<PopupMount | null>(null);
  const markersRef = useRef(markers);
  const pickRef = useRef({ pickMode, onPickAction });
  const onReadyRef = useRef(onReadyAction);
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  markersRef.current = markers;
  pickRef.current = { pickMode, onPickAction };
  onReadyRef.current = onReadyAction;

  const focusOn = useCallback((lon: number, lat: number) => {
    const map = mapRef.current;
    if (!map) return;
    const maxZoom = privacyMaxZoom(
      lat,
      map.getContainer().clientWidth,
      map.getContainer().clientHeight,
    );
    map.flyTo({
      center: new LngLat(lon, lat),
      zoom: Math.min(FOCUS_ZOOM, maxZoom),
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : 1_400,
      essential: false,
    });
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new MapLibre({
      container,
      style: mapStyle(),
      center: HOME_VIEW.center,
      zoom: HOME_VIEW.zoom,
      minZoom: 1,
      maxZoom: 9,
      // Avoid duplicate markers when panning across the antimeridian.
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    const refreshPrivacyLimit = () => {
      const nextMaxZoom = privacyMaxZoom(
        map.getCenter().lat,
        container.clientWidth,
        container.clientHeight,
      );
      if (Math.abs(map.getMaxZoom() - nextMaxZoom) > 0.01) {
        map.setMaxZoom(nextMaxZoom);
      }
      if (map.getZoom() > nextMaxZoom) map.zoomTo(nextMaxZoom, { duration: 0 });
      if (process.env.NODE_ENV !== "production") {
        (
          window as Window & {
            __friendsMapPrivacy?: { zoom: number; maxZoom: number };
          }
        ).__friendsMapPrivacy = { zoom: map.getZoom(), maxZoom: nextMaxZoom };
      }
    };

    const closePopup = () => {
      popupRef.current?.popup.remove();
    };

    const openMarkerCard = (marker: FriendMarker) => {
      closePopup();
      const host = document.createElement("div");
      const root = createRoot(host);
      const popup = new Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 28,
        className: "friends-marker-popup",
      })
        .setLngLat([marker.lon, marker.lat])
        .setDOMContent(host)
        .addTo(map);
      popupRef.current = { popup, root };
      popup.on("close", () => {
        if (popupRef.current?.popup === popup) popupRef.current = null;
        root.unmount();
        setSelectedId(null);
      });
      root.render(
        <MarkerCard
          marker={marker}
          onClose={() => {
            popup.remove();
          }}
        />,
      );
    };

    const onLoad = () => {
      // Enforce the product's globe presentation even when a hosted OSM style
      // omits its own projection declaration.
      map.setProjection({ type: "globe" });
      if (process.env.NODE_ENV !== "production") {
        (
          window as Window & { __friendsMapProjection?: string }
        ).__friendsMapProjection = String(map.getProjection()?.type ?? "");
      }
      addMapLayers(map);
      syncMarkerImages(map, markersRef.current);
      void geoJsonSource(map, FRIENDS_SOURCE)?.setData(
        friendsGeoJson(markersRef.current, null),
      );
      refreshPrivacyLimit();
      setReady(true);
      onReadyRef.current?.({ focusOn });
    };
    const onClusterClick = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      const clusterId = feature?.properties?.cluster_id;
      if (feature?.geometry.type !== "Point" || typeof clusterId !== "number") {
        return;
      }
      const source = geoJsonSource(map, FRIENDS_SOURCE);
      if (!source) return;
      const [lon, lat] = feature.geometry.coordinates;
      void source.getClusterExpansionZoom(clusterId).then((zoom) => {
        const cappedZoom = Math.min(
          zoom,
          privacyMaxZoom(lat, container.clientWidth, container.clientHeight),
        );
        map.easeTo({ center: [lon, lat], zoom: cappedZoom, duration: 500 });
      });
    };
    const onMarkerClick = (event: MapLayerMouseEvent) => {
      if (pickRef.current.pickMode) return;
      const id = event.features?.[0]?.properties?.id;
      if (typeof id !== "string") return;
      const marker = markersRef.current.find((item) => item.id === id);
      if (!marker) return;
      setSelectedId(id);
      openMarkerCard(marker);
    };
    const onMapClick = (event: MapMouseEvent) => {
      if (!pickRef.current.pickMode) return;
      pickRef.current.onPickAction?.({
        lat: event.lngLat.lat,
        lon: event.lngLat.lng,
      });
    };
    const pointer = () => {
      map.getCanvas().style.cursor = pickRef.current.pickMode
        ? "crosshair"
        : "";
    };

    map.on("load", onLoad);
    map.on("move", refreshPrivacyLimit);
    map.on("resize", refreshPrivacyLimit);
    map.on("click", CLUSTERS_LAYER, onClusterClick);
    map.on("click", FRIENDS_LAYER, onMarkerClick);
    map.on("click", onMapClick);
    map.on("mouseenter", FRIENDS_LAYER, pointer);
    map.on("mouseleave", FRIENDS_LAYER, pointer);

    return () => {
      map.off("load", onLoad);
      map.off("move", refreshPrivacyLimit);
      map.off("resize", refreshPrivacyLimit);
      map.off("click", CLUSTERS_LAYER, onClusterClick);
      map.off("click", FRIENDS_LAYER, onMarkerClick);
      map.off("click", onMapClick);
      map.off("mouseenter", FRIENDS_LAYER, pointer);
      map.off("mouseleave", FRIENDS_LAYER, pointer);
      closePopup();
      map.remove();
      mapRef.current = null;
    };
  }, [focusOn]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    syncMarkerImages(map, markers);
    void geoJsonSource(map, FRIENDS_SOURCE)?.setData(
      friendsGeoJson(markers, selectedId),
    );
    if (selectedId && !markers.some((marker) => marker.id === selectedId)) {
      popupRef.current?.popup.remove();
      setSelectedId(null);
    }
  }, [markers, ready, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    void geoJsonSource(map, OWN_POSITION_SOURCE)?.setData(
      ownPositionGeoJson(pin),
    );
  }, [pin, ready]);

  useEffect(() => {
    if (!ready || !focusUserId) return;
    const marker = markers.find((item) => item.id === focusUserId);
    if (!marker) return;
    setSelectedId(marker.id);
    focusOn(marker.lon, marker.lat);
  }, [focusOn, focusUserId, markers, ready]);

  return (
    <div className={className}>
      <section
        ref={containerRef}
        className="size-full"
        aria-label={pickMode ? "Choose an approximate location" : "Friends map"}
      />
      {!ready && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <p className="text-[13px] text-faint">Loading the map…</p>
        </div>
      )}
      {!usingConfiguredOsmStyle && (
        <p className="pointer-events-none absolute bottom-2 right-2 z-10 rounded bg-background/75 px-2 py-1 text-[10px] text-faint backdrop-blur">
          Offline atlas · configure an OSM map style for production
        </p>
      )}
    </div>
  );
}
