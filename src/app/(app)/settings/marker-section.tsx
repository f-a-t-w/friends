"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, cn } from "@/components/ui/controls";
import {
  AVATAR_ICON_NAMES,
  AVATAR_ICONS,
  type AvatarIcon,
  iconArt,
} from "@/lib/avatar";
import { rerollAvatarAction, setAvatarIconAction } from "./actions";

/** The person's own marker, and the icons it can hold. */
export function MarkerSection({
  displayName,
  username,
  avatarSeed,
  avatarIcon,
}: {
  displayName: string;
  username: string;
  avatarSeed: string;
  avatarIcon: string | null;
}) {
  const [icon, setIcon] = useOptimistic(avatarIcon);
  const [saving, startSaving] = useTransition();
  const [recoloring, startRecoloring] = useTransition();
  const [failed, setFailed] = useState(false);

  function choose(next: AvatarIcon | null) {
    setFailed(false);
    startSaving(async () => {
      setIcon(next);
      const result = await setAvatarIconAction(next).catch(() => null);
      if (!result?.ok) setFailed(true);
    });
  }

  function recolor() {
    setFailed(false);
    startRecoloring(async () => {
      const result = await rerollAvatarAction().catch(() => null);
      if (!result) setFailed(true);
    });
  }

  const choices = [
    { value: null, label: "Initials" },
    ...AVATAR_ICON_NAMES.map((name) => ({
      value: name,
      label: AVATAR_ICONS[name].label,
    })),
  ];
  const chosen = iconArt(icon) ? icon : null;

  return (
    <section className="px-5 pb-5">
      <div className="flex items-center gap-4 pb-4">
        <Avatar seed={avatarSeed} name={displayName} icon={icon} size={84} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold leading-tight">
            {displayName}
          </p>
          <p className="truncate text-[15px] text-muted">@{username}</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-2"
            disabled={recoloring}
            onClick={recolor}
          >
            Change colour
          </Button>
        </div>
      </div>

      <h2 className="text-lg">Your marker</h2>
      <fieldset
        aria-label="Marker icon"
        aria-busy={saving}
        className="-mx-1.5 mt-1.5 grid grid-cols-5 gap-1"
      >
        {choices.map(({ value, label }) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={chosen === value}
            onClick={() => choose(value)}
            className={cn(
              "grid h-16 place-items-center rounded-lg transition-colors",
              chosen === value
                ? "bg-accent-soft ring-2 ring-inset ring-accent"
                : "hover:bg-hover",
            )}
          >
            <Avatar
              seed={avatarSeed}
              name={displayName}
              icon={value}
              size={48}
            />
          </button>
        ))}
      </fieldset>
      {failed && (
        <p role="alert" className="mt-2 text-danger">
          Couldn't save that. Check your connection and try again.
        </p>
      )}
    </section>
  );
}
