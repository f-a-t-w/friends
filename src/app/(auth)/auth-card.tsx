import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { Card } from "@/components/ui/controls";

export function AuthCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-center">
        <Wordmark />
      </div>
      <Card className="flex flex-col gap-4 p-6">
        <h1 className="font-heading text-center text-xl text-foreground">
          {title}
        </h1>
        {children}
      </Card>
    </div>
  );
}

export const AUTH_LINK =
  "text-center text-base font-semibold text-accent underline underline-offset-4 hover:text-accent-hover";
