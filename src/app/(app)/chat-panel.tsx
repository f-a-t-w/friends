"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, cn, EmptyState, Spinner } from "@/components/ui/controls";
import type { ChatMessage, ChatOverview } from "@/lib/chat";
import type { PublicUser } from "@/lib/users";
import { markReadAction } from "./chat/[username]/actions";
import { Thread } from "./chat/[username]/thread";
import { ContactRow, ConversationRow } from "./chat/rows";
import { PANEL_ICON_BUTTON, PanelHeader } from "./panel";

const LIST_POLL_INTERVAL_MS = 10_000;

/** The list of conversations. `Conversation` below shows a single one. */
export function ConversationList() {
  const [overview, setOverview] = useState<ChatOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` retries
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch("/api/chat/conversations", {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`Chat list failed: ${res.status}`);
        const data = (await res.json()) as ChatOverview;
        if (cancelled) return;
        setOverview(data);
        setFailed(false);
      } catch {
        // Only shown when there is no earlier list to keep on screen.
        if (!cancelled) setFailed(true);
      }
    }
    function refresh() {
      if (document.visibilityState === "visible") void load();
    }

    void load();
    const timer = setInterval(refresh, LIST_POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [attempt]);

  return (
    <>
      <PanelHeader title="Chat" />
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
        {overview ? (
          <OverviewRows overview={overview} />
        ) : failed ? (
          <LoadFailed
            title="Couldn't load your conversations"
            onRetry={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <Loading label="Loading conversations…" />
        )}
      </div>
    </>
  );
}

function OverviewRows({
  overview: { conversations, newContacts },
}: {
  overview: ChatOverview;
}) {
  const rowClass =
    "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-hover";

  if (conversations.length === 0 && newContacts.length === 0) {
    return (
      <EmptyState
        title="No one to talk to yet"
        description="Add a few friends and your conversations will show up here."
        action={
          <Link
            href="/friends"
            className="inline-flex h-11 items-center rounded-lg bg-accent px-4 font-semibold text-white transition-colors hover:bg-accent-hover"
          >
            Find friends
          </Link>
        }
      />
    );
  }

  return (
    <>
      {conversations.length > 0 && (
        <ul aria-label="Conversations">
          {conversations.map((conversation) => (
            <li key={conversation.conversationId}>
              <Link
                href={`/chat/${conversation.other.username}`}
                className={rowClass}
              >
                <ConversationRow conversation={conversation} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {newContacts.length > 0 && (
        <>
          <h2 className="px-2.5 pb-1 pt-5 text-lg">Start a conversation</h2>
          <ul>
            {newContacts.map((friend) => (
              <li key={friend.id}>
                <Link href={`/chat/${friend.username}`} className={rowClass}>
                  <ContactRow friend={friend} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

type OpenedConversation = {
  conversationId: string;
  other: PublicUser;
  messages: ChatMessage[];
};

type ConversationState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "refused" }
  | { status: "ready"; data: OpenedConversation };

export function Conversation({ username }: { username: string }) {
  const [state, setState] = useState<ConversationState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` retries
  useEffect(() => {
    let cancelled = false;

    async function open() {
      try {
        const res = await fetch("/api/chat/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username }),
        });
        if (cancelled) return;
        if (res.status === 403 || res.status === 404) {
          setState({ status: "refused" });
          return;
        }
        if (!res.ok) throw new Error(`Opening chat failed: ${res.status}`);
        const data = (await res.json()) as OpenedConversation;
        if (!cancelled) setState({ status: "ready", data });
      } catch {
        if (!cancelled) setState({ status: "failed" });
      }
    }

    void open();
    return () => {
      cancelled = true;
    };
  }, [username, attempt]);

  const conversationId =
    state.status === "ready" ? state.data.conversationId : null;

  useEffect(() => {
    if (!conversationId) return;
    // On touch devices focusing the field would throw up the keyboard over the
    // messages. Focus stays on the panel there, and also if it has moved on.
    const input = inputRef.current;
    const focusInPanel = input
      ?.closest("section")
      ?.contains(document.activeElement);
    if (focusInPanel && window.matchMedia("(pointer: fine)").matches) {
      input?.focus({ preventScroll: true });
    }
    markReadAction(conversationId).catch(() => {
      // Stays unread; reopening the conversation tries again.
    });
  }, [conversationId]);

  const other = state.status === "ready" ? state.data.other : null;

  return (
    <>
      <PanelHeader
        title={other?.displayName ?? `@${username}`}
        leading={
          <>
            <Link
              href="/chat"
              aria-label="Back to conversations"
              className={cn(PANEL_ICON_BUTTON, "-ml-3")}
            >
              <ChevronLeft size={22} aria-hidden="true" />
            </Link>
            {other && (
              <Avatar
                seed={other.avatarSeed}
                name={other.displayName}
                icon={other.avatarIcon}
              />
            )}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col px-3">
        {state.status === "ready" ? (
          <Thread
            conversationId={state.data.conversationId}
            other={state.data.other}
            initialMessages={state.data.messages}
            inputRef={inputRef}
          />
        ) : state.status === "refused" ? (
          <EmptyState
            title={`You're not connected to @${username}`}
            description="You can only message people you're friends with."
          />
        ) : state.status === "failed" ? (
          <LoadFailed
            title="Couldn't open this conversation"
            onRetry={() => {
              setState({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <Loading label="Loading messages…" />
        )}
      </div>
    </>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <output className="flex items-center justify-center gap-2.5 py-14 text-muted">
      <Spinner />
      {label}
    </output>
  );
}

function LoadFailed({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert">
      <EmptyState
        title={title}
        description="Check your connection and try again."
        action={
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    </div>
  );
}
