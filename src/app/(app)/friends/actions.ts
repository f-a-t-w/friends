"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  cancelRequest,
  connectionState,
  removeFriend,
  respondToRequest,
  sendFriendRequest,
} from "@/lib/friends";
import {
  createInvite,
  deliverInviteEmail,
  inviteUrl,
  revokeInvite,
} from "@/lib/invites";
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
  const found = await searchUsers(query);

  return Promise.all(
    found.map(async (user) => ({
      ...user,
      connection: (await connectionState(userId, user.id)).kind,
    })),
  );
}

export async function sendRequestAction(targetId: string) {
  const userId = await requireUserId();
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
