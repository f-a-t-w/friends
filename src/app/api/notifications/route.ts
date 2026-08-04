import { countUnreadMessages } from "@/lib/chat";
import { countIncomingRequests } from "@/lib/friends";
import { requireUserId } from "@/lib/session";

/** Badge counts for the menu bar, polled while the tab is visible. */
export async function GET() {
  try {
    const userId = await requireUserId();
    const [unreadMessages, pendingRequests] = await Promise.all([
      countUnreadMessages(userId),
      countIncomingRequests(userId),
    ]);
    return Response.json(
      { unreadMessages, pendingRequests },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
}
