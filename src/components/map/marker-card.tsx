"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/controls";
import { relativeTime } from "@/lib/format";
import type { FriendMarker } from "@/lib/locations";

export function MarkerCard({
  marker,
  onClose,
  onMessage,
}: {
  marker: FriendMarker;
  onClose: () => void;
  onMessage: () => void;
}) {
  return (
    <Frame title={marker.displayName} onClose={onClose}>
      <p className="text-base">{marker.label ?? "Somewhere on Earth"}</p>
      <p className="text-[15px] text-muted">
        Within about 25&nbsp;km. Updated {relativeTime(marker.updatedAt)}.
      </p>
      {marker.bio && (
        <p className="mt-2 line-clamp-2 text-[15px]">{marker.bio}</p>
      )}
      <Button onClick={onMessage} className="mt-4 w-full">
        Message
      </Button>
    </Frame>
  );
}

/** For friends too close together to be told apart on the map. */
export function NearbyCard({
  markers,
  onClose,
  onSelect,
}: {
  markers: FriendMarker[];
  onClose: () => void;
  onSelect: (marker: FriendMarker) => void;
}) {
  return (
    <Frame title={`${markers.length} friends close together`} onClose={onClose}>
      <ul className="-mx-2 mt-2 max-h-60 overflow-y-auto">
        {markers.map((marker) => (
          <li key={marker.id}>
            <button
              type="button"
              onClick={() => onSelect(marker)}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-hover"
            >
              <Avatar
                seed={marker.avatarSeed}
                name={marker.displayName}
                icon={marker.avatarIcon}
              />
              <span className="min-w-0">
                <span className="block truncate font-semibold">
                  {marker.displayName}
                </span>
                <span className="block truncate text-sm text-muted">
                  {marker.label ?? "Somewhere on Earth"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

function Frame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="p-4 text-foreground sm:w-[19rem]">
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 pt-1.5 text-2xl leading-tight [overflow-wrap:anywhere]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 -mt-1.5 grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {children}
    </div>
  );
}
