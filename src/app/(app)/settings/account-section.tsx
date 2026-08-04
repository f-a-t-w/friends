"use client";

import { signOut } from "next-auth/react";
import { useActionState, useState, useTransition } from "react";
import { Button, Field, Spinner } from "@/components/ui/controls";
import { Section } from "@/components/ui/section";
import {
  type ActionResult,
  changePasswordAction,
  deleteAccountAction,
} from "./actions";

export function AccountSection({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(
    changePasswordAction,
    {},
  );
  const [confirming, setConfirming] = useState(false);
  const [deleting, startDelete] = useTransition();

  return (
    <Section title="Account" description={email}>
      <div className="flex flex-col gap-6">
        <form action={formAction} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              error={state.errors?.currentPassword}
              required
            />
            <Field
              label="New password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              error={state.errors?.newPassword}
              required
            />
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" variant="secondary" disabled={pending}>
              {pending && <Spinner />}
              Change password
            </Button>
            {state.ok && state.message && (
              <p className="text-[13px] text-success">{state.message}</p>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
          <Button
            variant="ghost"
            onClick={() => signOut({ callbackUrl: "/login" })}
          >
            Sign out
          </Button>

          {confirming ? (
            <div className="flex items-center gap-2">
              <Button
                variant="danger"
                disabled={deleting}
                onClick={() =>
                  startDelete(async () => {
                    await deleteAccountAction();
                    await signOut({ callbackUrl: "/login" });
                  })
                }
              >
                {deleting && <Spinner />}
                Delete everything, permanently
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="danger" onClick={() => setConfirming(true)}>
              Delete account
            </Button>
          )}
        </div>
        <p className="-mt-3 text-xs text-faint">
          Deleting removes your profile, location, connections and messages. It
          can't be undone.
        </p>
      </div>
    </Section>
  );
}
