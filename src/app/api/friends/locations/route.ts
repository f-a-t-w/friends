import { getFriendMarkers } from "@/lib/locations";
import { requireUserId } from "@/lib/session";

/**
 * Polled marker feed for the globe.
 *
 * Every coordinate here was fuzzed to a ~25km cell before it was ever stored —
 * there is no precise value in the database to leak.
 */
export async function GET() {
  try {
    const userId = await requireUserId();
    const markers = await getFriendMarkers(userId);
    return Response.json(
      { markers },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
}
