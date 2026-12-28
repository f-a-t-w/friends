"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { Button, Field, Spinner } from "@/components/ui/controls";

/**
 * Auth.js hands back an absolute callbackUrl. Only same-origin paths are
 * honoured, so a crafted ?callbackUrl= can't bounce a fresh session off-site.
 */
function safeReturnPath(callbackUrl?: string): string {
  if (!callbackUrl) return "/";
  try {
    const url = new URL(callbackUrl, window.location.origin);
    if (url.origin !== window.location.origin) return "/";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/";
  }
}

/**
 * Deliberately uses the CLIENT signIn from next-auth/react rather than the
 * server-action signIn from @/auth: the server-action path currently fails with
 * a generic "Configuration" error on Next 16 (nextauthjs/next-auth#13388). The
 * client helper POSTs to the /api/auth route handler, which is unaffected, and
 * `redirect: false` lets us render errors inline.
 */
export function LoginForm({ callbackUrl }: { callbackUrl?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const result = await signIn("credentials", {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      redirect: false,
    });

    if (!result || result.error) {
      setError(
        result?.code === "rate_limited"
          ? "Too many tries. Wait 15 minutes, then try again."
          : "That email and password don't match an account.",
      );
      setPending(false);
      return;
    }

    router.replace(safeReturnPath(callbackUrl));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="••••••••"
        required
      />

      {error && (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      )}

      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {pending && <Spinner />}
        Sign in
      </Button>
      <Link
        href="/forgot-password"
        className="-my-1 self-center py-1 text-base text-muted underline underline-offset-4 hover:text-foreground"
      >
        Forgot your password?
      </Link>
    </form>
  );
}
