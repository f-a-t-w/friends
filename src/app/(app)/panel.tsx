import { X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export const PANEL_ICON_BUTTON =
  "grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground";

/** The top of every panel: an optional back button, a title and a way out. */
export function PanelHeader({
  title,
  leading,
}: {
  title: ReactNode;
  leading?: ReactNode;
}) {
  return (
    <header className="flex shrink-0 items-center gap-2 pb-2 pl-5 pr-2 pt-3">
      {leading}
      <h1 className="min-w-0 flex-1 truncate py-1 text-2xl leading-tight">
        {title}
      </h1>
      <Link href="/" aria-label="Close" className={PANEL_ICON_BUTTON}>
        <X size={20} aria-hidden="true" />
      </Link>
    </header>
  );
}
