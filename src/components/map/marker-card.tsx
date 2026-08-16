"use client";

import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { relativeTime } from "@/lib/format";
import type { FriendMarker } from "@/lib/locations";

export function MarkerCard({
  marker,
  onClose,
}: {
  marker: FriendMarker;
  onClose: () => void;
}) {
  return (
    <div className="w-64 rounded-xl border border-border-strong bg-surface/95 p-3 shadow-2xl shadow-black/50 backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <Avatar
          seed={marker.avatarSeed}
          name={marker.displayName}
          size={40}
          ring
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {marker.displayName}
          </p>
          <p className="truncate text-xs text-faint">@{marker.username}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 rounded p-1 text-faint transition-colors hover:bg-white/5 hover:text-foreground"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path
              d="M3 3l8 8M11 3l-8 8"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>

      {marker.bio && (
        <p className="mt-2 line-clamp-2 text-xs text-muted">{marker.bio}</p>
      )}

      <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted">
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M6 1a3.5 3.5 0 00-3.5 3.5C2.5 7.2 6 11 6 11s3.5-3.8 3.5-6.5A3.5 3.5 0 006 1z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <circle cx="6" cy="4.5" r="1.2" fill="currentColor" />
        </svg>
        <span className="truncate">{marker.label ?? "Somewhere on Earth"}</span>
      </div>

      <p className="mt-1 text-[11px] text-faint">
        Approximate to ~25km · updated {relativeTime(marker.updatedAt)}
      </p>

      <Link
        href={`/chat/${marker.username}`}
        className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[13px] font-medium text-white transition-colors hover:bg-accent-hover"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path
            d="M2 3.5A1.5 1.5 0 013.5 2h7A1.5 1.5 0 0112 3.5v5A1.5 1.5 0 0110.5 10H6l-3 2.5V10h-.5A1.5 1.5 0 011 8.5v-5z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
        Message
      </Link>
    </div>
  );
}
