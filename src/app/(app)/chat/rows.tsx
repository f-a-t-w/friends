import { Avatar } from "@/components/ui/avatar";
import type { ConversationSummary } from "@/lib/chat";
import { relativeTime } from "@/lib/format";
import type { PublicUser } from "@/lib/users";

// Row contents only. The chat panel wraps them in links.

export function ConversationRow({
  conversation,
}: {
  conversation: ConversationSummary;
}) {
  const { other, lastMessage, lastMessageAt, unread } = conversation;
  return (
    <>
      <Avatar
        seed={other.avatarSeed}
        name={other.displayName}
        icon={other.avatarIcon}
        size={48}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate font-semibold">{other.displayName}</p>
          {lastMessageAt && (
            <span className="shrink-0 text-sm text-faint">
              {relativeTime(lastMessageAt)}
            </span>
          )}
        </div>
        <p className="truncate text-[15px] text-muted">
          {lastMessage ?? "No messages yet"}
        </p>
      </div>
      {unread > 0 && (
        <span className="min-w-5 shrink-0 rounded-full bg-badge px-1.5 text-center text-sm font-bold leading-5 tabular-nums">
          {unread}
          <span className="sr-only"> unread</span>
        </span>
      )}
    </>
  );
}

export function ContactRow({ friend }: { friend: PublicUser }) {
  return (
    <>
      <Avatar
        seed={friend.avatarSeed}
        name={friend.displayName}
        icon={friend.avatarIcon}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{friend.displayName}</p>
        <p className="truncate text-sm text-faint">@{friend.username}</p>
      </div>
    </>
  );
}
