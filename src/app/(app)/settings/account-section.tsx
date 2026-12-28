"use client";

import { signIn, signOut } from "next-auth/react";
import { useActionState, useState, useTransition } from "react";
import { Button, Field, Spinner } from "@/components/ui/controls";
import { Section } from "@/components/ui/section";
import {
  type ActionResult,
  changePasswordAction,
  deleteAccountAction,
  resendVerificationAction,
} from "./actions";

function ConfirmEmail({ email }: { email: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [sending, startSending] = useTransition();

  return (
    <div className="flex flex-col items-start gap-2 rounded-lg bg-accent-soft p-3.5">
      <p className="[overflow-wrap:anywhere]">
        Confirm your email so friends can find you by it. We sent a link to{" "}
        {email}.
      </p>
      <Button
        variant="secondary"
        size="sm"
        disabled={sending}
        onClick={() =>
          startSending(async () => {
            const result = await resendVerificationAction().catch(() => null);
            setMessage(result?.message ?? "Couldn't send it. Try again later.");
          })
        }
      >
        {sending && <Spinner />}
        Send a new link
      </Button>
      {message && <output className="text-[15px]">{message}</output>}
    </div>
  );
}

export function AccountSection({
  email,
  emailVerified,
}: {
  email: string;
  emailVerified: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(
    async (previous, formData) => {
      const result = await changePasswordAction(previous, formData);
      if (!result.ok) return result;
      // The change signed out every session, this one included.
      const signedIn = await signIn("credentials", {
        email,
        password: String(formData.get("newPassword")),
        redirect: false,
      }).catch(() => null);
      if (!signedIn || signedIn.error) window.location.assign("/login");
      return result;
    },
    {},
  );
  const [confirming, setConfirming] = useState(false);
  const [deleting, startDelete] = useTransition();

  return (
    <Section id="account" title="Account" description={email}>
      <div className="flex flex-col gap-6">
        {!emailVerified && <ConfirmEmail email={email} />}
        <form action={formAction} className="flex flex-col gap-4">
          <div className="grid gap-4">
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
              <p className="text-[15px] text-success">{state.message}</p>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2">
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
        <p className="-mt-3 text-sm text-faint">
          Deleting removes your profile, location, connections and messages. It
          can't be undone.
        </p>
      </div>
    </Section>
  );
}
