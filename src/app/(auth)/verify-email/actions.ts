"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { redeemEmailToken } from "@/lib/email-tokens";

/**
 * Takes a click rather than happening when the page opens, because mail scanners
 * open links too. Works signed out: the link may be opened on another device.
 */
export async function verifyEmailAction(token: string) {
  const verified = await db.transaction(async (tx) => {
    const userId = await redeemEmailToken(tx, "verify-email", String(token));
    if (!userId) return false;
    await tx
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.id, userId));
    return true;
  });
  if (verified) revalidatePath("/", "layout");
  redirect(verified ? "/verify-email?done=1" : "/verify-email");
}
