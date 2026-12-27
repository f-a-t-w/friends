import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Wordmark } from "@/components/brand";
import { Card } from "@/components/ui/controls";
import { SignUpForm } from "./signup-form";

export const metadata = { title: "Create account · friends" };

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/");

  const { invite } = await searchParams;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <Wordmark />
        <p className="text-base text-muted">
          {invite
            ? "Accept your invite and get on the map."
            : "Create an account to see where everyone is."}
        </p>
      </div>

      <Card className="p-6">
        <SignUpForm inviteCode={invite} />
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
