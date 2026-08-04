"use client";

import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useActionState, useEffect, useState } from "react";
import { Button, Field, Spinner } from "@/components/ui/controls";
import { type SignUpState, signUpAction } from "./actions";

export function SignUpForm({ inviteCode }: { inviteCode?: string }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<SignUpState, FormData>(
    signUpAction,
    {},
  );
  const [signingIn, setSigningIn] = useState(false);
  // Controlled on purpose: React resets uncontrolled fields once a form action
  // resolves, so reading the password back off the DOM afterwards yields an
  // empty string and the automatic sign-in silently falls through to /login.
  const [password, setPassword] = useState("");

  // The account is created by the server action; the sign-in itself has to
  // happen from the client, because the server-action signIn is broken on
  // Next 16 (nextauthjs/next-auth#13388).
  useEffect(() => {
    if (!state.ok || !state.email) return;
    if (!password) {
      router.replace("/login");
      return;
    }
    setSigningIn(true);
    signIn("credentials", {
      email: state.email,
      password,
      redirect: false,
    }).then((result) => {
      if (result && !result.error) {
        router.replace("/settings?welcome=1");
        router.refresh();
      } else {
        router.replace("/login");
      }
    });
  }, [state.ok, state.email, password, router]);

  const busy = pending || signingIn;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {inviteCode && (
        <input type="hidden" name="inviteCode" value={inviteCode} />
      )}

      <Field
        label="Name"
        name="displayName"
        autoComplete="name"
        placeholder="Ada Lovelace"
        error={state.errors?.displayName}
        required
      />
      <Field
        label="Username"
        name="username"
        autoComplete="username"
        placeholder="ada"
        error={state.errors?.username}
        hint="Lowercase letters, numbers and underscores. Friends use this to find you."
        required
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={state.errors?.email}
        required
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={state.errors?.password}
        required
      />

      {state.errors?.form && (
        <p role="alert" className="text-[13px] text-danger">
          {state.errors.form}
        </p>
      )}

      <Button type="submit" disabled={busy} className="mt-1 w-full">
        {busy && <Spinner />}
        Create account
      </Button>
    </form>
  );
}
