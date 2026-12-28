"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { MapHandle } from "@/components/map/map";
import { MapCanvas } from "@/components/map/map-canvas";
import { Avatar } from "@/components/ui/avatar";
import { Button, cn } from "@/components/ui/controls";
import type { FriendMarker } from "@/lib/locations";
import type { PublicUser } from "@/lib/users";
import { MapWordmark } from "./map-wordmark";
import { NightSky } from "./night-sky";

const MARKER_POLL_MS = 30_000;
const BADGE_POLL_MS = 20_000;

type Coordinates = { lat: number; lon: number };
type Badges = { unreadMessages: number; pendingRequests: number };

type MapShell = {
  markers: FriendMarker[];
  /** Moves the map to a friend and opens their card. */
  showFriend: (id: string) => void;
  /** Lets the person press a point on the map, then reports it once. */
  pickLocation: (onPick: (at: Coordinates) => void) => void;
};

const MapShellContext = createContext<MapShell | null>(null);

export function useMapShell(): MapShell {
  const shell = useContext(MapShellContext);
  if (!shell) throw new Error("useMapShell must be used inside MapShell");
  return shell;
}

const DOCK = [
  { href: "/friends", label: "Friends" },
  { href: "/chat", label: "Chat" },
  { href: "/settings", label: "You" },
] as const;

type Props = {
  user: PublicUser;
  badges: Badges;
  initialMarkers: FriendMarker[];
  myLocation: Coordinates | null;
  hasFriends: boolean;
  emailVerified: boolean;
  children: ReactNode;
};

/**
 * The map, always on screen, with a dock and one panel over it. The panel shows
 * whatever page is open, so every address still works, and "/" is the bare map.
 */
