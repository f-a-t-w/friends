"use client";

import { useSession } from "next-auth/react";
import { useActionState, useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, Field, Spinner } from "@/components/ui/controls";
import { Section } from "@/components/ui/section";
import {
  type ActionResult,
  rerollAvatarAction,
  updateProfileAction,
} from "./actions";

export function ProfileSection({
  displayName,
  username,
  bio,
  avatarSeed,
}: {
  displayName: string;
  username: string;
  bio: string | null;
  avatarSeed: string;
}) {
  const { update } = useSession();
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(
    updateProfileAction,
    {},
  );
  const [seed, setSeed] = useState(avatarSeed);
  const [rerolling, startReroll] = useTransition();

  function reroll() {
    startReroll(async () => {
      const { avatarSeed: next } = await rerollAvatarAction();
      setSeed(next);
      // Push the new seed into the JWT so the menu bar avatar updates without
      // a re-login.
      await update({ avatarSeed: next });
    });
  }

  return (
    <Section title="Profile" description="How you appear to your friends.">
      <form action={formAction} className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <Avatar seed={seed} name={displayName} size={64} ring />
          <div className="flex flex-col items-start gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={reroll}
              disabled={rerolling}
            >
              {rerolling && <Spinner />}
              Shuffle avatar
            </Button>
            <p className="text-xs text-faint">
              Avatars are generated, so there's nothing to upload.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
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
            <p className="text-[13px] text-success">{state.message}</p>
          )}
        </div>
      </form>
    </Section>
  );
}
