import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";
import { countUnreadMessages } from "@/lib/chat";
import { countIncomingRequests, friendIds } from "@/lib/friends";
import { getFriendMarkers, getMyLocation } from "@/lib/locations";
import { requireSession } from "@/lib/session";
import { getPublicUserById, isEmailVerified } from "@/lib/users";
import { MapShell } from "./map-shell";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const userId = session.user.id;

  const [
    user,
    emailVerified,
    markers,
    myLocation,
    friends,
    unreadMessages,
    pendingRequests,
  ] = await Promise.all([
    getPublicUserById(userId),
    isEmailVerified(userId),
    getFriendMarkers(userId),
    getMyLocation(userId),
    friendIds(userId),
    countUnreadMessages(userId),
    countIncomingRequests(userId),
  ]);

  const pin =
    myLocation?.lat != null && myLocation.lon != null && myLocation.sharing
      ? { lat: myLocation.lat, lon: myLocation.lon }
      : null;

  return (
    <SessionProvider session={session}>
      <MapShell
        // The account can be gone while its session cookie lives on.
        user={
          user ?? {
            id: userId,
            username: session.user.username,
            displayName: session.user.name ?? session.user.username,
            avatarSeed: session.user.avatarSeed,
            avatarIcon: null,
            bio: null,
          }
        }
        badges={{ unreadMessages, pendingRequests }}
        initialMarkers={markers}
        myLocation={pin}
        emailVerified={emailVerified}
        hasFriends={friends.length > 0}
      >
        {children}
      </MapShell>
    </SessionProvider>
  );
}
