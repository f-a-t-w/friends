"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { redeemInvite } from "@/lib/invites";
import { requireUserId } from "@/lib/session";
import { getUserById } from "@/lib/users";

/**
 * Accepting an invite shares your location with the person who sent it, so it
 * takes a deliberate click. Never do this while rendering the page: then anyone
 * could befriend you by getting you to open a link.
 */
export async function acceptInviteAction(code: string) {
  const userId = await requireUserId();
  const user = await getUserById(userId);
  const accepted =
    user && (await db.transaction((tx) => redeemInvite(tx, code, user)));
  // Refused: the page explains why the invite can't be used.
  if (!accepted) redirect(`/invite/${encodeURIComponent(code)}?refused=1`);

  revalidatePath("/", "layout");
  redirect("/friends");
}
