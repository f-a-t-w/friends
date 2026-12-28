import {
  listBlocked,
  listFriends,
  listIncomingRequests,
  listOutgoingRequests,
} from "@/lib/friends";
import { listInvites } from "@/lib/invites";
import { requireSession } from "@/lib/session";
import { FriendsView } from "./friends-view";

export const metadata = { title: "Friends" };

export default async function FriendsPage() {
  const session = await requireSession();

  const [friends, incoming, outgoing, blocked, invites] = await Promise.all([
    listFriends(session.user.id),
    listIncomingRequests(session.user.id),
    listOutgoingRequests(session.user.id),
    listBlocked(session.user.id),
    listInvites(session.user.id),
  ]);

  return (
    <FriendsView
      friends={friends}
      incoming={incoming.map((r) => ({
        ...r,
        createdAt: r.createdAt.getTime(),
      }))}
      outgoing={outgoing.map((r) => ({
        ...r,
        createdAt: r.createdAt.getTime(),
      }))}
      blocked={blocked}
      invites={invites.map((i) => ({
        id: i.id,
        code: i.code,
        email: i.email,
        createdAt: i.createdAt.getTime(),
      }))}
    />
  );
}
