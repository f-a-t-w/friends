"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import {
  Button,
  Card,
  cn,
  EmptyState,
  Spinner,
} from "@/components/ui/controls";
import { relativeTime } from "@/lib/format";
import type { PublicUser } from "@/lib/users";
import {
  cancelRequestAction,
  createInviteAction,
  removeFriendAction,
  respondAction,
  revokeInviteAction,
  type SearchResult,
  searchUsersAction,
  sendRequestAction,
} from "./actions";

type PendingRow = PublicUser & { friendshipId: string; createdAt: number };
type InviteRow = {
  id: string;
  code: string;
  email: string | null;
  createdAt: number;
};

const TABS = ["friends", "requests", "find", "invites"] as const;
type Tab = (typeof TABS)[number];

export function FriendsView({
  friends,
  incoming,
  outgoing,
  invites,
}: {
  friends: PublicUser[];
  incoming: PendingRow[];
  outgoing: PendingRow[];
  invites: InviteRow[];
}) {
  const [tab, setTab] = useState<Tab>(
    incoming.length > 0 ? "requests" : "friends",
  );

  const labels: Record<Tab, string> = {
    friends: `Friends${friends.length ? ` · ${friends.length}` : ""}`,
    requests: `Requests${incoming.length ? ` · ${incoming.length}` : ""}`,
    find: "Find people",
    invites: "Invite",
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8 sm:px-6">
        <header>
          <h1 className="text-xl font-semibold tracking-tight">Connections</h1>
          <p className="mt-1 text-[13px] text-muted">
            Only accepted friends can see your approximate location.
          </p>
        </header>

        <div className="flex gap-1 overflow-x-auto rounded-lg border border-border bg-surface/60 p-1">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-current={tab === t ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
                tab === t
                  ? "bg-white/10 text-foreground"
                  : "text-muted hover:text-foreground",
              )}
            >
              {labels[t]}
            </button>
          ))}
        </div>

        {tab === "friends" && <FriendList friends={friends} />}
        {tab === "requests" && (
          <RequestLists incoming={incoming} outgoing={outgoing} />
        )}
        {tab === "find" && <FindPeople />}
        {tab === "invites" && <InvitePanel invites={invites} />}
      </div>
    </div>
  );
}

function FriendList({ friends }: { friends: PublicUser[] }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();

  if (friends.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No friends yet"
          description="Find people by username or email, or send an invite link to someone who isn't here yet."
        />
      </Card>
    );
  }

  return (
    <Card className="divide-y divide-border">
      {friends.map((friend) => (
        <Row key={friend.id} user={friend}>
          <Link
            href={`/chat/${friend.username}`}
            className="flex h-8 items-center rounded-lg border border-border-strong bg-surface-raised px-3 text-[13px] font-medium text-foreground transition-colors hover:border-accent/60"
          >
            Message
          </Link>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() =>
              startTransition(async () => {
                await removeFriendAction(friend.id);
                router.refresh();
              })
            }
          >
            Remove
          </Button>
        </Row>
      ))}
    </Card>
  );
}

