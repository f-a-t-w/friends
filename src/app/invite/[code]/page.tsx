import Link from "next/link";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { Avatar } from "@/components/ui/avatar";
import { Button, Card } from "@/components/ui/controls";
import { areFriends } from "@/lib/friends";
import { getOpenInvite } from "@/lib/invites";
import { getSession } from "@/lib/session";
import { acceptInviteAction } from "./actions";

export const metadata = { title: "You're invited" };

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ refused?: string }>;
}) {
  const [{ code }, { refused }, session] = await Promise.all([
    params,
    searchParams,
    getSession(),
  ]);
  const invite = await getOpenInvite(code);

  if (session && invite) {
    const { id } = session.user;
    if (invite.inviter.id === id || (await areFriends(invite.inviter.id, id))) {
      redirect("/friends");
    }
  }

  return (
    <div className="flex min-h-full flex-1 items-center justify-center bg-sea px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Wordmark />
        </div>

        <Card className="p-6">
          {!invite || refused ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="font-heading text-xl">This invite isn't valid</p>
              <p className="text-base text-muted">
                It may have expired, been used already, or been made for a
                different email address. Ask your friend for a new link.
              </p>
              <Link
                href={session ? "/" : "/login"}
                className="mt-3 flex h-11 w-full items-center justify-center rounded-lg bg-accent text-base font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                {session ? "Back to the map" : "Sign in"}
              </Link>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 text-center">
              <Avatar
                seed={invite.inviter.avatarSeed}
                name={invite.inviter.displayName}
                size={84}
                icon={invite.inviter.avatarIcon}
              />
              <div>
                <p className="font-heading text-xl">
                  {invite.inviter.displayName} invited you
                </p>
                <p className="mt-1 text-base text-muted">
                  {session
                    ? "Accept and you'll see roughly where each other is, and can message each other."
                    : "Sign up and you'll be connected straight away — no request to approve."}
                </p>
              </div>
              {session ? (
                <form
                  action={acceptInviteAction.bind(null, invite.code)}
                  className="mt-2 w-full"
                >
                  <Button type="submit" className="w-full">
                    Accept invite
                  </Button>
                </form>
              ) : (
                <>
                  <Link
                    href={`/signup?invite=${invite.code}`}
                    className="mt-2 flex h-11 w-full items-center justify-center rounded-lg bg-accent text-base font-semibold text-white transition-colors hover:bg-accent-hover"
                  >
                    Accept invite
                  </Link>
                  <Link
                    href={`/login?callbackUrl=/invite/${invite.code}`}
                    className="text-base text-muted transition-colors hover:text-foreground"
                  >
                    I already have an account
                  </Link>
                </>
              )}
            </div>
          )}
        </Card>

        <p className="mt-6 text-center text-[15px] text-muted">
          friends shows your location to about 25km — never your exact position.
        </p>
      </div>
    </div>
  );
}
