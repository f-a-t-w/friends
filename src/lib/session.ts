import "server-only";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { cache } from "react";
import { auth } from "@/auth";
import { db } from "@/db";
import { users } from "@/db/schema";

export type AuthedSession = Session & {
  user: NonNullable<Session["user"]>;
};

/**
 * The signed-in session, or null. Always use this rather than `auth()`, which
 * only checks the token: it keeps accepting one after the account is deleted or
 * its password changed. Runs once per render, however many callers there are.
 */
export const getSession = cache(async (): Promise<AuthedSession | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;

  const [account] = await db
    .select({ sessionVersion: users.sessionVersion })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  if (!account) return null;
  if (account.sessionVersion !== session.user.sessionVersion) return null;
  return session as AuthedSession;
});

/**
 * Authorization for pages. proxy.ts already redirects signed-out visitors, but
 * that's a UX convenience — this is the check that actually protects data, and
 * it runs in the same place the query does.
 */
export async function requireSession(): Promise<AuthedSession> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/**
 * Authorization for server actions and route handlers. Throws instead of
 * redirecting, so a failed check can never be mistaken for a successful no-op.
 */
export async function requireUserId(): Promise<string> {
  const session = await getSession();
  if (!session) throw new Error("Not authenticated");
  return session.user.id;
}
