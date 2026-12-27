import type { NextRequest } from "next/server";
import { getChatOverview, openConversation } from "@/lib/chat";
import { requireUserId } from "@/lib/session";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

function notAuthenticated() {
  return Response.json({ error: "Not authenticated" }, { status: 401 });
}

/** The conversation list for the chat panel on the map. */
export async function GET() {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return notAuthenticated();
  }
  return Response.json(await getChatOverview(userId), NO_STORE);
}

/**
 * Opens the conversation with `username`. A POST because the first call for a
 * pair of friends creates the conversation.
 */
export async function POST(request: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return notAuthenticated();
  }

  const body = await request.json().catch(() => null);
  if (typeof body?.username !== "string") {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const result = await openConversation(userId, body.username);
  if (result.status === "not-found") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  if (result.status === "not-friends") {
    return Response.json({ error: "Not friends" }, { status: 403 });
  }

  const { conversationId, other, messages } = result;
  return Response.json({ conversationId, other, messages }, NO_STORE);
}
