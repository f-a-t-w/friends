"use client";

import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/controls";

export function SignOut() {
  return (
    <div className="border-t border-border p-3">
      <Button
        variant="secondary"
        className="w-full"
        onClick={() => signOut({ callbackUrl: "/login" })}
      >
        Sign out
      </Button>
    </div>
  );
}
