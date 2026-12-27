"use client";

import { type Ref, useEffect, useRef, useState } from "react";
import { cn, INPUT_CLASS, Spinner } from "@/components/ui/controls";
import type { ChatMessage } from "@/lib/chat";
import { dayLabel, timeOfDay } from "@/lib/format";
import type { PublicUser } from "@/lib/users";
import { markReadAction, sendMessageAction } from "./actions";

const POLL_INTERVAL_MS = 4000;

/** Adds messages not already shown, keeping the thread in time order. */
function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const seen = new Set(current.map((m) => m.id));
  const fresh = incoming.filter((m) => !seen.has(m.id));
  if (fresh.length === 0) return current;
  return [...current, ...fresh].sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * The messages and composer of one conversation. The panel supplies the header.
 */
export function Thread({
  conversationId,
  other,
  initialMessages,
  inputRef,
}: {
  conversationId: string;
  other: PublicUser;
  initialMessages: ChatMessage[];
  inputRef?: Ref<HTMLInputElement>;
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // Newest message the server has handed us. Deliberately not advanced by our
  // own sends: the other person may have written just before one, and polling
  // from the later timestamp would skip their message.
  const sinceRef = useRef(initialMessages.at(-1)?.createdAt);

  // Poll for the other side's messages. No sockets in this build; the message
  // table and this endpoint are already shaped for a realtime upgrade.
  useEffect(() => {
    let cancelled = false;

    async function poll() {
      if (document.visibilityState !== "visible") return;
      const latest = sinceRef.current;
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

        sinceRef.current = data.messages.at(-1)?.createdAt;
        setMessages((current) => mergeMessages(current, data.messages));
        if (data.messages.some((m) => !m.mine)) {
          await markReadAction(conversationId);
        }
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
    const scroller = scrollerRef.current;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }, [messages]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;

    setSending(true);
    setSendFailed(false);
    setDraft("");
    // Rejects when offline or signed out; treat that like a refused send.
    const result = await sendMessageAction(conversationId, body).catch(
      () => null,
    );
    if (result?.ok) {
      setMessages((current) => mergeMessages(current, [result.message]));
    } else {
      // Give the text back, unless something new was typed in the meantime.
      setDraft((current) => current || body);
      setSendFailed(true);
    }
    setSending(false);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto pb-4">
        {messages.length === 0 ? (
          <p className="py-12 text-center text-muted">
            No messages yet. Say hello.
          </p>
        ) : (
          <ol aria-live="polite" className="flex flex-col gap-1.5">
            {messages.map((message, index) => {
              const previous = messages[index - 1];
              const newDay =
                !previous ||
                new Date(previous.createdAt).toDateString() !==
                  new Date(message.createdAt).toDateString();

              return (
                <li key={message.id} className="contents">
                  {newDay && (
                    <div className="my-3 text-center text-sm text-faint">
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
                        "max-w-[82%] rounded-xl px-3.5 py-2",
                        message.mine
                          ? "bg-accent text-white"
                          : "bg-surface-raised",
                      )}
                    >
                      <p className="whitespace-pre-wrap text-base [overflow-wrap:anywhere]">
                        {message.body}
                      </p>
                      <p
                        className={cn(
                          "text-right text-[13px]",
                          message.mine ? "text-white/80" : "text-faint",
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
      </div>

      {sendFailed && (
        <p role="alert" className="shrink-0 px-1 pb-2 text-[15px] text-danger">
          Message not sent. Check your connection and try again.
        </p>
      )}

      <form onSubmit={send} className="flex shrink-0 gap-2 pb-3">
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message ${other.displayName}…`}
          aria-label="Message"
          maxLength={2000}
          className={INPUT_CLASS}
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label="Send message"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-white transition-colors hover:bg-accent-hover disabled:opacity-40"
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
