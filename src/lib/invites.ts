import "server-only";

import { randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { friendships, type Invite, invites, users } from "@/db/schema";
import { publicUserColumns } from "@/lib/users";

/** URL-safe, unambiguous, ~48 bits of entropy. */
function generateCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(10);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

export async function createInvite(inviterId: string, email?: string) {
  const [invite] = await db
    .insert(invites)
    .values({ code: generateCode(), inviterId, email: email ?? null })
    .returning();
  return invite;
}

export async function getInviteByCode(code: string) {
  return db.query.invites.findFirst({
    where: eq(invites.code, code.trim().toLowerCase()),
  });
}

export async function getInviteWithInviter(code: string) {
  const rows = await db
    .select({
      id: invites.id,
      code: invites.code,
      status: invites.status,
      inviter: publicUserColumns,
    })
    .from(invites)
    .innerJoin(users, eq(users.id, invites.inviterId))
    .where(eq(invites.code, code.trim().toLowerCase()))
    .limit(1);
  return rows[0];
}

export async function listInvites(inviterId: string) {
  return db
    .select()
    .from(invites)
    .where(and(eq(invites.inviterId, inviterId), eq(invites.status, "pending")))
    .orderBy(desc(invites.createdAt));
}

export async function revokeInvite(inviterId: string, inviteId: string) {
  await db
    .update(invites)
    .set({ status: "revoked" })
    .where(and(eq(invites.id, inviteId), eq(invites.inviterId, inviterId)));
}

/**
 * Marks an invite used and connects inviter and new user immediately — the
 * invite itself is the consent, so there's no second request to accept.
 */
export async function acceptInviteForNewUser(
  invite: Invite,
  newUserId: string,
) {
  await db
    .update(invites)
    .set({
      status: "accepted",
      acceptedAt: new Date(),
      acceptedByUserId: newUserId,
    })
    .where(eq(invites.id, invite.id));

  await db
    .insert(friendships)
    .values({
      requesterId: invite.inviterId,
      addresseeId: newUserId,
      status: "accepted",
      respondedAt: new Date(),
    })
    .onConflictDoNothing();
}

export function inviteUrl(code: string, origin: string) {
  return `${origin.replace(/\/$/, "")}/invite/${code}`;
}

/**
 * MVP stand-in for real email delivery: the message is logged so you can copy
 * it out of the dev server, and the UI also renders it for manual sharing.
 * Production logs nothing, to keep addresses and live invite links out of them.
 * Swapping in a provider later means changing only this function.
 */
export function deliverInviteEmail(to: string, from: string, url: string) {
  if (process.env.NODE_ENV === "production") return;
  console.info(
    [
      "",
      "──────── invite email (not actually sent) ────────",
      `To:      ${to}`,
      `Subject: ${from} invited you to friends`,
      "",
      `${from} wants to see you on the map. Join here:`,
      url,
      "──────────────────────────────────────────────────",
      "",
    ].join("\n"),
  );
}
