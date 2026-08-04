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
        <Wordmark size={26} />
        <p className="text-sm text-muted">See where everyone is. Roughly.</p>
      </div>

      <Card className="p-6">
        <LoginForm callbackUrl={callbackUrl} />
      </Card>

      <p className="text-center text-[13px] text-faint">
        No account?{" "}
        <Link
          href="/signup"
          className="font-medium text-accent hover:text-accent-hover"
        >
          Create one
        </Link>
      </p>
    </div>
  );
}
