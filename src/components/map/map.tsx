"use client";

import {
  type ExpressionSpecification,
  type GeoJSONSource,
  type LayerSpecification,
  LngLat,
  type MapGeoJSONFeature,
  Map as MapLibre,
  type MapMouseEvent,
  NavigationControl,
  Point,
  Popup,
  prewarm,
  type StyleSpecification,
  type SymbolLayerSpecification,
  setWorkerUrl,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FriendMarker } from "@/lib/locations";
import { countryShapeName } from "./country-names";
import {
  FALLBACK_DETAIL,
  MAP_FONT,
  mapStyle,
  usingConfiguredOsmStyle,
} from "./map-style";
import {
  FOCUS_ZOOM,
  HOME_ZOOM,
  MAP_THEME,
  WORLD_CENTER,
  worldZoom,
} from "./map-theme";
import {
  clusterImage,
  MARKER_FONT,
  MARKER_PIXEL_RATIO,
  markerImage,
} from "./marker-canvas";
import { MarkerCard, NearbyCard } from "./marker-card";
import { privacyMaxZoom } from "./privacy-zoom";
import { MAP_WORKER_URL } from "./worker-url";

// Turbopack cannot infer MapLibre's worker URL from its package-level
// import.meta.url. Serve the module and its shared dependency locally instead.
setWorkerUrl(MAP_WORKER_URL);
// Boot the worker while React is still mounting the map.
if (typeof window !== "undefined") prewarm();

const FRIENDS_SOURCE = "friends";
const SELECTED_SOURCE = "selected-friend";
const OWN_POSITION_SOURCE = "own-position";
const CLUSTERS_LAYER = "friend-clusters";
const FRIENDS_LAYER = "friend-markers";
const AREA_LAYER = "selected-area";
const SELECTED_LAYER = "selected-friend";
const OWN_POSITION_LAYER = "own-position";
/** Everything that reacts to a click. */
const CLICKABLE_LAYERS = [
  CLUSTERS_LAYER,
  FRIENDS_LAYER,
  SELECTED_LAYER,
  OWN_POSITION_LAYER,
];

export type MapHandle = {
  /**
   * Moves to a friend's area and opens their card. `coveredLeft` is how much of
   * the map a panel hides, so they end up in the middle of what's left.
   */
  showFriend: (id: string, coveredLeft?: number) => void;
  /**
   * Calls back now and whenever the view changes, with a test for whether a
   * point in the window is on the globe rather than the sky around it.
   */
  watchView: (
    onChange: (isOnGlobe: (x: number, y: number) => boolean) => void,
  ) => () => void;
};

/** How the signed-in person's own marker looks. */
export type OwnMarker = {
  name: string;
  avatarSeed: string;
  avatarIcon: string | null;
};

type Props = {
  markers: FriendMarker[];
  /** Enables click-to-drop-a-pin, used by the location picker. */
  pickMode?: boolean;
  onPickAction?: (coords: { lat: number; lon: number }) => void;
  /** The signed-in user's already-fuzzed location. */
  pin?: { lat: number; lon: number } | null;
  me: OwnMarker;
  onReadyAction?: (handle: MapHandle) => void;
  /** "Message" was pressed on a friend's card. */
  onMessageAction?: (username: string) => void;
  /** The person's own marker was pressed. */
  onOwnMarkerAction?: () => void;
  className?: string;
};

type PopupMount = { popup: Popup; root: Root };

/** Everything the picture depends on, so a changed avatar gets a new image. */
function markerImageId(seed: string, name: string, icon: string | null) {
  return JSON.stringify([seed, name, icon]);
}

function friendFeature(marker: FriendMarker): GeoJSON.Feature<GeoJSON.Point> {
  return {
    type: "Feature",
    properties: {
      id: marker.id,
      name: marker.displayName.split(/\s+/)[0],
      icon: markerImageId(
        marker.avatarSeed,
        marker.displayName,
        marker.avatarIcon,
      ),
    },
    geometry: { type: "Point", coordinates: [marker.lon, marker.lat] },
  };
}

function collection(
  features: GeoJSON.Feature<GeoJSON.Point>[],
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return { type: "FeatureCollection", features };
}

const COUNTRIES_LAYER = "countries-fill";

