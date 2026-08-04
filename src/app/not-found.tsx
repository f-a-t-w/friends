import Link from "next/link";
import { Wordmark } from "@/components/brand";

export default function NotFound() {
  return (
    <div className="grid min-h-full flex-1 place-items-center px-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <Wordmark size={24} />
        <div>
          <p className="text-sm font-medium text-foreground">Nothing here</p>
          <p className="mt-1 text-[13px] text-muted">
            That page doesn't exist.
          </p>
        </div>
        <Link
          href="/"
          className="flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Back to the map
        </Link>
      </div>
    </div>
  );
}
