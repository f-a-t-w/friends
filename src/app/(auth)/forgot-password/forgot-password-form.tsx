"use client";

import { useActionState } from "react";
import { Button, Field, Spinner } from "@/components/ui/controls";
import { type ForgotState, forgotPasswordAction } from "./actions";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState<ForgotState, FormData>(
    forgotPasswordAction,
    {},
  );

  if (state.sentTo) {
    return (
      <output className="block text-center text-base text-muted">
        If {state.sentTo} has an account, we've sent it a link. It works for one
        hour. Nothing there? Check your spam folder.
      </output>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        hint="We'll send you a link to choose a new password."
        error={state.error}
        required
      />
      <Button type="submit" disabled={pending} className="w-full">
        {pending && <Spinner />}
        Send link
      </Button>
    </form>
  );
}