function RequestLists({
  incoming,
  outgoing,
}: {
  incoming: PendingRow[];
  outgoing: PendingRow[];
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();

  if (incoming.length === 0 && outgoing.length === 0) {
    return (
      <Card>
        <EmptyState
          title="Nothing pending"
          description="Friend requests you send or receive will appear here."
        />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {incoming.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="px-1 text-[13px] font-medium text-muted">
            Wants to connect
          </h2>
          <Card className="divide-y divide-border">
            {incoming.map((row) => (
              <Row
                key={row.friendshipId}
                user={row}
                meta={relativeTime(row.createdAt)}
              >
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    startTransition(async () => {
                      await respondAction(row.friendshipId, "accepted");
                      router.refresh();
                    })
                  }
                >
                  Accept
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    startTransition(async () => {
                      await respondAction(row.friendshipId, "declined");
                      router.refresh();
                    })
                  }
                >
                  Decline
                </Button>
              </Row>
            ))}
          </Card>
        </div>
      )}

      {outgoing.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="px-1 text-[13px] font-medium text-muted">
            Sent by you
          </h2>
          <Card className="divide-y divide-border">
            {outgoing.map((row) => (
              <Row
                key={row.friendshipId}
                user={row}
                meta={relativeTime(row.createdAt)}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    startTransition(async () => {
                      await cancelRequestAction(row.friendshipId);
                      router.refresh();
                    })
                  }
                >
                  Cancel
                </Button>
              </Row>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}

function FindPeople() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, startSearch] = useTransition();
  const [busy, startAction] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      startSearch(async () => setResults(await searchUsersAction(query)));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="flex flex-col gap-3">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Username, name, or full email address"
        aria-label="Search for people"
        className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground placeholder:text-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/50"
      />
      <p className="px-1 text-xs text-faint">
        Names and usernames match as you type. Email has to be exact — that
        keeps the search from being used to harvest addresses.
      </p>

      {notice && <p className="px-1 text-[13px] text-muted">{notice}</p>}
      {searching && <p className="px-1 text-xs text-faint">Searching…</p>}

      {results.length > 0 && (
        <Card className="divide-y divide-border">
          {results.map((user) => (
            <Row key={user.id} user={user}>
              {user.connection === "self" ? (
                <span className="text-xs text-faint">That's you</span>
              ) : user.connection === "friends" ? (
                <span className="text-xs text-success">Connected</span>
              ) : user.connection === "outgoing" ? (
                <span className="text-xs text-faint">Request sent</span>
              ) : user.connection === "incoming" ? (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    startAction(async () => {
                      await sendRequestAction(user.id);
                      setNotice(
                        `You and ${user.displayName} are now connected.`,
                      );
                      setResults(await searchUsersAction(query));
                      router.refresh();
                    })
                  }
                >
                  Accept
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    startAction(async () => {
                      const result = await sendRequestAction(user.id);
                      setNotice(
                        result.ok
                          ? result.state === "accepted"
                            ? `You and ${user.displayName} are now connected.`
                            : `Request sent to ${user.displayName}.`
                          : (result.message ??
                              "That request couldn't be sent."),
                      );
                      setResults(await searchUsersAction(query));
                      router.refresh();
                    })
                  }
                >
                  Add
                </Button>
              )}
            </Row>
          ))}
        </Card>
      )}

      {query.trim().length >= 2 && !searching && results.length === 0 && (
        <Card>
          <EmptyState
            title="Nobody found"
            description="They might not have an account yet — send them an invite link from the Invite tab."
          />
        </Card>
      )}
    </div>
  );
}

function InvitePanel({ invites }: { invites: InviteRow[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [created, setCreated] = useState<{
    url: string;
    email?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startAction] = useTransition();
  const [copied, setCopied] = useState(false);

  function create() {
    setError(null);
    startAction(async () => {
      const result = await createInviteAction(email);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCreated({ url: result.url, email: result.email });
      setEmail("");
      router.refresh();
    });
  }

  async function copy(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <h2 className="text-[15px] font-semibold">Invite someone</h2>
        <p className="mt-1 text-[13px] text-muted">
          Creates a link that connects you automatically when they sign up.
          Share it anywhere — message, email, whatever you already use.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Their email (optional)"
            type="email"
            aria-label="Email address to invite"
            className="h-10 flex-1 rounded-lg border border-border bg-surface px-3 text-sm text-foreground placeholder:text-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/50"
          />
          <Button onClick={create} disabled={busy}>
            {busy && <Spinner />}
            Create invite link
          </Button>
        </div>

        {error && (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            {error}
          </p>
        )}

        {created && (
          <div className="mt-4 rounded-lg border border-accent/40 bg-accent-soft p-3">
            <p className="text-[13px] font-medium text-foreground">
              Invite ready
              {created.email ? ` for ${created.email}` : ""}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-background/60 px-2 py-1.5 font-mono text-xs text-muted">
                {created.url}
              </code>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => copy(created.url)}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            {created.email && (
              <p className="mt-2 text-xs text-faint">
                No mail is actually sent in this build — the message was printed
                to the server console, so send the link yourself for now.
              </p>
            )}
          </div>
        )}
      </Card>

      {invites.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="px-1 text-[13px] font-medium text-muted">
            Unused invites
          </h2>
          <Card className="divide-y divide-border">
            {invites.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[13px] text-foreground">
                    /invite/{invite.code}
                  </p>
                  <p className="text-xs text-faint">
                    {invite.email ? `${invite.email} · ` : ""}
                    created {relativeTime(invite.createdAt)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    startAction(async () => {
                      await revokeInviteAction(invite.id);
                      router.refresh();
                    })
                  }
                >
                  Revoke
                </Button>
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}

function Row({
  user,
  meta,
  children,
}: {
  user: PublicUser;
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Avatar seed={user.avatarSeed} name={user.displayName} size={38} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-foreground">
          {user.displayName}
        </p>
        <p className="truncate text-xs text-faint">
          @{user.username}
          {meta ? ` · ${meta}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </div>
  );
}