export function MapShell({
  user,
  badges: initialBadges,
  initialMarkers,
  myLocation,
  hasFriends,
  emailVerified,
  children,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [markers, setMarkers] = useState(initialMarkers);
  const [badges, setBadges] = useState(initialBadges);
  const [pick, setPick] = useState<{ done: (at: Coordinates) => void } | null>(
    null,
  );
  const [map, setMap] = useState<MapHandle | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const dockRef = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);
  const panelOpen = pathname !== "/";
  const section = DOCK.find(({ href }) => pathname.startsWith(href))?.href;

  // The server sends fresh values after navigation and after every action.
  useEffect(() => setMarkers(initialMarkers), [initialMarkers]);
  useEffect(() => setBadges(initialBadges), [initialBadges]);

  // Friends' positions change rarely, so a slow poll is plenty. It pauses while
  // the tab is hidden rather than burning requests in the background.
  usePolling("/api/friends/locations", MARKER_POLL_MS, (data) =>
    setMarkers((data as { markers: FriendMarker[] }).markers),
  );
  // Reading a conversation clears its messages, so look again after moving.
  usePolling(
    "/api/notifications",
    BADGE_POLL_MS,
    (data) => setBadges(data as Badges),
    pathname,
  );

  // Focus follows the panel: into it when it opens or changes, and back to the
  // dock when it closes, instead of falling back to the document.
  useEffect(() => {
    const previous = previousPath.current;
    if (previous === pathname) return;
    previousPath.current = pathname;
    if (pathname !== "/") {
      panelRef.current?.focus({ preventScroll: true });
    } else if (!document.activeElement?.closest(".maplibregl-map")) {
      const link = DOCK.findIndex(({ href }) => previous.startsWith(href));
      dockRef.current
        ?.querySelectorAll("a")
        [link]?.focus({ preventScroll: true });
    }
  }, [pathname]);

  useEffect(() => {
    if (!panelOpen && !pick) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing) return;
      if (event.defaultPrevented) return;
      // A friend's card on the map closes itself first.
      const target = event.target as Element | null;
      if (!pick && target?.closest?.(".maplibregl-map")) return;
      if (pick) setPick(null);
      else router.push("/");
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [panelOpen, pick, router]);

  const showFriend = useCallback(
    (id: string) => {
      // On a phone the panel covers the whole map.
      if (window.matchMedia("(width < 40rem)").matches) {
        router.push("/");
        map?.showFriend(id);
        return;
      }
      const covered = panelRef.current?.getBoundingClientRect().right;
      map?.showFriend(id, covered);
    },
    [map, router],
  );
  const pickLocation = useCallback(
    (done: (at: Coordinates) => void) => setPick({ done }),
    [],
  );
  const shell = useMemo(
    () => ({ markers, showFriend, pickLocation }),
    [markers, pickLocation, showFriend],
  );
  const me = useMemo(
    () => ({
      name: user.displayName,
      avatarSeed: user.avatarSeed,
      avatarIcon: user.avatarIcon,
    }),
    [user.avatarIcon, user.avatarSeed, user.displayName],
  );

  const onMessage = useCallback(
    (username: string) => router.push(`/chat/${username}`),
    [router],
  );
  const onOwnMarker = useCallback(() => router.push("/settings"), [router]);

  return (
    <MapShellContext value={shell}>
      <div className="relative h-dvh overflow-hidden">
        <NightSky map={map} />
        <MapCanvas
          markers={markers}
          pin={myLocation}
          me={me}
          pickMode={pick !== null}
          onPickAction={(at) => {
            pick?.done(at);
            setPick(null);
          }}
          onReadyAction={setMap}
          onMessageAction={onMessage}
          onOwnMarkerAction={onOwnMarker}
          className="absolute inset-0"
        />

        <MapWordmark map={map} />

        {pick && (
          <output className="absolute inset-x-3 top-16 z-30 mx-auto flex max-w-sm items-center gap-3 rounded-[0.625rem] bg-surface py-2 pl-4 pr-2 shadow-paper sm:top-4">
            <span className="flex-1">Press your area on the map</span>
            <Button variant="secondary" onClick={() => setPick(null)}>
              Cancel
            </Button>
          </output>
        )}

        <nav
          ref={dockRef}
          aria-label="Main"
          className="absolute inset-x-3 bottom-7 z-30 flex gap-1 rounded-[0.625rem] bg-surface p-1 shadow-paper sm:bottom-4 sm:left-4 sm:right-auto"
        >
          {DOCK.map(({ href, label }) => {
            const active = section === href;
            return (
              <Link
                key={href}
                // Pressing the open one again closes it.
                href={active ? "/" : href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 font-semibold transition-colors sm:px-4",
                  active ? "bg-accent text-white" : "hover:bg-hover",
                )}
              >
                {href === "/settings" && (
                  <Avatar
                    seed={user.avatarSeed}
                    name={user.displayName}
                    icon={user.avatarIcon}
                    size={40}
                  />
                )}
                {label}
                {href === "/friends" && (
                  <Badge
                    count={badges.pendingRequests}
                    label="friend requests"
                  />
                )}
                {href === "/chat" && (
                  <Badge
                    count={badges.unreadMessages}
                    label="unread messages"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {panelOpen ? (
          <section
            ref={panelRef}
            tabIndex={-1}
            aria-label={DOCK.find(({ href }) => href === section)?.label}
            className={cn(
              "absolute inset-x-3 bottom-24 top-16 z-20 flex flex-col overflow-hidden rounded-[0.625rem] bg-surface shadow-paper outline-none sm:bottom-21 sm:left-4 sm:right-auto sm:top-auto sm:h-[min(42rem,calc(100dvh-10rem))] sm:w-[23.5rem]",
              pick && "max-sm:hidden",
            )}
          >
            {children}
          </section>
        ) : (
          <>
            {children}
            <NextStep
              hasLocation={myLocation !== null}
              hasFriends={hasFriends}
              hasMarkers={markers.length > 0}
              emailVerified={emailVerified}
            />
          </>
        )}
      </div>
    </MapShellContext>
  );
}

function Badge({ count, label }: { count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span className="min-w-5 rounded-full bg-badge px-1.5 text-center text-sm font-bold leading-5 text-foreground tabular-nums">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

/** What's still missing before the map is useful. */
function NextStep({
  hasLocation,
  hasFriends,
  hasMarkers,
  emailVerified,
}: {
  hasLocation: boolean;
  hasFriends: boolean;
  hasMarkers: boolean;
  emailVerified: boolean;
}) {
  const steps = [
    !hasFriends
      ? {
          text: "Add a few friends and they'll show up here.",
          href: "/friends",
          action: "Find friends",
        }
      : !hasMarkers && {
          text: "None of your friends are sharing a location yet.",
        },
    !hasLocation && {
      text: "You're not on your friends' maps.",
      href: "/settings#location",
      action: "Set your location",
    },
    !emailVerified && {
      text: "Friends can't find you by email until you confirm it.",
      href: "/settings#account",
      action: "Confirm your email",
    },
  ].filter((step) => step !== false);
  if (steps.length === 0) return null;

  return (
    <div className="absolute inset-x-3 bottom-24 z-20 flex flex-col gap-3 rounded-[0.625rem] bg-surface p-4 shadow-paper sm:bottom-21 sm:left-4 sm:right-auto sm:w-80">
      {steps.map((step) => (
        <div key={step.text} className="flex flex-col items-start gap-1">
          <p>{step.text}</p>
          {"href" in step && step.href && (
            <Link
              href={step.href}
              className="-my-1 py-1 font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
            >
              {step.action}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}

/** Fetches on an interval while the tab is visible, and when it returns. */
function usePolling(
  url: string,
  interval: number,
  onData: (data: unknown) => void,
  /** Also fetches shortly after this changes. */
  trigger?: string,
) {
  const onDataRef = useRef(onData);
  useEffect(() => {
    onDataRef.current = onData;
  });

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const data: unknown = await res.json();
        if (!cancelled) onDataRef.current(data);
      } catch {
        // Offline or a transient failure: keep what is on screen.
      }
    }

    const timer = setInterval(poll, interval);
    const soon = trigger ? setTimeout(poll, 1_500) : undefined;
    document.addEventListener("visibilitychange", poll);
    return () => {
      cancelled = true;
      clearInterval(timer);
      clearTimeout(soon);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [interval, trigger, url]);
}
