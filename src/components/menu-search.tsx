"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  type SearchResult,
  searchUsersAction,
  sendRequestAction,
} from "@/app/(app)/friends/actions";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/controls";

/**
 * Find-a-friend from anywhere in the app. Connected people go straight to their
 * conversation; everyone else can be added without leaving the page.
 */
export function MenuSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, startSearch] = useTransition();
  const [adding, startAdd] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      startSearch(async () => {
        setResults(await searchUsersAction(query));
        setOpen(true);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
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
  }, []);

  function go(username: string) {
    setOpen(false);
    setQuery("");
    router.push(`/chat/${username}`);
  }

  return (
    <div ref={ref} className="relative hidden sm:block">
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
      >
        <circle
          cx="6"
          cy="6"
          r="4.25"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <path
          d="M9.2 9.2L12.5 12.5"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        placeholder="Find friends"
        aria-label="Find friends"
        className="h-8 w-40 rounded-full border border-border bg-surface/70 pl-8 pr-3 text-[13px] text-foreground placeholder:text-faint transition-[width,border-color] focus:w-56 focus:border-accent focus:outline-none lg:w-52 lg:focus:w-72"
      />

      {open && query.trim().length >= 2 && (
        <div className="absolute right-0 top-[calc(100%+8px)] w-80 overflow-hidden rounded-xl border border-border-strong bg-surface/95 shadow-2xl shadow-black/50 backdrop-blur-xl">
          {searching && results.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-faint">
              Searching…
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-faint">
              Nobody found. Try their exact email, or send an invite.
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {results.map((user) => (
                <li
                  key={user.id}
                  className="flex items-center gap-2.5 px-3 py-2.5"
                >
                  <Avatar
                    seed={user.avatarSeed}
                    name={user.displayName}
                    size={30}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-foreground">
                      {user.displayName}
                    </p>
                    <p className="truncate text-[11px] text-faint">
                      @{user.username}
                    </p>
                  </div>
                  {user.connection === "friends" ? (
                    <Button size="sm" onClick={() => go(user.username)}>
                      Message
                    </Button>
                  ) : user.connection === "self" ? (
                    <span className="text-[11px] text-faint">You</span>
                  ) : user.connection === "outgoing" ? (
                    <span className="text-[11px] text-faint">Requested</span>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={adding}
                      onClick={() =>
                        startAdd(async () => {
                          await sendRequestAction(user.id);
                          setResults(await searchUsersAction(query));
                          router.refresh();
                        })
                      }
                    >
                      {user.connection === "incoming" ? "Accept" : "Add"}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
