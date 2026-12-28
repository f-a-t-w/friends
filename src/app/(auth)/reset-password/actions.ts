"use server";

import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { peekEmailToken, redeemEmailToken } from "@/lib/email-tokens";
import { hashPassword } from "@/lib/password";
import { clearAttempts } from "@/lib/rate-limit";
import { passwordSchema } from "@/lib/validation";

export type ResetState = { error?: string };

const INVALID_LINK = "This link has expired or was already used.";

/** Sets a new password and signs out every session the account had. */
export async function resetPasswordAction(
  _prev: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const token = String(formData.get("token") ?? "");
  const parsed = passwordSchema.safeParse(formData.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // Hashing is slow on purpose, so don't do it for just anyone.
  if (!(await peekEmailToken("reset-password", token))) {
    return { error: INVALID_LINK };
  }
  const passwordHash = await hashPassword(parsed.data);

  const email = await db.transaction(async (tx) => {
    const userId = await redeemEmailToken(tx, "reset-password", token);
    if (!userId) return null;
    const [user] = await tx
      .update(users)
      .set({
        passwordHash,
        sessionVersion: sql`${users.sessionVersion} + 1`,
        // The link went to this address, so it's theirs.
        emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
      })
      .where(eq(users.id, userId))
      .returning({ email: users.email });
    return user.email;
  });
  if (!email) return { error: INVALID_LINK };

  // Failed guesses, likely their own, shouldn't lock them out now.
  await clearAttempts(["loginEmail", email]);
  redirect("/login?reset=1");
}
