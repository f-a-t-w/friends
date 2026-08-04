"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { GlobeMark } from "@/components/brand";
import { MenuSearch } from "@/components/menu-search";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/components/ui/controls";

type Props = {
  user: {
    id: string;
    username: string;
    avatarSeed: string;
    name?: string | null;
  };
  unreadMessages: number;
  pendingRequests: number;
};

const BADGE_POLL_MS = 20_000;

export function MenuBar({ user, unreadMessages, pendingRequests }: Props) {
  const pathname = usePathname();
  // Server-rendered counts are only fresh as of the last navigation, so the
  // badges poll while the tab is visible — otherwise a message arriving in the
  // background never shows up until you click something.
  const [badges, setBadges] = useState({ unreadMessages, pendingRequests });

  useEffect(() => {
    setBadges({ unreadMessages, pendingRequests });
  }, [unreadMessages, pendingRequests]);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setBadges(data);
      } catch {
        // Offline or transient — keep the last known counts.
      }
    }

    const timer = setInterval(poll, BADGE_POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center gap-2 border-b border-border/70 bg-surface/70 px-3 backdrop-blur-xl sm:px-4">
      <Link
        href="/"
        className="flex items-center gap-2 rounded-lg px-1 py-1 transition-opacity hover:opacity-80"
        aria-label="friends — map"
      >
        <GlobeMark size={22} />
        <span className="hidden text-[15px] font-semibold tracking-tight sm:inline">
          friends
        </span>
      </Link>

      <nav className="ml-2 flex items-center gap-0.5">
        <NavLink href="/" active={pathname === "/"}>
          Map
        </NavLink>
        <NavLink
          href="/friends"
          active={pathname.startsWith("/friends")}
          badge={badges.pendingRequests}
        >
          Friends
        </NavLink>
        <NavLink
          href="/chat"
          active={pathname.startsWith("/chat")}
          badge={badges.unreadMessages}
        >
          Chat
        </NavLink>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <MenuSearch />
        <UserMenu user={user} />
      </div>
    </header>
  );
}

function NavLink({
  href,
  active,
  badge,
  children,
}: {
  href: string;
  active: boolean;
  badge?: number;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors sm:px-3",
        active
          ? "bg-white/8 text-foreground"
          : "text-muted hover:bg-white/5 hover:text-foreground",
      )}
    >
      {children}
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </Link>
  );
}

function UserMenu({ user }: { user: Props["user"] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full p-0.5 pr-2 transition-colors hover:bg-white/5"
      >
        <Avatar
          seed={user.avatarSeed}
          name={user.name ?? user.username}
          size={30}
        />
        <span className="hidden text-[13px] font-medium text-muted sm:inline">
          {user.name ?? user.username}
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          aria-hidden="true"
          className="text-faint"
        >
          <path
            d="M3 4.5L6 7.5L9 4.5"
            stroke="currentColor"
            strokeWidth="1.4"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+8px)] w-52 overflow-hidden rounded-xl border border-border-strong bg-surface/95 py-1 shadow-2xl shadow-black/50 backdrop-blur-xl"
        >
          <div className="border-b border-border px-3 py-2">
            <p className="truncate text-[13px] font-medium text-foreground">
              {user.name ?? user.username}
            </p>
            <p className="truncate text-xs text-faint">@{user.username}</p>
          </div>

          <MenuItem href="/settings" onSelect={() => setOpen(false)}>
            Settings
          </MenuItem>
          <MenuItem href="/settings#location" onSelect={() => setOpen(false)}>
            Location &amp; sharing
          </MenuItem>
          <MenuItem href="/friends" onSelect={() => setOpen(false)}>
            Manage connections
          </MenuItem>

          <div className="my-1 border-t border-border" />

          <button
            type="button"
            role="menuitem"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="block w-full px-3 py-2 text-left text-[13px] text-muted transition-colors hover:bg-white/5 hover:text-foreground"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function MenuItem({
  href,
  onSelect,
  children,
}: {
  href: string;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onSelect}
      className="block px-3 py-2 text-[13px] text-muted transition-colors hover:bg-white/5 hover:text-foreground"
    >
      {children}
    </Link>
  );
}
