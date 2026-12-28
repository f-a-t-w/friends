import "server-only";

import { and, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages, users } from "@/db/schema";
import { areFriends, friendIds, listFriends } from "@/lib/friends";
import { type PublicUser, publicUserColumns } from "@/lib/users";

/** Pairs are stored in lexicographic order so a conversation is unique. */
function orderPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export type ChatMessage = {
  id: string;
  body: string;
  createdAt: number;
  mine: boolean;
};

export async function findConversation(userId: string, otherId: string) {
  const [a, b] = orderPair(userId, otherId);
  return db.query.conversations.findFirst({
    where: and(eq(conversations.userAId, a), eq(conversations.userBId, b)),
  });
}

/**
 * Conversations only exist between accepted friends — this is the authorization
 * boundary for the whole chat feature.
 */
export async function getOrCreateConversation(userId: string, otherId: string) {
  if (userId === otherId) return null;
  if (!(await areFriends(userId, otherId))) return null;

  const existing = await findConversation(userId, otherId);
  if (existing) return existing;

  const [a, b] = orderPair(userId, otherId);
  const [created] = await db
    .insert(conversations)
    .values({ userAId: a, userBId: b })
    .onConflictDoNothing()
    .returning();

  // onConflictDoNothing returns nothing when another request won the race.
  return created ?? (await findConversation(userId, otherId)) ?? null;
}

export type OpenConversationResult =
  | { status: "not-found" }
  | { status: "not-friends"; other: PublicUser }
  | {
      status: "ok";
      conversationId: string;
      other: PublicUser;
      messages: ChatMessage[];
    };

/**
 * Everything needed to show the conversation with `username`, creating it on
 * first use. Refuses anyone who isn't an accepted friend. Doesn't mark anything
 * read: that's for the caller, once the messages are actually shown.
 */
export async function openConversation(
  userId: string,
  username: string,
): Promise<OpenConversationResult> {
  const [other] = await db
    .select(publicUserColumns)
    .from(users)
    .where(eq(users.username, username.toLowerCase()))
    .limit(1);
  if (!other) return { status: "not-found" };

  const conversation = await getOrCreateConversation(userId, other.id);
  if (!conversation) return { status: "not-friends", other };

  return {
    status: "ok",
    conversationId: conversation.id,
    other,
    messages: await listMessages(conversation.id, userId),
  };
}

/**
 * Confirms the caller is a participant and still a friend of the other person.
 * Never trust a conversation id: it stays valid after a friendship ends.
 */
export async function assertParticipant(
  conversationId: string,
  userId: string,
) {
  const conversation = await db.query.conversations.findFirst({
    where: eq(conversations.id, conversationId),
  });
  if (!conversation) return null;
  if (conversation.userAId !== userId && conversation.userBId !== userId) {
    return null;
  }
  const otherId = otherParticipant(conversation, userId);
  return (await areFriends(userId, otherId)) ? conversation : null;
}

export function otherParticipant(
  conversation: { userAId: string; userBId: string },
  userId: string,
) {
  return conversation.userAId === userId
    ? conversation.userBId
    : conversation.userAId;
}

export async function listMessages(
  conversationId: string,
  userId: string,
  since?: number,
): Promise<ChatMessage[]> {
  const rows = await db
    .select({
      id: messages.id,
      body: messages.body,
      createdAt: messages.createdAt,
      senderId: messages.senderId,
    })
    .from(messages)
    .where(
      since
        ? and(
            eq(messages.conversationId, conversationId),
            gt(messages.createdAt, new Date(since)),
          )
        : eq(messages.conversationId, conversationId),
    )
    .orderBy(messages.createdAt)
    .limit(500);

  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    createdAt: row.createdAt.getTime(),
    mine: row.senderId === userId,
  }));
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  body: string,
) {
  const trimmed = body.trim();
  if (!trimmed) return null;

  const [created] = await db
    .insert(messages)
    .values({ conversationId, senderId, body: trimmed.slice(0, 2000) })
    .returning();
  return created;
}

/** Marks everything the *other* person sent as read. */
export async function markConversationRead(
  conversationId: string,
  userId: string,
) {
  await db
    .update(messages)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(messages.conversationId, conversationId),
        ne(messages.senderId, userId),
        isNull(messages.readAt),
      ),
    );
}

/** Counts only friends' messages: nobody else's conversation can be opened. */
export async function countUnreadMessages(userId: string): Promise<number> {
  const friends = await friendIds(userId);
  if (friends.length === 0) return 0;

  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(
      and(
        inArray(messages.senderId, friends),
        isNull(messages.readAt),
        or(
          eq(conversations.userAId, userId),
          eq(conversations.userBId, userId),
        ),
      ),
    );
  return Number(rows[0]?.count ?? 0);
}

export type ConversationSummary = {
  conversationId: string;
  other: PublicUser;
  lastMessage: string | null;
  lastMessageAt: number | null;
  unread: number;
};

export async function listConversations(
  userId: string,
): Promise<ConversationSummary[]> {
  const [all, friends] = await Promise.all([
    db
      .select()
      .from(conversations)
      .where(
        or(
          eq(conversations.userAId, userId),
          eq(conversations.userBId, userId),
        ),
      ),
    friendIds(userId),
  ]);
  // Conversations with former friends are kept, but can't be opened.
  const rows = all.filter((row) =>
    friends.includes(otherParticipant(row, userId)),
  );
  if (rows.length === 0) return [];

  const otherIds = rows.map((row) => otherParticipant(row, userId));
  const people = await db
    .select(publicUserColumns)
    .from(users)
    .where(inArray(users.id, otherIds));
  const peopleById = new Map(people.map((p) => [p.id, p]));

  const summaries = await Promise.all(
    rows.map(async (row): Promise<ConversationSummary | null> => {
      const [last] = await db
        .select({ body: messages.body, createdAt: messages.createdAt })
        .from(messages)
        .where(eq(messages.conversationId, row.id))
        .orderBy(desc(messages.createdAt))
        .limit(1);

      const [unread] = await db
        .select({ count: sql<number>`count(*)` })
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, row.id),
            ne(messages.senderId, userId),
            isNull(messages.readAt),
          ),
        );

      const other = peopleById.get(otherParticipant(row, userId));
      if (!other) return null;

      return {
        conversationId: row.id,
        other,
        lastMessage: last?.body ?? null,
        lastMessageAt: last?.createdAt.getTime() ?? null,
        unread: Number(unread?.count ?? 0),
      };
    }),
  );

  return summaries
    .filter((s) => s !== null)
    .sort((a, b) => (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0));
}

export type ChatOverview = {
  conversations: ConversationSummary[];
  /** Friends with no conversation yet. */
  newContacts: PublicUser[];
};

export async function getChatOverview(userId: string): Promise<ChatOverview> {
  const [summaries, friends] = await Promise.all([
    listConversations(userId),
    listFriends(userId),
  ]);
  const talkedTo = new Set(summaries.map((c) => c.other.id));
  return {
    conversations: summaries,
    newContacts: friends.filter((f) => !talkedTo.has(f.id)),
  };
}
