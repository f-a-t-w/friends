"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { GlobeCanvas } from "@/components/globe/globe-canvas";
import { Button, cn, Spinner } from "@/components/ui/controls";
import { Section } from "@/components/ui/section";
import { relativeTime } from "@/lib/format";
import type { City } from "@/lib/geo/cities";
import {
  clearLocationAction,
  searchCitiesAction,
  setLocationAction,
  setSharingAction,
} from "./actions";

type StoredLocation = {
  lat: number;
  lon: number;
  label: string | null;
  updatedAt: number;
};

export function LocationSection({
  initialLocation,
  initialSharing,
}: {
  initialLocation: StoredLocation | null;
  initialSharing: boolean;
}) {
  const [location, setLocation] = useState(initialLocation);
  const [sharing, setSharing] = useState(initialSharing);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  function save(lat: number, lon: number) {
    setError(null);
    startSaving(async () => {
      const result = await setLocationAction({ lat, lon });
      if (!result.ok || result.lat == null || result.lon == null) {
        setError("Couldn't save that location.");
        return;
      }
      setLocation({
        lat: result.lat,
        lon: result.lon,
        label: result.label ?? null,
        updatedAt: Date.now(),
      });
      setStatus("Location updated.");
    });
  }

  function toggleSharing(next: boolean) {
    // Optimistic: this control has to feel instant and unambiguous.
    setSharing(next);
    startSaving(async () => {
      const result = await setSharingAction(next);
      if (!result.ok) setSharing(!next);
    });
  }

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), 3000);
    return () => clearTimeout(timer);
  }, [status]);

  return (
    <Section
      id="location"
      title="Location"
      description="Friends see roughly where you are — never exactly."
    >
      <div className="flex flex-col gap-6">
        <SharingToggle sharing={sharing} onChange={toggleSharing} />

        <div className="rounded-lg border border-border bg-background/40 p-4">
          <p className="text-[13px] font-medium text-foreground">
            {location
              ? (location.label ?? "Somewhere on Earth")
              : "No location set"}
          </p>
          {location ? (
            <>
              <p className="mt-1 font-mono text-xs text-faint">
                {location.lat.toFixed(3)}°, {location.lon.toFixed(3)}°
              </p>
              <p className="mt-2 text-xs text-muted">
                This is the centre of a ~25km area, not your real position —
                it's the only thing stored, and the only thing friends can see.
                Updated {relativeTime(location.updatedAt)}.
              </p>
            </>
          ) : (
            <p className="mt-1 text-xs text-muted">
              Set one below and you'll appear on your friends' maps.
            </p>
          )}
        </div>

        <UseMyLocation onResolved={save} pending={saving} onError={setError} />
        <CitySearch onPick={save} pending={saving} />
        <PickOnGlobe location={location} onPick={save} pending={saving} />

        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
        {status && <p className="text-[13px] text-success">{status}</p>}

        {location && (
          <div>
            <Button
              variant="danger"
              size="sm"
              disabled={saving}
              onClick={() =>
                startSaving(async () => {
                  await clearLocationAction();
                  setLocation(null);
                  setStatus("Location removed.");
                })
              }
            >
              Remove my location
            </Button>
          </div>
        )}
      </div>
    </Section>
  );
}

