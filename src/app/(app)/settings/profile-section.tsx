"use client";

import { useActionState } from "react";
import { Button, Field, Spinner } from "@/components/ui/controls";
import { Section } from "@/components/ui/section";
import { type ActionResult, updateProfileAction } from "./actions";

export function ProfileSection({
  displayName,
  username,
  bio,
}: {
  displayName: string;
  username: string;
  bio: string | null;
}) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(
    updateProfileAction,
    {},
  );

  return (
    <Section id="profile" title="Name and bio" description={displayName}>
      <form action={formAction} className="flex flex-col gap-5">
        <div className="grid gap-4">
          <Field
            label="Name"
            name="displayName"
            defaultValue={displayName}
            error={state.errors?.displayName}
            required
          />
          <Field
            label="Username"
            name="username"
            defaultValue={username}
            error={state.errors?.username}
            required
          />
        </div>

        <Field
          label="Bio"
          name="bio"
          defaultValue={bio ?? ""}
          placeholder="Somewhere between two time zones."
          error={state.errors?.bio}
        />

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            Save profile
          </Button>
          {state.ok && state.message && (
            <p className="text-[15px] text-success">{state.message}</p>
          )}
        </div>
      </form>
    </Section>
  );
}
