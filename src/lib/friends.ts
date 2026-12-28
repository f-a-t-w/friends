import "server-only";

import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db, type Executor } from "@/db";
import { blocks, type Friendship, friendships, users } from "@/db/schema";
import { type PublicUser, publicUserColumns } from "@/lib/users";

export type ConnectionState =
  | { kind: "none" }
  | { kind: "friends"; friendshipId: string }
  | { kind: "incoming"; friendshipId: string }
  | { kind: "outgoing"; friendshipId: string }
  | { kind: "declined"; friendshipId: string }
  | { kind: "self" };

/** How long someone who was declined has to wait before asking again. */
const DECLINED_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

/** The pair, whichever of them asked. */
function between(a: string, b: string) {
  return or(
    and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)),
    and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a)),
  );
}

/** Finds the single row connecting two users, in whichever direction. */
export async function friendshipBetween(
  a: string,
  b: string,
): Promise<Friendship | undefined> {
  return db.query.friendships.findFirst({ where: between(a, b) });
}

/** Whether either of them has blocked the other. */
export async function isBlockedBetween(
  a: string,
  b: string,
  tx: Executor = db,
): Promise<boolean> {
  const rows = await tx
    .select({ blockerId: blocks.blockerId })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
        and(eq(blocks.blockerId, b), eq(blocks.blockedId, a)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Makes two people friends, whatever was between them before. Callers must have
 * the consent of both.
 */
export async function connect(tx: Executor, fromId: string, toId: string) {
  const accepted = { status: "accepted" as const, respondedAt: new Date() };
  await tx
    .insert(friendships)
    .values({ requesterId: fromId, addresseeId: toId, ...accepted })
    .onConflictDoNothing();
  // For when there already was a row: an open or declined request.
  await tx.update(friendships).set(accepted).where(between(fromId, toId));
}

export async function connectionState(
  viewerId: string,
  otherId: string,
): Promise<ConnectionState> {
  if (viewerId === otherId) return { kind: "self" };

  const row = await friendshipBetween(viewerId, otherId);
  if (!row) return { kind: "none" };

  if (row.status === "accepted") {
    return { kind: "friends", friendshipId: row.id };
  }
  if (row.status === "pending") {
    return row.requesterId === viewerId
      ? { kind: "outgoing", friendshipId: row.id }
      : { kind: "incoming", friendshipId: row.id };
  }
  return { kind: "declined", friendshipId: row.id };
}

export async function areFriends(a: string, b: string): Promise<boolean> {
  const row = await friendshipBetween(a, b);
  return row?.status === "accepted";
}

export type RequestResult =
  | { ok: true; state: "sent" | "accepted" }
  | { ok: false; message: string };

/**
 * Sends a request, or accepts an existing one if the other person already asked
 * — so two people requesting each other end up connected rather than deadlocked
 * on two pending rows.
 */
export async function sendFriendRequest(
  fromId: string,
  toId: string,
): Promise<RequestResult> {
  if (fromId === toId) {
    return { ok: false, message: "You can't add yourself." };
  }

  if (await isBlockedBetween(fromId, toId)) {
    return { ok: false, message: "That request can't be sent." };
  }

  const existing = await friendshipBetween(fromId, toId);

  if (!existing) {
    const created = await db
      .insert(friendships)
      .values({ requesterId: fromId, addresseeId: toId, status: "pending" })
      .onConflictDoNothing()
      .returning({ id: friendships.id });
    return created.length > 0
      ? { ok: true, state: "sent" }
      : { ok: false, message: "They just sent you a request. Try again." };
  }

  if (existing.status === "accepted") {
    return { ok: false, message: "You're already connected." };
  }

  if (existing.status === "pending") {
    if (existing.requesterId === fromId) {
      return { ok: false, message: "Request already sent." };
    }
    return (await respondToRequest(fromId, existing.id, "accepted"))
      ? { ok: true, state: "accepted" }
      : { ok: false, message: "That request is no longer open." };
  }

  // Declined. Whoever said no can still change their mind and ask, but the
  // person they turned down has to wait.
  const since = existing.respondedAt?.getTime() ?? 0;
  if (
    existing.requesterId === fromId &&
    Date.now() - since < DECLINED_COOLDOWN_MS
  ) {
    return { ok: false, message: "You can't send them another request yet." };
  }
  const reopened = await db
    .update(friendships)
    .set({
      status: "pending",
      requesterId: fromId,
      addresseeId: toId,
      createdAt: new Date(),
      respondedAt: null,
    })
    .where(
      and(eq(friendships.id, existing.id), eq(friendships.status, "declined")),
    )
    .returning({ id: friendships.id });
  return reopened.length > 0
    ? { ok: true, state: "sent" }
    : { ok: false, message: "That request can't be sent." };
}

/** Only the addressee of a pending request may accept or decline it. */
export async function respondToRequest(
  userId: string,
  friendshipId: string,
  response: "accepted" | "declined",
): Promise<boolean> {
  const result = await db
    .update(friendships)
    .set({ status: response, respondedAt: new Date() })
    .where(
      and(
        eq(friendships.id, friendshipId),
        eq(friendships.addresseeId, userId),
        eq(friendships.status, "pending"),
      ),
    )
    .returning({ id: friendships.id });
  return result.length > 0;
}

/** Cancels an outgoing request the caller sent. */
export async function cancelRequest(userId: string, friendshipId: string) {
  await db
    .delete(friendships)
    .where(
      and(
        eq(friendships.id, friendshipId),
        eq(friendships.requesterId, userId),
        eq(friendships.status, "pending"),
      ),
    );
}

/**
 * Ends a friendship. Leaves a declined request alone: deleting that would let
 * the person who was turned down skip the wait and ask again.
 */
export async function removeFriend(userId: string, otherId: string) {
  await db
    .delete(friendships)
    .where(and(between(userId, otherId), eq(friendships.status, "accepted")));
}

/**
 * Ends any connection and stops the other person from making a new one, by
 * request or by invite. They aren't told.
 */
export async function blockUser(userId: string, otherId: string) {
  if (userId === otherId) return;
  await db.transaction(async (tx) => {
    await tx
      .insert(blocks)
      .values({ blockerId: userId, blockedId: otherId })
      .onConflictDoNothing();
    await tx.delete(friendships).where(between(userId, otherId));
  });
}

export async function unblockUser(userId: string, otherId: string) {
  await db
    .delete(blocks)
    .where(and(eq(blocks.blockerId, userId), eq(blocks.blockedId, otherId)));
}

export async function listBlocked(userId: string): Promise<PublicUser[]> {
  return db
    .select(publicUserColumns)
    .from(blocks)
    .innerJoin(users, eq(users.id, blocks.blockedId))
    .where(eq(blocks.blockerId, userId))
    .orderBy(users.displayName);
}

export async function friendIds(userId: string): Promise<string[]> {
  const rows = await db
    .select({
      requesterId: friendships.requesterId,
      addresseeId: friendships.addresseeId,
    })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(
          eq(friendships.requesterId, userId),
          eq(friendships.addresseeId, userId),
        ),
      ),
    );

  return rows.map((r) =>
    r.requesterId === userId ? r.addresseeId : r.requesterId,
  );
}

