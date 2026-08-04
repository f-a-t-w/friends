import "server-only";

import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { type Friendship, friendships, users } from "@/db/schema";
import { type PublicUser, publicUserColumns } from "@/lib/users";

export type ConnectionState =
  | { kind: "none" }
  | { kind: "friends"; friendshipId: string }
  | { kind: "incoming"; friendshipId: string }
  | { kind: "outgoing"; friendshipId: string }
  | { kind: "declined"; friendshipId: string }
  | { kind: "self" };

/** Finds the single row connecting two users, in whichever direction. */
export async function friendshipBetween(
  a: string,
  b: string,
): Promise<Friendship | undefined> {
  return db.query.friendships.findFirst({
    where: or(
      and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)),
      and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a)),
    ),
  });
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

  const existing = await friendshipBetween(fromId, toId);

  if (existing) {
    if (existing.status === "accepted") {
      return { ok: false, message: "You're already connected." };
    }
    if (existing.status === "blocked") {
      return { ok: false, message: "That request can't be sent." };
    }
    if (existing.status === "pending") {
      if (existing.requesterId === fromId) {
        return { ok: false, message: "Request already sent." };
      }
      await db
        .update(friendships)
        .set({ status: "accepted", respondedAt: new Date() })
        .where(eq(friendships.id, existing.id));
      return { ok: true, state: "accepted" };
    }
    // Previously declined — let them try again by reopening the same row.
    await db
      .update(friendships)
      .set({
        status: "pending",
        requesterId: fromId,
        addresseeId: toId,
        createdAt: new Date(),
        respondedAt: null,
      })
      .where(eq(friendships.id, existing.id));
    return { ok: true, state: "sent" };
  }

  await db
    .insert(friendships)
    .values({ requesterId: fromId, addresseeId: toId, status: "pending" });
  return { ok: true, state: "sent" };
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

export async function removeFriend(userId: string, otherId: string) {
  const row = await friendshipBetween(userId, otherId);
  if (!row) return;
  await db.delete(friendships).where(eq(friendships.id, row.id));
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
