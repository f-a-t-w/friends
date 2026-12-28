import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, type Executor } from "@/db";
import { type EmailTokenPurpose, emailTokens, users } from "@/db/schema";

const HOUR = 60 * 60 * 1000;

const LIFETIME_MS: Record<EmailTokenPurpose, number> = {
  "verify-email": 24 * HOUR,
  "reset-password": HOUR,
};

function hashOf(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Whether this is the token's row, for this purpose and still in time. */
function matches(purpose: EmailTokenPurpose, token: string) {
  return and(
    eq(emailTokens.tokenHash, hashOf(token)),
    eq(emailTokens.purpose, purpose),
    gt(emailTokens.expiresAt, new Date()),
  );
}

/** The token itself exists only in the email. Earlier ones keep working. */
export async function createEmailToken(
  purpose: EmailTokenPurpose,
  userId: string,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db
    .delete(emailTokens)
    .where(
      and(
        eq(emailTokens.userId, userId),
        lt(emailTokens.expiresAt, new Date()),
      ),
    );
  await db.insert(emailTokens).values({
    tokenHash: hashOf(token),
    userId,
    purpose,
    expiresAt: new Date(Date.now() + LIFETIME_MS[purpose]),
  });
  return token;
}

/** Whose token it is, without using it up. */
export async function peekEmailToken(
  purpose: EmailTokenPurpose,
  token: string,
) {
  const [owner] = await db
    .select({ username: users.username, email: users.email })
    .from(emailTokens)
    .innerJoin(users, eq(users.id, emailTokens.userId))
    .where(matches(purpose, token))
    .limit(1);
  return owner;
}

/**
 * Uses up a token, along with the account's others for the same purpose.
 * Returns whose it was, or null. Run it in the transaction that acts on it.
 */
export async function redeemEmailToken(
  tx: Executor,
  purpose: EmailTokenPurpose,
  token: string,
): Promise<string | null> {
  const [redeemed] = await tx
    .delete(emailTokens)
    .where(matches(purpose, token))
    .returning({ userId: emailTokens.userId });
  if (!redeemed) return null;
  await discardEmailTokens(tx, purpose, redeemed.userId);
  return redeemed.userId;
}

export async function discardEmailTokens(
  tx: Executor,
  purpose: EmailTokenPurpose,
  userId: string,
) {
  await tx
    .delete(emailTokens)
    .where(
      and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose)),
    );
}
