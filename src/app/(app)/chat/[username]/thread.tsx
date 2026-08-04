"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { cn, Spinner } from "@/components/ui/controls";
import type { ChatMessage } from "@/lib/chat";
import { dayLabel, timeOfDay } from "@/lib/format";
import type { PublicUser } from "@/lib/users";
import { markReadAction, sendMessageAction } from "./actions";

const POLL_INTERVAL_MS = 4000;

export function Thread({
  conversationId,
  other,
  initialMessages,
}: {
  conversationId: string;
  other: PublicUser;
  initialMessages: ChatMessage[];
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Poll for the other side's messages. No sockets in this build; the message
  // table and this endpoint are already shaped for a realtime upgrade.
  useEffect(() => {
    let cancelled = false;

    async function poll() {
      if (document.visibilityState !== "visible") return;
      const latest = messagesRef.current.at(-1)?.createdAt;
      try {
        const url = new URL(
          `/api/chat/${conversationId}/messages`,
          window.location.origin,
        );
        if (latest) url.searchParams.set("since", String(latest));

        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { messages: ChatMessage[] };
        if (cancelled || data.messages.length === 0) return;

        setMessages((current) => {
          const seen = new Set(current.map((m) => m.id));
          const fresh = data.messages.filter((m) => !seen.has(m.id));
          return fresh.length ? [...current, ...fresh] : current;
        });
        void markReadAction(conversationId);
      } catch {
        // Transient failure — the next tick will pick it up.
      }
    }

    const timer = setInterval(poll, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [conversationId]);

  // `messages` is the trigger, not a value read inside the effect. It is
  // referentially stable across polls that return nothing new (the updater
  // returns the same array), so this only fires on a real change.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional trigger
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;

    setSending(true);
    setDraft("");
    const result = await sendMessageAction(conversationId, body);
    if (result.ok) {
      setMessages((current) => [...current, result.message]);
    } else {
      setDraft(body);
    }
    setSending(false);
  }

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col px-4 sm:px-6">
      <header className="flex shrink-0 items-center gap-3 py-4">
        <Link
          href="/chat"
          aria-label="Back to conversations"
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-white/5 hover:text-foreground"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M10 3L5 8l5 5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <Avatar seed={other.avatarSeed} name={other.displayName} size={36} />
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-foreground">
            {other.displayName}
          </p>
          <p className="truncate text-xs text-faint">@{other.username}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {messages.length === 0 ? (
          <p className="py-12 text-center text-[13px] text-faint">
            No messages yet. Say hello.
          </p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {messages.map((message, index) => {
              const previous = messages[index - 1];
              const newDay =
                !previous ||
                new Date(previous.createdAt).toDateString() !==
                  new Date(message.createdAt).toDateString();

              return (
                <li key={message.id} className="contents">
                  {newDay && (
                    <div className="my-3 text-center text-[11px] uppercase tracking-wide text-faint">
                      {dayLabel(message.createdAt)}
                    </div>
                  )}
                  <div
                    className={cn(
                      "flex",
                      message.mine ? "justify-end" : "justify-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[78%] rounded-2xl px-3.5 py-2",
                        message.mine
                          ? "rounded-br-sm bg-accent text-white"
                          : "rounded-bl-sm bg-surface-raised text-foreground",
                      )}
                    >
                      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                        {message.body}
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 text-right text-[10px]",
                          message.mine ? "text-white/60" : "text-faint",
                        )}
                      >
                        {timeOfDay(message.createdAt)}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={send} className="flex shrink-0 gap-2 pb-5">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message ${other.displayName}…`}
          aria-label="Message"
          maxLength={2000}
          className="h-11 flex-1 rounded-full border border-border bg-surface px-4 text-sm text-foreground placeholder:text-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/50"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label="Send message"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-white transition-colors hover:bg-accent-hover disabled:opacity-40"
        >
          {sending ? (
            <Spinner />
          ) : (
            <svg width="17" height="17" viewBox="0 0 17 17" aria-hidden="true">
              <path
                d="M2 8.5h11M9 4l4.5 4.5L9 13"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>
      </form>
    </div>
  );
}
