"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { Button, cn, INPUT_CLASS, Spinner } from "@/components/ui/controls";
import { Section } from "@/components/ui/section";
import { Switch } from "@/components/ui/switch";
import { relativeTime } from "@/lib/format";
import type { City } from "@/lib/geo/cities";
import { useMapShell } from "../map-shell";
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
  defaultOpen,
}: {
  initialLocation: StoredLocation | null;
  initialSharing: boolean;
  defaultOpen?: boolean;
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
      title="Location and sharing"
      description={
        !sharing
          ? "Paused"
          : location
            ? (location.label ?? "Somewhere on Earth")
            : "No location set"
      }
      defaultOpen={defaultOpen}
    >
      <div className="flex flex-col gap-6">
        <SharingToggle sharing={sharing} onChange={toggleSharing} />

        <div>
          <p className="font-semibold">
            {location
              ? (location.label ?? "Somewhere on Earth")
              : "No location set"}
          </p>
          {location ? (
            <>
              <p className="mt-0.5 text-[15px] tabular-nums text-muted">
                {location.lat.toFixed(3)}°, {location.lon.toFixed(3)}°
              </p>
              <p className="mt-2 text-[15px] text-muted">
                This is the centre of a ~25km area, not your real position —
                it's the only thing stored, and the only thing friends can see.
                Updated {relativeTime(location.updatedAt)}.
              </p>
            </>
          ) : (
            <p className="mt-1 text-[15px] text-muted">
              Set one below and you'll appear on your friends' maps.
            </p>
          )}
        </div>

        <UseMyLocation onResolved={save} pending={saving} onError={setError} />
        <CitySearch onPick={save} pending={saving} />
        <PickOnMap onPick={save} pending={saving} />

        {error && (
          <p role="alert" className="text-[15px] text-danger">
            {error}
          </p>
        )}
        {status && <p className="text-[15px] text-success">{status}</p>}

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
        "flex items-center justify-between gap-4 rounded-lg px-4 py-3 transition-colors",
        sharing ? "bg-accent-soft" : "bg-surface-raised",
      )}
    >
      <div>
        <p className="font-semibold">
          {sharing ? "Sharing with friends" : "Sharing paused"}
        </p>
        <p className="mt-0.5 text-[15px] text-muted">
          {sharing
            ? "Your approximate area is visible to accepted friends."
            : "You're hidden from every map, including friends who already added you."}
        </p>
      </div>
      <Switch
        checked={sharing}
        onCheckedChange={onChange}
        aria-label="Share my approximate area with friends"
      />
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
          className={INPUT_CLASS}
        />
        {searching && <p className="text-sm text-faint">Searching…</p>}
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
                  className="flex w-full items-baseline gap-2 px-3 py-2 text-left transition-colors hover:bg-hover disabled:opacity-50"
                >
                  <span className="text-[15px] text-foreground">
                    {city.name}
                  </span>
                  <span className="text-sm text-faint">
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

function PickOnMap({
  onPick,
  pending,
}: {
  onPick: (lat: number, lon: number) => void;
  pending: boolean;
}) {
  const { pickLocation } = useMapShell();

  return (
    <Method
      title="Pick a point on the map"
      hint="The point you press is fuzzed the same way."
    >
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => pickLocation(({ lat, lon }) => onPick(lat, lon))}
      >
        Choose on the map
      </Button>
    </Method>
  );
}

function Method({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="font-semibold">{title}</p>
      <p className="mb-2.5 mt-0.5 text-[15px] text-muted">{hint}</p>
      {children}
    </div>
  );
}
