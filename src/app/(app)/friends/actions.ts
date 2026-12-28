"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  blockUser,
  cancelRequest,
  connectionState,
  removeFriend,
  respondToRequest,
  sendFriendRequest,
  unblockUser,
} from "@/lib/friends";
import {
  createInvite,
  deliverInviteEmail,
  inviteUrl,
  revokeInvite,
} from "@/lib/invites";
import { allowAttempt } from "@/lib/rate-limit";
import { requireUserId } from "@/lib/session";
import { getUserById, type PublicUser, searchUsers } from "@/lib/users";
import { emailSchema } from "@/lib/validation";

export type SearchResult = PublicUser & {
  connection: Awaited<ReturnType<typeof connectionState>>["kind"];
};

export async function searchUsersAction(
  query: string,
): Promise<SearchResult[]> {
  const userId = await requireUserId();
  if (!(await allowAttempt("search", userId))) {
    throw new Error("Too many searches");
  }
  const found = await searchUsers(userId, query);

  return Promise.all(
    found.map(async (user) => ({
      ...user,
      connection: (await connectionState(userId, user.id)).kind,
    })),
  );
}

export async function sendRequestAction(targetId: string) {
  const userId = await requireUserId();
  if (!(await allowAttempt("friendRequest", userId))) {
    return {
      ok: false as const,
      message: "That's a lot of requests. Try again in an hour.",
    };
  }
  const result = await sendFriendRequest(userId, targetId);
  revalidatePath("/friends");
  revalidatePath("/");
  return result;
}

export async function respondAction(
  friendshipId: string,
  response: "accepted" | "declined",
) {
  const userId = await requireUserId();
  // The types are only a promise: anything can be posted here.
  if (response !== "accepted" && response !== "declined") return { ok: false };
  const ok = await respondToRequest(userId, friendshipId, response);
  revalidatePath("/friends");
  revalidatePath("/");
  return { ok };
}

export async function cancelRequestAction(friendshipId: string) {
  const userId = await requireUserId();
  await cancelRequest(userId, friendshipId);
  revalidatePath("/friends");
  return { ok: true };
}

export async function removeFriendAction(otherId: string) {
  const userId = await requireUserId();
  await removeFriend(userId, otherId);
  revalidatePath("/friends");
  revalidatePath("/");
  return { ok: true };
}

export async function blockUserAction(otherId: string) {
  const userId = await requireUserId();
  await blockUser(userId, otherId);
  revalidatePath("/friends");
  revalidatePath("/");
  return { ok: true };
}

export async function unblockUserAction(otherId: string) {
  const userId = await requireUserId();
  await unblockUser(userId, otherId);
  revalidatePath("/friends");
  return { ok: true };
}

async function currentOrigin(): Promise<string> {
  // In production, always link to the real domain, even when the inviter is on
  // one of the deployment's *.vercel.app addresses.
  if (
    process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_PROJECT_PRODUCTION_URL
  ) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }

  const headerList = await headers();
  const host = headerList.get("host") ?? "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export type InviteResult =
  | { ok: false; error: string }
  | { ok: true; url: string; email?: string; code: string };

export async function createInviteAction(
  rawEmail?: string,
): Promise<InviteResult> {
  const userId = await requireUserId();

  let email: string | undefined;
  if (rawEmail?.trim()) {
    const parsed = emailSchema.safeParse(rawEmail);
    if (!parsed.success) {
      return { ok: false, error: "That doesn't look like an email." };
    }
    email = parsed.data;
  }

  if (!(await allowAttempt("invite", userId))) {
    return {
      ok: false,
      error: "You've made a lot of invites today. Try again tomorrow.",
    };
  }

  const invite = await createInvite(userId, email);
  const url = inviteUrl(invite.code, await currentOrigin());

  if (email) {
    const me = await getUserById(userId);
    // No mail provider in the MVP: the link is shown in the UI so it can be sent by
    // hand, and logged in development.
    deliverInviteEmail(email, me?.displayName ?? "A friend", url);
  }

  revalidatePath("/friends");
  return { ok: true, url, email, code: invite.code };
}

export async function revokeInviteAction(inviteId: string) {
  const userId = await requireUserId();
  await revokeInvite(userId, inviteId);
  revalidatePath("/friends");
  return { ok: true };
}
