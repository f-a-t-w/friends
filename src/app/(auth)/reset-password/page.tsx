import Link from "next/link";
import { peekEmailToken } from "@/lib/email-tokens";
import { AUTH_LINK, AuthCard } from "../auth-card";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const owner =
    typeof token === "string"
      ? await peekEmailToken("reset-password", token)
      : undefined;

  if (typeof token !== "string" || !owner) {
    return (
      <AuthCard title="This link doesn't work">
        <p className="text-center text-base text-muted">
          It has expired or was already used.
        </p>
        <Link href="/forgot-password" className={AUTH_LINK}>
          Get a new one
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password">
      <ResetPasswordForm token={token} email={owner.email} />
    </AuthCard>
  );
}
