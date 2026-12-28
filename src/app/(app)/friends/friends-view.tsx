"use client";

import { ChevronLeft, MessageCircle, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import {
  Button,
  cn,
  EmptyState,
  INPUT_CLASS,
  Spinner,
} from "@/components/ui/controls";
import { relativeTime } from "@/lib/format";
import type { PublicUser } from "@/lib/users";
import { useMapShell } from "../map-shell";
import { PANEL_ICON_BUTTON, PanelHeader } from "../panel";
import {
  blockUserAction,
  cancelRequestAction,
  createInviteAction,
  removeFriendAction,
  respondAction,
  revokeInviteAction,
  type SearchResult,
  searchUsersAction,
  sendRequestAction,
  unblockUserAction,
} from "./actions";

type PendingRow = PublicUser & { friendshipId: string; createdAt: number };
type InviteRow = {
  id: string;
  code: string;
  email: string | null;
  createdAt: number;
};

type Props = {
  friends: PublicUser[];
  incoming: PendingRow[];
  outgoing: PendingRow[];
  blocked: PublicUser[];
  invites: InviteRow[];
};

export function FriendsView({
  friends,
  incoming,
  outgoing,
  blocked,
  invites,
}: Props) {
  const [inviting, setInviting] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  if (inviting) {
    return <InviteView invites={invites} onBack={() => setInviting(false)} />;
  }

  const searching = query.trim().length > 0;
  return (
    <>
      <PanelHeader title="Friends" />
      <div className="relative shrink-0 px-4 pb-3">
        <Search
          size={18}
          aria-hidden="true"
          className="pointer-events-none absolute left-7 top-3.5 text-faint"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setNotice(null);
          }}
          placeholder="Find or add friends"
          aria-label="Find or add friends"
          className={cn(INPUT_CLASS, "pl-10")}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
        {notice && (
          <output className="mx-1.5 block mb-2 rounded-lg bg-accent-soft px-3 py-2">
            {notice}
          </output>
        )}
        {searching ? (
          <SearchResults query={query} friends={friends} onNotice={setNotice} />
        ) : (
          <>
            <IncomingRequests rows={incoming} onNotice={setNotice} />
            <FriendList friends={friends} onNotice={setNotice} />
            <OutgoingRequests rows={outgoing} onNotice={setNotice} />
            <BlockedPeople people={blocked} onNotice={setNotice} />
          </>
        )}
      </div>

      <div className="shrink-0 border-t border-border p-3">
        <Button
          variant="secondary"
          className="w-full"
          onClick={() => setInviting(true)}
        >
          Invite someone
        </Button>
      </div>
    </>
  );
}

/** Runs a server action, refreshes the page data, and reports failures. */
function useFriendAction(onNotice: (message: string | null) => void) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();

  function run(action: () => Promise<string | undefined>) {
    onNotice(null);
    startTransition(async () => {
      try {
        const message = await action();
        if (message) onNotice(message);
        router.refresh();
      } catch {
        // An uncaught rejection here would replace the whole app.
        onNotice("That didn't work. Check your connection and try again.");
      }
    });
  }
  return { busy, run };
}

