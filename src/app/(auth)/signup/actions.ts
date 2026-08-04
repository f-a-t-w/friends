"use server";

import { db } from "@/db";
import { users } from "@/db/schema";
import { generateAvatarSeed } from "@/lib/avatar";
import { acceptInviteForNewUser, getInviteByCode } from "@/lib/invites";
import { hashPassword } from "@/lib/password";
import { isEmailTaken, isUsernameTaken } from "@/lib/users";
import { fieldErrors, signUpSchema } from "@/lib/validation";

export type SignUpState = {
  errors?: Record<string, string>;
  ok?: boolean;
  email?: string;
};

export async function signUpAction(
  _prev: SignUpState,
  formData: FormData,
): Promise<SignUpState> {
  const parsed = signUpSchema.safeParse({
    email: formData.get("email"),
    username: formData.get("username"),
    displayName: formData.get("displayName"),
    password: formData.get("password"),
    inviteCode: formData.get("inviteCode") || undefined,
  });

  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { email, username, displayName, password, inviteCode } = parsed.data;

  if (await isEmailTaken(email)) {
    return { errors: { email: "An account with this email already exists." } };
  }
  if (await isUsernameTaken(username)) {
    return { errors: { username: "That username is taken." } };
  }

  const [user] = await db
    .insert(users)
    .values({
      email,
      username,
      displayName,
      passwordHash: await hashPassword(password),
      avatarSeed: generateAvatarSeed(),
    })
    .returning({ id: users.id });

  // Signing up through an invite link connects the two accounts immediately.
  if (inviteCode) {
    const invite = await getInviteByCode(inviteCode);
    if (invite?.status === "pending") {
      await acceptInviteForNewUser(invite, user.id);
    }
  }

  // The client signs in from here — see LoginForm for why the server-action
  // signIn is avoided on Next 16.
  return { ok: true, email };
}
