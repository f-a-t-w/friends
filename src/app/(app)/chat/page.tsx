import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Card, EmptyState } from "@/components/ui/controls";
import { listConversations } from "@/lib/chat";
import { relativeTime } from "@/lib/format";
import { listFriends } from "@/lib/friends";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Chat" };

export default async function ChatIndexPage() {
  const session = await requireSession();
  const [conversations, friends] = await Promise.all([
    listConversations(session.user.id),
    listFriends(session.user.id),
  ]);

  const talkedTo = new Set(conversations.map((c) => c.other.id));
  const rest = friends.filter((f) => !talkedTo.has(f.id));

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8 sm:px-6">
        <header>
          <h1 className="text-xl font-semibold tracking-tight">Chat</h1>
          <p className="mt-1 text-[13px] text-muted">
            Direct messages with the people you're connected to.
          </p>
        </header>

        {conversations.length === 0 && friends.length === 0 ? (
          <Card>
            <EmptyState
              title="No one to talk to yet"
              description="Add a few friends and your conversations will show up here."
            />
          </Card>
        ) : (
          <>
            {conversations.length > 0 && (
              <Card className="divide-y divide-border">
                {conversations.map((conversation) => (
                  <Link
                    key={conversation.conversationId}
                    href={`/chat/${conversation.other.username}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/5"
                  >
                    <Avatar
                      seed={conversation.other.avatarSeed}
                      name={conversation.other.displayName}
                      size={40}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-[13px] font-medium text-foreground">
                          {conversation.other.displayName}
                        </p>
                        {conversation.lastMessageAt && (
                          <span className="shrink-0 text-[11px] text-faint">
                            {relativeTime(conversation.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted">
                        {conversation.lastMessage ?? "No messages yet"}
                      </p>
                    </div>
                    {conversation.unread > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white">
                        {conversation.unread}
                      </span>
                    )}
                  </Link>
                ))}
              </Card>
            )}

            {rest.length > 0 && (
              <div className="flex flex-col gap-2">
                <h2 className="px-1 text-[13px] font-medium text-muted">
                  Start a conversation
                </h2>
                <Card className="divide-y divide-border">
                  {rest.map((friend) => (
                    <Link
                      key={friend.id}
                      href={`/chat/${friend.username}`}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/5"
                    >
                      <Avatar
                        seed={friend.avatarSeed}
                        name={friend.displayName}
                        size={34}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-foreground">
                          {friend.displayName}
                        </p>
                        <p className="truncate text-xs text-faint">
                          @{friend.username}
                        </p>
                      </div>
                    </Link>
                  ))}
                </Card>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
