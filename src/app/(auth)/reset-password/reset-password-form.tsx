"use client";

import { useActionState } from "react";
import { Button, Field, Spinner } from "@/components/ui/controls";
import { type ResetState, resetPasswordAction } from "./actions";

export function ResetPasswordForm({
  token,
  email,
}: {
  token: string;
  email: string;
}) {
  const [state, formAction, pending] = useActionState<ResetState, FormData>(
    resetPasswordAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      {/* Tells password managers which login to update. */}
      <input
        type="email"
        name="email"
        autoComplete="username"
        defaultValue={email}
        readOnly
        hidden
      />
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        hint="This signs you out everywhere else."
        error={state.error}
        required
      />
      <Button type="submit" disabled={pending} className="w-full">
        {pending && <Spinner />}
        Change password
      </Button>
    </form>
  );
}
