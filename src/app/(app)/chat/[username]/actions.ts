"use server";

import { revalidatePath } from "next/cache";
import {
  assertParticipant,
  markConversationRead,
  sendMessage,
} from "@/lib/chat";
import { requireUserId } from "@/lib/session";

export async function sendMessageAction(conversationId: string, body: string) {
  const userId = await requireUserId();

  // Never trust a conversation id from the client.
  const conversation = await assertParticipant(conversationId, userId);
  if (!conversation) return { ok: false as const };

  const created = await sendMessage(conversationId, userId, body);
  if (!created) return { ok: false as const };

  revalidatePath("/chat");
  return {
    ok: true as const,
    message: {
      id: created.id,
      body: created.body,
      createdAt: created.createdAt.getTime(),
      mine: true,
    },
  };
}

export async function markReadAction(conversationId: string) {
  const userId = await requireUserId();
  const conversation = await assertParticipant(conversationId, userId);
  if (!conversation) return;
  await markConversationRead(conversationId, userId);
  revalidatePath("/chat");
}
