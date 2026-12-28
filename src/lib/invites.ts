import "server-only";

import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull, ne, or } from "drizzle-orm";
import { db, type Executor } from "@/db";
import { invites, users } from "@/db/schema";
import { connect, isBlockedBetween } from "@/lib/friends";
import { publicUserColumns } from "@/lib/users";

const INVITE_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;

/** Unused, not revoked and not expired. */
function isOpen() {
  return and(
    eq(invites.status, "pending"),
    gt(invites.createdAt, new Date(Date.now() - INVITE_LIFETIME_MS)),
  );
}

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

/** An invite that can still be used, with who sent it. */
export async function getOpenInvite(code: string) {
  const rows = await db
    .select({
      code: invites.code,
      email: invites.email,
      inviter: publicUserColumns,
    })
    .from(invites)
    .innerJoin(users, eq(users.id, invites.inviterId))
    .where(and(eq(invites.code, code.trim().toLowerCase()), isOpen()))
    .limit(1);
  return rows[0];
}

export async function listInvites(inviterId: string) {
  return db
    .select()
    .from(invites)
    .where(and(eq(invites.inviterId, inviterId), isOpen()))
    .orderBy(desc(invites.createdAt));
}

export async function revokeInvite(inviterId: string, inviteId: string) {
  await db
    .update(invites)
    .set({ status: "revoked" })
    .where(
      and(
        eq(invites.id, inviteId),
        eq(invites.inviterId, inviterId),
        eq(invites.status, "pending"),
      ),
    );
}

/**
 * Uses up an invite and connects the two people. Call it in a transaction, and
 * only once the invited person has agreed: the invite is the inviter's consent,
 * not theirs. Returns false, changing nothing, if the invite isn't theirs to use.
 */
export async function redeemInvite(
  tx: Executor,
  code: string,
  user: { id: string; email: string },
): Promise<boolean> {
  const mine = and(
    eq(invites.code, code.trim().toLowerCase()),
    isOpen(),
    ne(invites.inviterId, user.id),
    or(isNull(invites.email), eq(invites.email, user.email)),
  );
  const [invite] = await tx
    .select({ inviterId: invites.inviterId })
    .from(invites)
    .where(mine)
    .limit(1);
  if (!invite) return false;
  if (await isBlockedBetween(invite.inviterId, user.id, tx)) return false;

  // Checks everything again, so two people using it at once can't both succeed.
  const claimed = await tx
    .update(invites)
    .set({
      status: "accepted",
      acceptedAt: new Date(),
      acceptedByUserId: user.id,
    })
    .where(mine)
    .returning({ id: invites.id });
  if (claimed.length === 0) return false;

  await connect(tx, invite.inviterId, user.id);
  return true;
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
