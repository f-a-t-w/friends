"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { db } from "@/db";
import { violatedUniqueIndex } from "@/db/errors";
import { users } from "@/db/schema";
import { generateAvatarSeed } from "@/lib/avatar";
import { clientIp } from "@/lib/client-ip";
import { sendVerificationEmail } from "@/lib/email";
import { getOpenInvite, redeemInvite } from "@/lib/invites";
import { hashPassword } from "@/lib/password";
import { allowAttempt } from "@/lib/rate-limit";
import { fieldErrors, signUpSchema } from "@/lib/validation";

export type SignUpState = {
  errors?: Record<string, string>;
  ok?: boolean;
  email?: string;
};

const INVALID_INVITE = "This invite has expired or was already used.";

/** Thrown to undo the new account when its invite can't be used after all. */
class InviteUnusable extends Error {}

/** Accounts can only be created with an invite. */
export async function signUpAction(
  _prev: SignUpState,
  formData: FormData,
): Promise<SignUpState> {
  const parsed = signUpSchema.safeParse({
    email: formData.get("email"),
    username: formData.get("username"),
    displayName: formData.get("displayName"),
    password: formData.get("password"),
    inviteCode: formData.get("inviteCode") ?? "",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  if (!(await allowAttempt("signupIp", clientIp(await headers())))) {
    return {
      errors: { form: "Too many tries. Wait an hour, then try again." },
    };
  }

  const { email, username, displayName, password, inviteCode } = parsed.data;

  // Before anything else, so that only people with an invite can find out which
  // emails and usernames are taken.
  const invite = await getOpenInvite(inviteCode);
  if (!invite) return { errors: { form: INVALID_INVITE } };
  if (invite.email && invite.email !== email) {
    return {
      errors: { email: "This invite was made for a different email address." },
    };
  }

  const passwordHash = await hashPassword(password);
  let created: { id: string; email: string; username: string };
  try {
    created = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email,
          username,
          displayName,
          passwordHash,
          avatarSeed: generateAvatarSeed(),
        })
        .returning({
          id: users.id,
          email: users.email,
          username: users.username,
        });
      if (!(await redeemInvite(tx, inviteCode, user))) {
        throw new InviteUnusable();
      }
      return user;
    });
  } catch (error) {
    if (error instanceof InviteUnusable) {
      return { errors: { form: INVALID_INVITE } };
    }
    switch (violatedUniqueIndex(error)) {
      case "users_email_idx":
        return {
          errors: { email: "An account with this email already exists." },
        };
      case "users_username_idx":
        return { errors: { username: "That username is taken." } };
      default:
        throw error;
    }
  }

  // If this fails, the account section offers to send it again.
  after(() =>
    sendVerificationEmail(created).catch((error) => {
      console.error("[email] verification not sent:", error);
    }),
  );

  // The client signs in from here — see LoginForm for why the server-action
  // signIn is avoided on Next 16.
  return { ok: true, email };
}
