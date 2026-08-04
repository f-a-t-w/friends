import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";
import { MenuBar } from "@/components/menu-bar";
import { countUnreadMessages } from "@/lib/chat";
import { countIncomingRequests } from "@/lib/friends";
import { requireSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();

  const [unreadMessages, pendingRequests] = await Promise.all([
    countUnreadMessages(session.user.id),
    countIncomingRequests(session.user.id),
  ]);

  return (
    <SessionProvider session={session}>
      {/* The globe fills the viewport and the bar floats over it, so the map is
          never pushed down or cropped. */}
      <div className="relative flex h-dvh flex-col overflow-hidden">
        <MenuBar
          user={session.user}
          unreadMessages={unreadMessages}
          pendingRequests={pendingRequests}
        />
        <main className="relative flex-1 overflow-hidden">{children}</main>
      </div>
    </SessionProvider>
  );
}