/** Tints every country a friend is in, going by the place on their card. */
function countriesColor(
  markers: FriendMarker[],
): ExpressionSpecification | string {
  const names = new Set(
    markers.flatMap(({ label }) => (label ? [countryShapeName(label)] : [])),
  );
  // An empty list isn't a valid match.
  if (names.size === 0) return MAP_THEME.land;
  return [
    "match",
    ["get", "name"],
    [...names].sort(),
    MAP_THEME.landWithFriends,
    MAP_THEME.land,
  ];
}

/** The selected friend has a source of their own, so no cluster hides them. */
function friendsGeoJson(markers: FriendMarker[], selectedId: string | null) {
  return collection(
    markers.filter((marker) => marker.id !== selectedId).map(friendFeature),
  );
}

function selectedGeoJson(markers: FriendMarker[], selectedId: string | null) {
  return collection(
    markers.filter((marker) => marker.id === selectedId).map(friendFeature),
  );
}

function ownPositionGeoJson(pin: Props["pin"], me: OwnMarker) {
  if (!pin) return collection([]);
  return collection([
    {
      type: "Feature",
      properties: {
        name: "You",
        icon: markerImageId(me.avatarSeed, me.name, me.avatarIcon),
      },
      geometry: { type: "Point", coordinates: [pin.lon, pin.lat] },
    },
  ]);
}

function geoJsonSource(map: MapLibre, id: string): GeoJSONSource | null {
  const source = map.getSource(id);
  return source?.type === "geojson" ? (source as GeoJSONSource) : null;
}

const CLUSTER_IMAGE_PREFIX = "cluster:";

function paintImage(id: string): ImageData | null {
  if (id.startsWith(CLUSTER_IMAGE_PREFIX)) {
    return clusterImage(id.slice(CLUSTER_IMAGE_PREFIX.length));
  }
  // A hosted style can ask for missing icons of its own.
  if (!id.startsWith("[")) return null;
  const [seed, name, icon] = JSON.parse(id);
  return markerImage(seed, name, icon);
}

/**
 * Paints a marker the first time MapLibre needs it. Most friends sit inside a
 * cluster, so painting them all up front is waste.
 */
function addMarkerImage(map: MapLibre, id: string) {
  const image = paintImage(id);
  if (image) map.addImage(id, image, { pixelRatio: MARKER_PIXEL_RATIO });
}

/** Initials painted before their font arrived are in a fallback; redo them. */
async function repaintWithFont(map: MapLibre, isCurrent: () => boolean) {
  if (document.fonts.check(MARKER_FONT)) return;
  await document.fonts.load(MARKER_FONT).catch(() => undefined);
  if (!isCurrent()) return;
  for (const id of map.listImages()) {
    const image = paintImage(id);
    if (image) map.updateImage(id, image);
  }
}

function peopleLayer(
  id: string,
  source: string,
  layout: SymbolLayerSpecification["layout"] = {},
): SymbolLayerSpecification {
  return {
    id,
    type: "symbol",
    source,
    layout: {
      "icon-image": ["get", "icon"],
      "icon-size": 0.9,
      "icon-anchor": "bottom",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "text-field": ["get", "name"],
      "text-font": MAP_FONT,
      "text-size": 14,
      "text-anchor": "top",
      "text-offset": [0, 0.1],
      // Names give way when it gets crowded. The markers never do.
      "text-optional": true,
      ...layout,
    },
    paint: {
      "text-color": MAP_THEME.person,
      "text-halo-color": MAP_THEME.halo,
      "text-halo-width": 2,
    },
  };
}

const PEOPLE_LAYERS: LayerSpecification[] = [
  {
    // The marker comes to a point, but the place behind it is only known to
    // about 25km. Close in, this circle covers that distance on the ground;
    // further out it stays large enough to be seen around the marker.
    id: AREA_LAYER,
    type: "circle",
    source: SELECTED_SOURCE,
    paint: {
      "circle-radius": [
        "interpolate",
        ["exponential", 2],
        ["zoom"],
        6.7,
        52,
        9,
        256,
      ],
      "circle-color": MAP_THEME.area,
      "circle-opacity": 0.35,
    },
  },
  {
    ...peopleLayer(CLUSTERS_LAYER, FRIENDS_SOURCE, {
      "icon-image": [
        "concat",
        CLUSTER_IMAGE_PREFIX,
        ["get", "point_count_abbreviated"],
      ],
      "text-field": "",
    }),
    filter: ["has", "point_count"],
  },
  {
    ...peopleLayer(FRIENDS_LAYER, FRIENDS_SOURCE),
    filter: ["!", ["has", "point_count"]],
  },
  peopleLayer(OWN_POSITION_LAYER, OWN_POSITION_SOURCE),
  peopleLayer(SELECTED_LAYER, SELECTED_SOURCE, {
    "icon-size": 1.15,
    "text-size": 15,
  }),
];

