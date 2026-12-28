import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { Card } from "@/components/ui/controls";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · friends" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; reset?: string }>;
}) {
  if (await getSession()) redirect("/");

  // Auth.js's proxy redirect uses ?callbackUrl=<absolute url>.
  const { callbackUrl, reset } = await searchParams;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <Wordmark />
        <p className="text-base text-muted">See where everyone is. Roughly.</p>
      </div>

      <Card className="p-6">
        {reset && (
          <output className="block mb-4 rounded-lg bg-accent-soft px-3.5 py-2.5 text-foreground">
            Password changed. Sign in with the new one.
          </output>
        )}
        <LoginForm callbackUrl={callbackUrl} />
      </Card>

      <p className="text-center text-base text-muted">
        No account? Ask a friend for an invite link.
      </p>
    </div>
  );
}
