"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { AVATAR_ICON_NAMES, generateAvatarSeed, leafColor } from "@/lib/avatar";
import { sendVerificationEmail } from "@/lib/email";
import { discardEmailTokens } from "@/lib/email-tokens";
import { searchCities } from "@/lib/geo/cities";
import { clearMyLocation, setSharing, setUserLocation } from "@/lib/locations";
import { hashPassword, verifyPassword } from "@/lib/password";
import { allowAttempt, clearAttempts } from "@/lib/rate-limit";
import { requireUserId } from "@/lib/session";
import { getUserById, isUsernameTaken } from "@/lib/users";
import {
  bioSchema,
  coordinateSchema,
  displayNameSchema,
  fieldErrors,
  passwordSchema,
  usernameSchema,
} from "@/lib/validation";

export type ActionResult = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string>;
};

const profileSchema = z.object({
  displayName: displayNameSchema,
  username: usernameSchema,
  bio: bioSchema,
});

export async function updateProfileAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const userId = await requireUserId();

  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName"),
    username: formData.get("username"),
    bio: formData.get("bio") || undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  if (await isUsernameTaken(parsed.data.username, userId)) {
    return { errors: { username: "That username is taken." } };
  }

  await db
    .update(users)
    .set({
      displayName: parsed.data.displayName,
      username: parsed.data.username,
      bio: parsed.data.bio ?? null,
    })
    .where(eq(users.id, userId));

  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

const avatarIconSchema = z.enum(AVATAR_ICON_NAMES).nullable();

/** Chooses the icon on the user's marker. Null goes back to their initials. */
export async function setAvatarIconAction(
  icon: string | null,
): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = avatarIconSchema.safeParse(icon);
  if (!parsed.success) return { errors: { icon: "Unknown icon." } };

  await db
    .update(users)
    .set({ avatarIcon: parsed.data })
    .where(eq(users.id, userId));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Gives the user's marker a different colour. */
export async function rerollAvatarAction(): Promise<{ avatarSeed: string }> {
  const userId = await requireUserId();
  const before = leafColor((await getUserById(userId))?.avatarSeed ?? "");
  let avatarSeed = generateAvatarSeed();
  while (leafColor(avatarSeed) === before) avatarSeed = generateAvatarSeed();
  await db.update(users).set({ avatarSeed }).where(eq(users.id, userId));
  revalidatePath("/", "layout");
  return { avatarSeed };
}

/**
 * Takes a precise coordinate, fuzzes it to a ~25km cell and stores only that.
 * The value passed in is never persisted.
 */
export async function setLocationAction(input: {
  lat: number;
  lon: number;
}): Promise<
  ActionResult & { lat?: number; lon?: number; label?: string | null }
> {
  const userId = await requireUserId();

  const parsed = coordinateSchema.safeParse(input);
  if (!parsed.success) return { errors: { location: "Invalid coordinates." } };

  const stored = await setUserLocation(userId, parsed.data);

  revalidatePath("/", "layout");
  return {
    ok: true,
    message: "Location updated.",
    lat: stored.lat,
    lon: stored.lon,
    label: stored.label,
  };
}

export async function setSharingAction(
  sharing: boolean,
): Promise<ActionResult> {
  const userId = await requireUserId();
  await setSharing(userId, sharing);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function clearLocationAction(): Promise<ActionResult> {
  const userId = await requireUserId();
  await clearMyLocation(userId);
  revalidatePath("/", "layout");
  return { ok: true, message: "Location removed." };
}

export async function searchCitiesAction(query: string) {
  await requireUserId();
  return searchCities(query);
}

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

/**
 * Signs out every session, including the one making the change. The form signs
 * straight back in with the new password.
 */
export async function changePasswordAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const userId = await requireUserId();

  const parsed = passwordChangeSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  if (!(await allowAttempt("passwordChange", userId))) {
    return {
      errors: { currentPassword: "Too many tries. Wait 15 minutes." },
    };
  }

  const user = await getUserById(userId);
  if (!user) return { errors: { form: "Account not found." } };

  const ok = await verifyPassword(
    parsed.data.currentPassword,
    user.passwordHash,
  );
  if (!ok) {
    return { errors: { currentPassword: "That's not your current password." } };
  }

  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(parsed.data.newPassword),
      sessionVersion: sql`${users.sessionVersion} + 1`,
    })
    .where(eq(users.id, userId));
  // Whoever knew the old password may have asked for a reset link as well.
  await discardEmailTokens(db, "reset-password", userId);
  await clearAttempts(["passwordChange", userId]);

  return {
    ok: true,
    message: "Password changed. Other devices were signed out.",
  };
}

export async function resendVerificationAction(): Promise<{
  ok: boolean;
  message: string;
}> {
  const userId = await requireUserId();
  const user = await getUserById(userId);
  if (!user) return { ok: false, message: "Account not found." };
  if (user.emailVerifiedAt) {
    return { ok: true, message: "Your email is already confirmed." };
  }
  if (!(await allowAttempt("verifyEmail", userId))) {
    return { ok: false, message: "Too many emails. Try again in an hour." };
  }
  try {
    await sendVerificationEmail(user);
  } catch (error) {
    console.error("[email] verification not sent:", error);
    return { ok: false, message: "Couldn't send it. Try again later." };
  }
  return { ok: true, message: "Sent. Check your spam folder too." };
}

export async function deleteAccountAction(): Promise<void> {
  const userId = await requireUserId();
  // Every other table references users with onDelete: cascade, so this removes
  // locations, friendships, invites, conversations and messages too.
  await db.delete(users).where(eq(users.id, userId));
}
