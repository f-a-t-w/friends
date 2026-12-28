"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { clientIp } from "@/lib/client-ip";
import { sendPasswordResetEmail } from "@/lib/email";
import { allowAttempt } from "@/lib/rate-limit";
import { getUserByEmail } from "@/lib/users";
import { emailSchema } from "@/lib/validation";

export type ForgotState = { error?: string; sentTo?: string };

/**
 * Answers the same, and as quickly, whether or not the account exists. Looking
 * it up and sending the email happen after the response.
 */
export async function forgotPasswordAction(
  _prev: ForgotState,
  formData: FormData,
): Promise<ForgotState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { error: "That doesn't look like an email." };
  const email = parsed.data;

  if (!(await allowAttempt("resetIp", clientIp(await headers())))) {
    return { error: "Too many tries. Wait an hour, then try again." };
  }

  after(async () => {
    try {
      if (!(await allowAttempt("resetEmail", email))) return;
      const user = await getUserByEmail(email);
      if (user) await sendPasswordResetEmail(user);
    } catch (error) {
      console.error("[email] password reset not sent:", error);
    }
  });
  return { sentTo: email };
}