function SharingToggle({
  sharing,
  onChange,
}: {
  sharing: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 rounded-lg border px-4 py-3 transition-colors",
        sharing
          ? "border-accent/40 bg-accent-soft"
          : "border-border bg-background/40",
      )}
    >
      <div>
        <p className="text-[13px] font-medium text-foreground">
          {sharing ? "Sharing with friends" : "Sharing paused"}
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {sharing
            ? "Your approximate area is visible to accepted friends."
            : "You're hidden from every map, including friends who already added you."}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={sharing}
        aria-label="Share my location with friends"
        onClick={() => onChange(!sharing)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          sharing ? "bg-accent" : "bg-border-strong",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-5 rounded-full bg-white transition-transform",
            sharing ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

function UseMyLocation({
  onResolved,
  pending,
  onError,
}: {
  onResolved: (lat: number, lon: number) => void;
  pending: boolean;
  onError: (message: string) => void;
}) {
  const [locating, setLocating] = useState(false);

  function locate() {
    if (!navigator.geolocation) {
      onError("This browser can't share a location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onResolved(position.coords.latitude, position.coords.longitude);
      },
      (err) => {
        setLocating(false);
        onError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied — pick a city or a point instead."
            : "Couldn't get a location from this device.",
        );
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60_000 },
    );
  }

  return (
    <Method
      step="1"
      title="Use my current location"
      hint="Your device's position is fuzzed on the server and immediately discarded."
    >
      <Button onClick={locate} disabled={locating || pending}>
        {locating && <Spinner />}
        Detect location
      </Button>
    </Method>
  );
}

function CitySearch({
  onPick,
  pending,
}: {
  onPick: (lat: number, lon: number) => void;
  pending: boolean;
}) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<City[]>([]);
  const [searching, startSearch] = useTransition();

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    // Debounced: the lookup is a server action against a local gazetteer, so
    // there's no rate limit to respect, just needless work to avoid.
    const timer = setTimeout(() => {
      startSearch(async () => setResults(await searchCitiesAction(query)));
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <Method
      step="2"
      title="Search for a city"
      hint="Matched against an offline list — no geocoding service is contacted."
    >
      <div className="flex flex-col gap-2">
        <input
          id={inputId}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Lisbon, Osaka, Nairobi…"
          aria-label="Search for a city"
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground placeholder:text-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/50"
        />
        {searching && <p className="text-xs text-faint">Searching…</p>}
        {results.length > 0 && (
          <ul className="overflow-hidden rounded-lg border border-border">
            {results.map((city) => (
              <li key={`${city.name}-${city.country}-${city.lat}`}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    onPick(city.lat, city.lon);
                    setQuery("");
                    setResults([]);
                  }}
                  className="flex w-full items-baseline gap-2 px-3 py-2 text-left transition-colors hover:bg-white/5 disabled:opacity-50"
                >
                  <span className="text-[13px] text-foreground">
                    {city.name}
                  </span>
                  <span className="text-xs text-faint">
                    {city.region ? `${city.region}, ` : ""}
                    {city.country}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Method>
  );
}

function PickOnGlobe({
  location,
  onPick,
  pending,
}: {
  location: StoredLocation | null;
  onPick: (lat: number, lon: number) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pickedRef = useRef(false);

  return (
    <Method
      step="3"
      title="Drop a pin on the globe"
      hint="Click anywhere on the map. The point you click is fuzzed the same way."
    >
      <div className="flex flex-col gap-3">
        <Button variant="secondary" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide the globe" : "Open the globe"}
        </Button>

        {open && (
          <div className="relative h-72 overflow-hidden rounded-lg border border-border bg-background">
            <GlobeCanvas
              markers={[]}
              pickMode
              pin={location ? { lat: location.lat, lon: location.lon } : null}
              onPick={({ lat, lon }) => {
                if (pending || pickedRef.current) return;
                pickedRef.current = true;
                onPick(lat, lon);
                setTimeout(() => {
                  pickedRef.current = false;
                }, 600);
              }}
              className="absolute inset-0"
            />
            <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-surface/90 px-3 py-1 text-xs text-muted backdrop-blur">
              Click to place yourself
            </p>
          </div>
        )}
      </div>
    </Method>
  );
}

function Method({
  step,
  title,
  hint,
  children,
}: {
  step: string;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-xs font-medium text-faint">
        {step}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-foreground">{title}</p>
        <p className="mb-2.5 mt-0.5 text-xs text-faint">{hint}</p>
        {children}
      </div>
    </div>
  );
}