function FriendList({
  friends,
  onNotice,
}: {
  friends: PublicUser[];
  onNotice: (message: string | null) => void;
}) {
  const { busy, run } = useFriendAction(onNotice);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);

  if (friends.length === 0) {
    return (
      <EmptyState
        title="No friends yet"
        description="Search by username or email, or send an invite link to someone who isn't here yet."
      />
    );
  }

  return (
    <section>
      <ListHeading
        title={`${friends.length} ${friends.length === 1 ? "friend" : "friends"}`}
      >
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={editing}
          onClick={() => {
            setEditing((value) => !value);
            setConfirming(null);
          }}
        >
          {editing ? "Done" : "Edit"}
        </Button>
      </ListHeading>
      <ul>
        {friends.map((friend) => (
          <li key={friend.id}>
            <FriendRow
              friend={friend}
              action={
                editing &&
                (confirming === friend.id ? (
                  <>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await removeFriendAction(friend.id);
                          return `${friend.displayName} was removed.`;
                        })
                      }
                    >
                      Remove
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await blockUserAction(friend.id);
                          return `${friend.displayName} was removed and blocked.`;
                        })
                      }
                    >
                      Block
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busy}
                    onClick={() => setConfirming(friend.id)}
                  >
                    Remove…
                  </Button>
                ))
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Goes to the friend on the map, or to the chat if they aren't on it. */
function FriendRow({
  friend,
  action,
}: {
  friend: PublicUser;
  action?: ReactNode;
}) {
  const { markers, showFriend } = useMapShell();
  const marker = markers.find((item) => item.id === friend.id);
  const chat = `/chat/${friend.username}`;
  const className =
    "flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-hover";
  const content = (
    <Person
      user={friend}
      detail={
        marker ? (marker.label ?? "Somewhere on Earth") : "Not on the map"
      }
    />
  );

  return (
    <div className="flex items-center gap-1">
      {marker ? (
        <button
          type="button"
          onClick={() => showFriend(friend.id)}
          className={className}
        >
          {content}
        </button>
      ) : (
        <Link href={chat} className={className}>
          {content}
        </Link>
      )}
      {action || (
        <Link
          href={chat}
          aria-label={`Message ${friend.displayName}`}
          className={PANEL_ICON_BUTTON}
        >
          <MessageCircle size={20} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function IncomingRequests({
  rows,
  onNotice,
}: {
  rows: PendingRow[];
  onNotice: (message: string | null) => void;
}) {
  const { busy, run } = useFriendAction(onNotice);
  if (rows.length === 0) return null;

  function respond(row: PendingRow, response: "accepted" | "declined") {
    run(async () => {
      const { ok } = await respondAction(row.friendshipId, response);
      if (!ok) return "That request is no longer open.";
      return response === "accepted"
        ? `You and ${row.displayName} are now connected.`
        : undefined;
    });
  }

  return (
    <section className="mb-2">
      <ListHeading title="Wants to connect" />
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <li
            key={row.friendshipId}
            className="rounded-lg bg-accent-soft px-2.5 py-2"
          >
            <div className="flex items-center gap-3">
              <Person
                user={row}
                detail={`@${row.username}, ${relativeTime(row.createdAt)}`}
              />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Button
                size="sm"
                disabled={busy}
                onClick={() => respond(row, "accepted")}
              >
                Accept
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => respond(row, "declined")}
              >
                Decline
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await blockUserAction(row.id);
                    return `${row.displayName} was blocked.`;
                  })
                }
              >
                Block
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OutgoingRequests({
  rows,
  onNotice,
}: {
  rows: PendingRow[];
  onNotice: (message: string | null) => void;
}) {
  const { busy, run } = useFriendAction(onNotice);
  if (rows.length === 0) return null;

  return (
    <section className="mt-4">
      <ListHeading title="Sent by you" />
      <ul>
        {rows.map((row) => (
          <li
            key={row.friendshipId}
            className="flex items-center gap-3 px-2.5 py-1.5"
          >
            <Person
              user={row}
              detail={`@${row.username}, ${relativeTime(row.createdAt)}`}
            />
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await cancelRequestAction(row.friendshipId);
                  return undefined;
                })
              }
            >
              Cancel
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BlockedPeople({
  people,
  onNotice,
}: {
  people: PublicUser[];
  onNotice: (message: string | null) => void;
}) {
  const { busy, run } = useFriendAction(onNotice);
  if (people.length === 0) return null;

  return (
    <section className="mt-4">
      <ListHeading title="Blocked" />
      <ul>
        {people.map((person) => (
          <li key={person.id} className="flex items-center gap-3 px-2.5 py-1.5">
            <Person user={person} detail={`@${person.username}`} />
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await unblockUserAction(person.id);
                  return `${person.displayName} was unblocked.`;
                })
              }
            >
              Unblock
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Found =
  | { query: string; status: "done"; people: SearchResult[] }
  | { query: string; status: "failed" };

function SearchResults({
  query,
  friends,
  onNotice,
}: {
  query: string;
  friends: PublicUser[];
  onNotice: (message: string | null) => void;
}) {
  const { markers } = useMapShell();
  const { busy, run } = useFriendAction(onNotice);
  // Kept with the query it answers, so old results never pass for new ones.
  const [found, setFound] = useState<Found | null>(null);
  const [attempt, setAttempt] = useState(0);
  const text = query.trim();
  const longEnough = text.length >= 2;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` retries
  useEffect(() => {
    if (!longEnough) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const people = await searchUsersAction(text);
        if (!cancelled) setFound({ query: text, status: "done", people });
      } catch {
        if (!cancelled) setFound({ query: text, status: "failed" });
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [attempt, longEnough, text]);

  const needle = text.toLowerCase();
  const places = new Map(markers.map((marker) => [marker.id, marker.label]));
  const known = friends.filter((friend) =>
    [friend.displayName, friend.username, places.get(friend.id) ?? ""].some(
      (value) => value.toLowerCase().includes(needle),
    ),
  );
  const current = found?.query === text ? found : null;
  const others =
    current?.status === "done"
      ? current.people.filter((person) => person.connection !== "friends")
      : [];
  // Someone found by exact email matches on nothing shown in the list.
  const byEmail =
    current?.status === "done"
      ? friends.filter(
          (friend) =>
            !known.includes(friend) &&
            current.people.some((person) => person.id === friend.id),
        )
      : [];
  const mine = [...known, ...byEmail];

  return (
    <>
      {mine.length > 0 && (
        <section>
          <ListHeading title="Your friends" />
          <ul>
            {mine.map((friend) => (
              <li key={friend.id}>
                <FriendRow friend={friend} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <section className={mine.length > 0 ? "mt-4" : undefined}>
          <ListHeading title="Other people" />
          <ul>
            {others.map((person) => (
              <li
                key={person.id}
                className="flex items-center gap-3 px-2.5 py-1.5"
              >
                <Person user={person} detail={`@${person.username}`} />
                {person.connection === "self" ? (
                  <span className="text-[15px] text-muted">That's you</span>
                ) : person.connection === "outgoing" ? (
                  <span className="text-[15px] text-muted">Request sent</span>
                ) : (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const result = await sendRequestAction(person.id);
                        setAttempt((n) => n + 1);
                        if (!result.ok) return result.message;
                        return result.state === "accepted"
                          ? `You and ${person.displayName} are now connected.`
                          : `Request sent to ${person.displayName}.`;
                      })
                    }
                  >
                    {person.connection === "incoming" ? "Accept" : "Add"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {longEnough && !current && (
        <output className="flex items-center justify-center gap-2.5 py-6 text-muted">
          <Spinner />
          Searching…
        </output>
      )}
      {current?.status === "failed" && (
        <EmptyState
          title="Search didn't work"
          description="Check your connection and try again."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setFound(null);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          }
        />
      )}
      {mine.length === 0 &&
        others.length === 0 &&
        (!longEnough || current?.status === "done") && (
          <EmptyState
            title="Nobody found"
            description={
              longEnough
                ? "Try their username or exact email. If they aren't here yet, send them an invite link."
                : "Type at least two letters to look beyond your friends."
            }
          />
        )}
    </>
  );
}

function InviteView({
  invites,
  onBack,
}: {
  invites: InviteRow[];
  onBack: () => void;
}) {
  const [email, setEmail] = useState("");
  const [created, setCreated] = useState<{
    url: string;
    email?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useFriendAction(setError);
  const [copied, setCopied] = useState(false);

  function create(event: React.FormEvent) {
    event.preventDefault();
    run(async () => {
      const result = await createInviteAction(email);
      if (!result.ok) return result.error;
      setCreated({ url: result.url, email: result.email });
      setCopied(false);
      setEmail("");
      return undefined;
    });
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError("Couldn't copy the link. Select it and copy it yourself.");
    }
  }

  return (
    <>
      <PanelHeader
        title="Invite someone"
        leading={
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to friends"
            className={cn(PANEL_ICON_BUTTON, "-ml-3")}
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        <p className="text-muted">
          Creates a link that connects you once they accept. It works for one
          person and lasts 14 days. Add their email and only an account with
          that address can use it.
        </p>

        <form onSubmit={create} className="mt-4 flex flex-col gap-2">
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Their email (optional)"
            type="email"
            aria-label="Email address to invite"
            className={INPUT_CLASS}
          />
          <Button type="submit" disabled={busy}>
            {busy && <Spinner />}
            Create invite link
          </Button>
        </form>

        {error && (
          <p role="alert" className="mt-3 text-danger">
            {error}
          </p>
        )}

        {created && (
          <div className="mt-4 rounded-lg bg-accent-soft p-3.5">
            <p className="font-semibold">
              Invite ready
              {created.email ? ` for ${created.email}` : ""}
            </p>
            <p className="mt-1 text-[15px] [overflow-wrap:anywhere]">
              {created.url}
            </p>
            <Button
              size="sm"
              className="mt-3 w-full"
              onClick={() => copy(created.url)}
            >
              {copied ? "Copied" : "Copy link"}
            </Button>
            {created.email && (
              <p className="mt-2 text-sm text-muted">
                We can't send emails yet, so send them the link yourself.
              </p>
            )}
          </div>
        )}

        {invites.length > 0 && (
          <section className="mt-7">
            <h2 className="text-lg">Unused invites</h2>
            <ul className="mt-1 divide-y divide-border">
              {invites.map((invite) => (
                <li key={invite.id} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate">/invite/{invite.code}</p>
                    <p
                      suppressHydrationWarning
                      className="truncate text-sm text-muted"
                    >
                      {invite.email ? `${invite.email}, ` : ""}
                      created {relativeTime(invite.createdAt)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await revokeInviteAction(invite.id);
                        return undefined;
                      })
                    }
                  >
                    Revoke
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

function ListHeading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-10 items-center justify-between pl-2.5">
      <h2 className="text-lg">{title}</h2>
      {children}
    </div>
  );
}

function Person({ user, detail }: { user: PublicUser; detail: string }) {
  return (
    <>
      <Avatar
        seed={user.avatarSeed}
        name={user.displayName}
        icon={user.avatarIcon}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{user.displayName}</span>
        <span
          // "59m ago" can become "1h ago" between the server and here.
          suppressHydrationWarning
          className="block truncate text-[15px] text-muted"
        >
          {detail}
        </span>
      </span>
    </>
  );
}