export async function listFriends(userId: string): Promise<PublicUser[]> {
  const ids = await friendIds(userId);
  if (ids.length === 0) return [];
  return db
    .select(publicUserColumns)
    .from(users)
    .where(inArray(users.id, ids))
    .orderBy(users.displayName);
}

export type PendingRequest = PublicUser & {
  friendshipId: string;
  createdAt: Date;
};

export async function listIncomingRequests(
  userId: string,
): Promise<PendingRequest[]> {
  return db
    .select({
      ...publicUserColumns,
      friendshipId: friendships.id,
      createdAt: friendships.createdAt,
    })
    .from(friendships)
    .innerJoin(users, eq(users.id, friendships.requesterId))
    .where(
      and(
        eq(friendships.addresseeId, userId),
        eq(friendships.status, "pending"),
      ),
    )
    .orderBy(desc(friendships.createdAt));
}

export async function listOutgoingRequests(
  userId: string,
): Promise<PendingRequest[]> {
  return db
    .select({
      ...publicUserColumns,
      friendshipId: friendships.id,
      createdAt: friendships.createdAt,
    })
    .from(friendships)
    .innerJoin(users, eq(users.id, friendships.addresseeId))
    .where(
      and(
        eq(friendships.requesterId, userId),
        eq(friendships.status, "pending"),
      ),
    )
    .orderBy(desc(friendships.createdAt));
}

export async function countIncomingRequests(userId: string): Promise<number> {
  const rows = await db
    .select({ id: friendships.id })
    .from(friendships)
    .where(
      and(
        eq(friendships.addresseeId, userId),
        eq(friendships.status, "pending"),
      ),
    );
  return rows.length;
}
