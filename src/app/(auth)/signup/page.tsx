import Link from "next/link";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { Card } from "@/components/ui/controls";
import { getOpenInvite } from "@/lib/invites";
import { getSession } from "@/lib/session";
import { SignUpForm } from "./signup-form";

export const metadata = { title: "Create account · friends" };

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string | string[] }>;
}) {
  if (await getSession()) redirect("/");

  const { invite: code } = await searchParams;
  const invite =
    typeof code === "string" ? await getOpenInvite(code) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <Wordmark />
        <p className="text-base text-muted">
          {invite
            ? "Accept your invite and get on the map."
            : "friends is invite-only."}
        </p>
      </div>

      <Card className="p-6">
        {invite ? (
          <SignUpForm inviteCode={invite.code} />
        ) : (
          <p className="text-center text-base text-muted">
            {code
              ? "This invite has expired or was already used. Ask your friend for a new link."
              : "To join, ask someone who's already here for an invite link."}
          </p>
        )}
      </Card>

      <p className="text-center text-base text-muted">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