/**
 * Puts the people on top of a base style before the map starts on it, instead
 * of adding them once the base has finished loading. Their sources come first
 * because the worker takes them in order and they are by far the smallest.
 */
function withPeople(
  style: StyleSpecification,
  markers: FriendMarker[],
  pin: Props["pin"],
  me: OwnMarker,
): StyleSpecification {
  return {
    ...style,
    // Enforce the product's globe presentation even when a hosted OSM style
    // omits its own projection declaration.
    projection: { type: "globe" },
    sources: {
      [FRIENDS_SOURCE]: {
        type: "geojson",
        data: friendsGeoJson(markers, null),
        cluster: true,
        clusterRadius: 38,
        clusterMinPoints: 3,
        clusterMaxZoom: 10,
      },
      [SELECTED_SOURCE]: { type: "geojson", data: collection([]) },
      [OWN_POSITION_SOURCE]: {
        type: "geojson",
        data: ownPositionGeoJson(pin, me),
      },
      ...style.sources,
    },
    layers: [
      ...style.layers.map((layer) =>
        // Only the offline atlas has country shapes to tint.
        !usingConfiguredOsmStyle &&
        layer.id === COUNTRIES_LAYER &&
        layer.type === "fill"
          ? {
              ...layer,
              paint: { ...layer.paint, "fill-color": countriesColor(markers) },
            }
          : layer,
      ),
      ...PEOPLE_LAYERS,
    ],
  };
}

