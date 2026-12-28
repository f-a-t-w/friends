import Link from "next/link";
import { Button } from "@/components/ui/controls";
import { peekEmailToken } from "@/lib/email-tokens";
import { AUTH_LINK, AuthCard } from "../auth-card";
import { verifyEmailAction } from "./actions";

export const metadata = { title: "Confirm your email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; done?: string }>;
}) {
  const { token, done } = await searchParams;

  if (done) {
    return (
      <AuthCard title="Email confirmed">
        <p className="text-center text-base text-muted">
          Friends can now find you by it.
        </p>
        <Link href="/" className={AUTH_LINK}>
          Go to the map
        </Link>
      </AuthCard>
    );
  }

  const owner =
    typeof token === "string"
      ? await peekEmailToken("verify-email", token)
      : undefined;
  if (typeof token !== "string" || !owner) {
    return (
      <AuthCard title="This link doesn't work">
        <p className="text-center text-base text-muted">
          It has expired or was already used. You can get a new one under You,
          Account.
        </p>
        <Link href="/settings#account" className={AUTH_LINK}>
          Go to your account
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Is this you?">
      <p className="text-center text-base text-muted [overflow-wrap:anywhere]">
        Confirm that {owner.email} belongs to the account @{owner.username}. If
        you didn't create it, close this page.
      </p>
      <form action={verifyEmailAction.bind(null, token)}>
        <Button type="submit" className="w-full">
          Confirm email
        </Button>
      </form>
    </AuthCard>
  );
}
