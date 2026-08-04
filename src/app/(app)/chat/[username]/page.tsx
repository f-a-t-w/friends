import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  getOrCreateConversation,
  listMessages,
  markConversationRead,
} from "@/lib/chat";
import { requireSession } from "@/lib/session";
import { publicUserColumns } from "@/lib/users";
import { Thread } from "./thread";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return { title: `Chat with @${username}` };
}

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const session = await requireSession();
  const { username } = await params;

  const [other] = await db
    .select(publicUserColumns)
    .from(users)
    .where(eq(users.username, username.toLowerCase()))
    .limit(1);
  if (!other) notFound();

  // Returns null unless the two are accepted friends — this is the
  // authorization check for the whole conversation.
  const conversation = await getOrCreateConversation(session.user.id, other.id);
  if (!conversation) {
    return (
      <div className="grid h-full place-items-center px-6">
        <div className="max-w-sm text-center">
          <Avatar seed={other.avatarSeed} name={other.displayName} size={56} />
          <p className="mt-3 text-sm font-medium text-foreground">
            You're not connected to {other.displayName}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            You can only message people you're friends with.
          </p>
          <Link
            href="/friends"
            className="mt-4 inline-flex h-9 items-center rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Go to connections
          </Link>
        </div>
      </div>
    );
  }

  const messages = await listMessages(conversation.id, session.user.id);
  await markConversationRead(conversation.id, session.user.id);

  return (
    <Thread
      conversationId={conversation.id}
      other={other}
      initialMessages={messages}
    />
  );
}
