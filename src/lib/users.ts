import "server-only";

import { and, eq, isNotNull, notExists, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { blocks, users } from "@/db/schema";

/** Public-safe user fields. Never widen this to include the password hash. */
export const publicUserColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  avatarSeed: users.avatarSeed,
  avatarIcon: users.avatarIcon,
  bio: users.bio,
} as const;

export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  avatarSeed: string;
  /** An `AvatarIcon` name, or null for initials. */
  avatarIcon: string | null;
  bio: string | null;
};

export async function getUserByEmail(email: string) {
  return db.query.users.findFirst({
    where: eq(users.email, email.toLowerCase()),
  });
}

export async function getUserById(id: string) {
  return db.query.users.findFirst({ where: eq(users.id, id) });
}

export async function isEmailVerified(id: string): Promise<boolean> {
  const rows = await db
    .select({ emailVerifiedAt: users.emailVerifiedAt })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return rows[0]?.emailVerifiedAt != null;
}

export async function getPublicUserById(
  id: string,
): Promise<PublicUser | undefined> {
  const rows = await db
    .select(publicUserColumns)
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return rows[0];
}

export async function isEmailTaken(email: string) {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  return rows.length > 0;
}

export async function isUsernameTaken(username: string, exceptUserId?: string) {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username.toLowerCase()))
    .limit(1);
  return rows.length > 0 && rows[0].id !== exceptUserId;
}

/**
 * Finds users by exact, confirmed email or by username/display-name prefix. Email is
 * matched exactly only — a substring search would turn this into an address
 * harvester. An unconfirmed email doesn't count, or signing up with somebody
 * else's would catch the friend requests meant for them. Leaves out anyone who blocked the viewer or was blocked by them.
 */
export async function searchUsers(
  viewerId: string,
  query: string,
  limit = 20,
): Promise<PublicUser[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  // Escaped, so that "%%" matches nobody rather than everybody.
  const prefix = `${q.replace(/[%_\\]/g, "\\$&")}%`;
  return db
    .select(publicUserColumns)
    .from(users)
    .where(
      and(
        or(
          and(eq(users.email, q), isNotNull(users.emailVerifiedAt)),
          sql`lower(${users.username}) like ${prefix}`,
          sql`lower(${users.displayName}) like ${prefix}`,
        ),
        notExists(
          db
            .select({ id: blocks.blockerId })
            .from(blocks)
            .where(
              or(
                and(
                  eq(blocks.blockerId, users.id),
                  eq(blocks.blockedId, viewerId),
                ),
                and(
                  eq(blocks.blockerId, viewerId),
                  eq(blocks.blockedId, users.id),
                ),
              ),
            ),
        ),
      ),
    )
    .limit(limit);
}