export function FriendsMap({
  markers,
  pickMode = false,
  onPickAction,
  pin,
  me,
  onReadyAction,
  onMessageAction,
  onOwnMarkerAction,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const popupRef = useRef<PopupMount | null>(null);
  const markersRef = useRef(markers);
  const pinRef = useRef(pin);
  const pickRef = useRef({ pickMode, onPickAction });
  const onReadyRef = useRef(onReadyAction);
  const onMessageRef = useRef(onMessageAction);
  const onOwnMarkerRef = useRef(onOwnMarkerAction);
  const meRef = useRef(me);
  /** What the map currently shows, to skip redundant source reloads. */
  const shownRef = useRef<{
    markers: FriendMarker[];
    selectedId: string | null;
    pin: Props["pin"];
    me: OwnMarker;
  } | null>(null);
  /** The style is in place and accepts data; tiles may still be on their way. */
  const [ready, setReady] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  markersRef.current = markers;
  pinRef.current = pin;
  pickRef.current = { pickMode, onPickAction };
  onReadyRef.current = onReadyAction;
  onMessageRef.current = onMessageAction;
  onOwnMarkerRef.current = onOwnMarkerAction;
  meRef.current = me;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (process.env.NODE_ENV !== "production" && !usingConfiguredOsmStyle) {
      console.info(
        "Using the offline atlas. Set NEXT_PUBLIC_MAP_STYLE_URL to an OSM-derived style for production.",
      );
    }

    const base = mapStyle();
    const compose = (style: StyleSpecification) => {
      const shown = {
        markers: markersRef.current,
        pin: pinRef.current,
        me: meRef.current,
      };
      shownRef.current = { ...shown, selectedId: null };
      return withPeople(style, shown.markers, shown.pin, shown.me);
    };

    const home = pinRef.current;
    const map = new MapLibre({
      container,
      // MapLibre positions the camera differently unless it knows from the start
      // that this is a globe, so hand the style over here whenever we have it.
      style: typeof base === "string" ? undefined : compose(base),
      validateStyle: process.env.NODE_ENV !== "production",
      center: home ? [home.lon, home.lat] : WORLD_CENTER,
      zoom: home
        ? HOME_ZOOM
        : worldZoom(container.clientWidth, container.clientHeight),
      minZoom: 1,
      maxZoom: 9,
      // Avoid duplicate markers when panning across the antimeridian.
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    mapRef.current = map;
    map.setMissingStyleImageResolver((id) => addMarkerImage(map, id));
    if (typeof base === "string") {
      map.setStyle(base, {
        transformStyle: (_previous, style) => compose(style),
      });
    }
    map.addControl(
      new NavigationControl({ showCompass: false }),
      "bottom-right",
    );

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

    const reducedMotion = () =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const closePopup = () => {
      popupRef.current?.popup.remove();
    };

    const openPopup = (
      at: [number, number],
      selected: string | null,
      content: (close: () => void) => React.ReactNode,
    ) => {
      closePopup();
      const host = document.createElement("div");
      const root = createRoot(host);
      const popup = new Popup({
        closeButton: false,
        closeOnClick: false,
        maxWidth: "none",
        // Clear of the marker, which stands above its point.
        offset: {
          center: [0, 0],
          bottom: [0, -72],
          "bottom-left": [0, -72],
          "bottom-right": [0, -72],
          top: [0, 28],
          "top-left": [0, 28],
          "top-right": [0, 28],
          left: [60, -30],
          right: [-60, -30],
        },
      })
        .setLngLat(at)
        .setDOMContent(host)
        .addTo(map);
      popupRef.current = { popup, root };
      setSelectedId(selected);
      popup.on("close", () => {
        if (popupRef.current?.popup === popup) popupRef.current = null;
        // React may be rendering when a card is replaced; let it finish first.
        setTimeout(() => root.unmount());
        // Another friend may already have been picked.
        setSelectedId((current) => (current === selected ? null : current));
      });
      root.render(content(() => popup.remove()));
    };

    const openMarkerCard = (marker: FriendMarker) => {
      openPopup([marker.lon, marker.lat], marker.id, (close) => (
        <MarkerCard
          marker={marker}
          onClose={close}
          onMessage={() => {
            close();
            onMessageRef.current?.(marker.username);
          }}
        />
      ));
    };

    const showFriend = (id: string, coveredLeft = 0) => {
      const marker = markersRef.current.find((item) => item.id === id);
      if (!marker) return;
      const maxZoom = privacyMaxZoom(
        marker.lat,
        container.clientWidth,
        container.clientHeight,
      );
      openMarkerCard(marker);
      map.flyTo({
        center: new LngLat(marker.lon, marker.lat),
        zoom: Math.min(Math.max(map.getZoom(), FOCUS_ZOOM), maxZoom),
        offset: [coveredLeft / 2, 0],
        duration: reducedMotion() ? 0 : 1_400,
        essential: false,
      });
    };

    const watchView: MapHandle["watchView"] = (onChange) => {
      const isOnGlobe = (x: number, y: number) => {
        const { left, top } = container.getBoundingClientRect();
        const point = new Point(x - left, y - top);
        // A point in the sky becomes the nearest place on the globe's edge, so
        // it doesn't come back to where it was.
        return map.project(map.unproject(point)).dist(point) < 1;
      };
      const update = () => onChange(isOnGlobe);
      update();
      map.on("move", update);
      map.on("resize", update);
      return () => {
        map.off("move", update);
        map.off("resize", update);
      };
    };

    const onStyleLoad = () => {
      if (process.env.NODE_ENV !== "production") {
        (
          window as Window & { __friendsMapProjection?: string }
        ).__friendsMapProjection = String(map.getProjection()?.type ?? "");
      }
      refreshPrivacyLimit();
      setReady(true);
      onReadyRef.current?.({ showFriend, watchView });
      void repaintWithFont(map, () => mapRef.current === map);
    };
    const onLoad = () => setDrawn(true);
    const onFirstIdle = () => {
      if (usingConfiguredOsmStyle) return;
      for (const [id, url] of Object.entries(FALLBACK_DETAIL)) {
        void geoJsonSource(map, id)?.setData(url);
      }
    };
    const onClusterClick = async (feature: MapGeoJSONFeature) => {
      const clusterId = feature.properties.cluster_id;
      const source = geoJsonSource(map, FRIENDS_SOURCE);
      if (
        !source ||
        feature.geometry.type !== "Point" ||
        typeof clusterId !== "number"
      ) {
        return;
      }
      const [lon, lat] = feature.geometry.coordinates;
      const zoom = await source.getClusterExpansionZoom(clusterId);
      const maxZoom = privacyMaxZoom(
        lat,
        container.clientWidth,
        container.clientHeight,
      );
      if (zoom < maxZoom) {
        closePopup();
        map.easeTo({
          center: [lon, lat],
          // Landing exactly on the threshold can round to just below it, which
          // would leave the group closed.
          zoom: Math.min(zoom + 0.2, maxZoom),
          duration: reducedMotion() ? 0 : 500,
        });
        return;
      }
      // Too close together to separate without showing too small an area.
      const leaves = await source.getClusterLeaves(clusterId, 100, 0);
      const ids = new Set(leaves.map((leaf) => leaf.properties?.id));
      openPopup([lon, lat], null, (close) => (
        <NearbyCard
          markers={markersRef.current.filter((marker) => ids.has(marker.id))}
          onClose={close}
          onSelect={openMarkerCard}
        />
      ));
    };
    const onMapClick = (event: MapMouseEvent) => {
      if (pickRef.current.pickMode) {
        pickRef.current.onPickAction?.({
          lat: event.lngLat.lat,
          lon: event.lngLat.lng,
        });
        return;
      }
      const [feature] = map.queryRenderedFeatures(event.point, {
        layers: CLICKABLE_LAYERS,
      });
      if (!feature) {
        closePopup();
      } else if (feature.layer.id === CLUSTERS_LAYER) {
        void onClusterClick(feature).catch(() => {
          // The group changed while it was being read. Clicking again works.
        });
      } else if (feature.layer.id === OWN_POSITION_LAYER) {
        closePopup();
        onOwnMarkerRef.current?.();
      } else {
        const marker = markersRef.current.find(
          (item) => item.id === feature.properties.id,
        );
        if (marker) openMarkerCard(marker);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !popupRef.current) return;
      closePopup();
      map.getCanvas().focus({ preventScroll: true });
    };
    const onPointerEnter = () => {
      if (!pickRef.current.pickMode) map.getCanvas().style.cursor = "pointer";
    };
    const onPointerLeave = () => {
      if (!pickRef.current.pickMode) map.getCanvas().style.cursor = "";
    };

    map.once("style.load", onStyleLoad);
    map.once("load", onLoad);
    map.once("idle", onFirstIdle);
    map.on("move", refreshPrivacyLimit);
    map.on("resize", refreshPrivacyLimit);
    map.on("click", onMapClick);
    map.on("mouseenter", CLICKABLE_LAYERS, onPointerEnter);
    map.on("mouseleave", CLICKABLE_LAYERS, onPointerLeave);
    container.addEventListener("keydown", onKeyDown);

    return () => {
      map.off("style.load", onStyleLoad);
      map.off("load", onLoad);
      map.off("idle", onFirstIdle);
      map.off("move", refreshPrivacyLimit);
      map.off("resize", refreshPrivacyLimit);
      map.off("click", onMapClick);
      map.off("mouseenter", CLICKABLE_LAYERS, onPointerEnter);
      map.off("mouseleave", CLICKABLE_LAYERS, onPointerLeave);
      container.removeEventListener("keydown", onKeyDown);
      closePopup();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const shown = shownRef.current;
    if (
      shown &&
      (shown.markers !== markers || shown.selectedId !== selectedId)
    ) {
      if (shown.markers !== markers && !usingConfiguredOsmStyle) {
        map.setPaintProperty(
          COUNTRIES_LAYER,
          "fill-color",
          countriesColor(markers),
        );
      }
      shown.markers = markers;
      shown.selectedId = selectedId;
      void geoJsonSource(map, FRIENDS_SOURCE)?.setData(
        friendsGeoJson(markers, selectedId),
      );
      void geoJsonSource(map, SELECTED_SOURCE)?.setData(
        selectedGeoJson(markers, selectedId),
      );
    }
    if (selectedId && !markers.some((marker) => marker.id === selectedId)) {
      popupRef.current?.popup.remove();
      setSelectedId(null);
    }
  }, [markers, ready, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    const shown = shownRef.current;
    if (!ready || !map || !shown || (shown.pin === pin && shown.me === me)) {
      return;
    }
    shown.pin = pin;
    shown.me = me;
    void geoJsonSource(map, OWN_POSITION_SOURCE)?.setData(
      ownPositionGeoJson(pin, me),
    );
  }, [me, pin, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.getCanvas().style.cursor = pickMode ? "crosshair" : "";
    if (pickMode) popupRef.current?.popup.remove();
  }, [pickMode, ready]);

  return (
    <div className={className}>
      <section
        ref={containerRef}
        className="size-full"
        aria-label={pickMode ? "Choose an approximate location" : "Friends map"}
      />
      {!drawn && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <p className="rounded-lg bg-surface px-4 py-2 text-muted shadow-paper">
            Loading the map…
          </p>
        </div>
      )}
    </div>
  );
}
