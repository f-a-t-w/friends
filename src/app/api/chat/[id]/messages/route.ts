import type { NextRequest } from "next/server";
import { assertParticipant, listMessages } from "@/lib/chat";
import { requireUserId } from "@/lib/session";

/**
 * Polled message feed for an open conversation. `since` is a millisecond
 * timestamp; only newer messages come back.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id } = await params;
  const conversation = await assertParticipant(id, userId);
  if (!conversation) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const sinceParam = request.nextUrl.searchParams.get("since");
  const since = sinceParam ? Number(sinceParam) : undefined;

  const messages = await listMessages(
    id,
    userId,
    Number.isFinite(since) ? since : undefined,
  );

  return Response.json(
    { messages },
    { headers: { "Cache-Control": "no-store" } },
  );
}
