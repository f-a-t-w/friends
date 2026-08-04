"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GlobeHandle } from "@/components/globe/globe";
import { GlobeCanvas } from "@/components/globe/globe-canvas";
import { Avatar } from "@/components/ui/avatar";
import type { FriendMarker } from "@/lib/locations";

const POLL_INTERVAL_MS = 30_000;

type Props = {
  initialMarkers: FriendMarker[];
  myLocation: { lat: number; lon: number } | null;
  hasFriends: boolean;
};

export function MapView({ initialMarkers, myLocation, hasFriends }: Props) {
  const [markers, setMarkers] = useState(initialMarkers);
  const [focusUserId, setFocusUserId] = useState<string | null>(null);
  const [rosterOpen, setRosterOpen] = useState(false);
  const globeRef = useRef<GlobeHandle | null>(null);

  const onReady = useCallback((handle: GlobeHandle) => {
    globeRef.current = handle;
  }, []);

  // Friends' positions change rarely, so a slow poll is plenty. Pauses while
  // the tab is hidden rather than burning requests in the background.
  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/friends/locations", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { markers: FriendMarker[] };
        if (!cancelled) setMarkers(data.markers);
      } catch {
        // Offline or a transient failure — keep showing the last known set.
      }
    }

    const timer = setInterval(refresh, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  function showOnMap(marker: FriendMarker) {
    setFocusUserId(marker.id);
    setRosterOpen(false);
    globeRef.current?.focusOn(marker.lon, marker.lat);
  }

  return (
    <div className="relative size-full">
      <GlobeCanvas
        markers={markers}
        pin={myLocation}
        focusUserId={focusUserId}
        onReady={onReady}
        className="absolute inset-0"
      />

      {/* Ambient vignette, keeps the UI legible over the globe. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(5,7,15,0.55) 100%)",
        }}
      />

      <FriendRoster
        markers={markers}
        open={rosterOpen}
        onToggle={() => setRosterOpen((v) => !v)}
        onSelect={showOnMap}
        hasFriends={hasFriends}
        locationSet={myLocation !== null}
      />
    </div>
  );
}

function FriendRoster({
  markers,
  open,
  onToggle,
  onSelect,
  hasFriends,
  locationSet,
}: {
  markers: FriendMarker[];
  open: boolean;
  onToggle: () => void;
  onSelect: (marker: FriendMarker) => void;
  hasFriends: boolean;
  locationSet: boolean;
}) {
  return (
    <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-30 flex flex-col items-start gap-2 sm:right-auto">
      {open && (
        <div className="pointer-events-auto max-h-[52vh] w-full overflow-y-auto rounded-xl border border-border bg-surface/90 p-1.5 backdrop-blur-xl sm:w-72">
          {markers.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13px] text-faint">
              {hasFriends
                ? "None of your friends are sharing a location yet."
                : "Add a few friends and they'll show up here."}
            </p>
          ) : (
            <ul>
              {[...markers]
                .sort((a, b) => a.displayName.localeCompare(b.displayName))
                .map((marker) => (
                  <li key={marker.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(marker)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-white/5"
                    >
                      <Avatar
                        seed={marker.avatarSeed}
                        name={marker.displayName}
                        size={28}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-foreground">
                          {marker.displayName}
                        </span>
                        <span className="block truncate text-[11px] text-faint">
                          {marker.label ?? "Somewhere on Earth"}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      <div className="pointer-events-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex h-9 items-center gap-2 rounded-full border border-border bg-surface/85 px-3.5 text-[13px] font-medium text-foreground backdrop-blur-xl transition-colors hover:border-border-strong"
        >
          <span className="size-1.5 rounded-full bg-success" />
          {markers.length} on the map
        </button>

        {!locationSet && (
          <a
            href="/settings#location"
            className="flex h-9 items-center rounded-full border border-accent/40 bg-accent-soft px-3.5 text-[13px] font-medium text-accent-hover backdrop-blur-xl transition-colors hover:bg-accent/20"
          >
            Set your location
          </a>
        )}
      </div>
    </div>
  );
}
