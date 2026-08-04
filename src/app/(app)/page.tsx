import { friendIds } from "@/lib/friends";
import { getFriendMarkers, getMyLocation } from "@/lib/locations";
import { requireSession } from "@/lib/session";
import { MapView } from "./map-view";

export const metadata = { title: "Map" };

export default async function GlobePage() {
  const session = await requireSession();

  const [markers, myLocation, friends] = await Promise.all([
    getFriendMarkers(session.user.id),
    getMyLocation(session.user.id),
    friendIds(session.user.id),
  ]);

  const pin =
    myLocation?.lat != null && myLocation.lon != null && myLocation.sharing
      ? { lat: myLocation.lat, lon: myLocation.lon }
      : null;

  return (
    <MapView
      initialMarkers={markers}
      myLocation={pin}
      hasFriends={friends.length > 0}
    />
  );
}
