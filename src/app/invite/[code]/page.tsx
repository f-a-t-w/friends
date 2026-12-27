import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Wordmark } from "@/components/brand";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/controls";
import {
  acceptInviteForNewUser,
  getInviteByCode,
  getInviteWithInviter,
} from "@/lib/invites";

export const metadata = { title: "You're invited" };

export default async function InvitePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const invite = await getInviteWithInviter(code);
  const session = await auth();

  // Already signed in: honour the invite immediately and go to the map.
  if (session?.user?.id && invite?.status === "pending") {
    const row = await getInviteByCode(code);
    if (row && row.inviterId !== session.user.id) {
      await acceptInviteForNewUser(row, session.user.id);
      redirect("/friends");
    }
    redirect("/");
  }
  if (session?.user) redirect("/");

  return (
    <div className="flex min-h-full flex-1 items-center justify-center bg-sea px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Wordmark />
        </div>

        <Card className="p-6">
          {!invite || invite.status !== "pending" ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="font-heading text-xl">This invite isn't valid</p>
              <p className="text-base text-muted">
                It may have already been used or been revoked. You can still
                create an account.
              </p>
              <Link
                href="/signup"
                className="mt-3 flex h-11 w-full items-center justify-center rounded-lg bg-accent text-base font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                Create an account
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
                  Sign up and you'll be connected straight away — no request to
                  approve.
                </p>
              </div>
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
