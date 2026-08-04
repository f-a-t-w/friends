"use client";

import { Button } from "@/components/ui/controls";

/**
 * Next 16.2 renamed the recovery prop: `unstable_retry` re-fetches and
 * re-renders the failed segment, where the older `reset` only cleared the error
 * state.
 */
export default function AppError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <div className="grid h-full place-items-center px-6">
      <div className="max-w-sm text-center">
        <p className="text-sm font-medium text-foreground">
          Something went wrong
        </p>
        <p className="mt-1 text-[13px] text-muted">
          {error.message || "That page failed to load."}
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-[11px] text-faint">
            {error.digest}
          </p>
        )}
        <div className="mt-4 flex justify-center">
          <Button onClick={() => unstable_retry()}>Try again</Button>
        </div>
      </div>
    </div>
  );
}
