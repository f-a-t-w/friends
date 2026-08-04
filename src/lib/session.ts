import "server-only";

import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/auth";

export type AuthedSession = Session & {
  user: NonNullable<Session["user"]>;
};

/**
 * Authorization for pages. proxy.ts already redirects signed-out visitors, but
 * that's a UX convenience — this is the check that actually protects data, and
 * it runs in the same place the query does.
 */
export async function requireSession(): Promise<AuthedSession> {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return session as AuthedSession;
}

/**
 * Authorization for server actions and route handlers. Throws instead of
 * redirecting, so a failed check can never be mistaken for a successful no-op.
 */
export async function requireUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not authenticated");
  return session.user.id;
}
