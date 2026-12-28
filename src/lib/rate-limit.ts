import "server-only";

import { createHash } from "node:crypto";
import { inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const LIMITS = {
  loginIp: { max: 50, windowMs: 15 * MINUTE },
  loginIpEmail: { max: 10, windowMs: 15 * MINUTE },
  // Slows down guessing from many addresses. Much higher than the limits above,
  // because reaching it locks the real owner out too.
  loginEmail: { max: 100, windowMs: HOUR },
  signupIp: { max: 20, windowMs: HOUR },
  passwordChange: { max: 10, windowMs: 15 * MINUTE },
  resetIp: { max: 10, windowMs: HOUR },
  // Low, so nobody can flood someone else's inbox.
  resetEmail: { max: 3, windowMs: HOUR },
  verifyEmail: { max: 5, windowMs: HOUR },
  search: { max: 60, windowMs: MINUTE },
  friendRequest: { max: 30, windowMs: HOUR },
  invite: { max: 20, windowMs: 24 * HOUR },
} as const;

export type LimitName = keyof typeof LIMITS;

function keyOf(name: LimitName, subject: string) {
  return createHash("sha256")
    .update(`${process.env.AUTH_SECRET}:${name}:${subject}`)
    .digest("hex");
}

/**
 * Counts one attempt and says whether it is allowed. Kept in Postgres because
 * serverless instances share no memory. A single statement, so simultaneous
 * attempts can't slip past the limit.
 */
export async function allowAttempt(
  name: LimitName,
  subject: string,
): Promise<boolean> {
  const { max, windowMs } = LIMITS[name];
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const expired = lt(rateLimits.resetAt, now);

  const [row] = await db
    .insert(rateLimits)
    .values({ key: keyOf(name, subject), count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${expired} then excluded.reset_at else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ count: rateLimits.count });

  // Now and then, sweep out counters nobody will touch again.
  if (Math.random() < 0.01) await db.delete(rateLimits).where(expired);

  return row.count <= max;
}

/** Forgets past attempts, for when one succeeds. */
export async function clearAttempts(
  ...attempts: Array<[name: LimitName, subject: string]>
) {
  const keys = attempts.map(([name, subject]) => keyOf(name, subject));
  await db.delete(rateLimits).where(inArray(rateLimits.key, keys));
}
