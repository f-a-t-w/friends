import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Wordmark } from "@/components/brand";
import { Card } from "@/components/ui/controls";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · friends" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/");

  // Auth.js's proxy redirect uses ?callbackUrl=<absolute url>.
  const { callbackUrl } = await searchParams;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <Wordmark />
        <p className="text-base text-muted">See where everyone is. Roughly.</p>
      </div>

      <Card className="p-6">
        <LoginForm callbackUrl={callbackUrl} />
      </Card>

      <p className="text-center text-base text-muted">
        No account?{" "}
        <Link
          href="/signup"
          className="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
        >
          Create one
        </Link>
      </p>
    </div>
  );
}
