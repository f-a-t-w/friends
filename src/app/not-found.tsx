import Link from "next/link";
import { Wordmark } from "@/components/brand";

export default function NotFound() {
  return (
    <div className="grid min-h-full flex-1 place-items-center bg-sea px-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <Wordmark />
        <div>
          <p className="font-heading text-xl">Nothing here</p>
          <p className="mt-1 text-base text-muted">That page doesn't exist.</p>
        </div>
        <Link
          href="/"
          className="flex h-11 items-center rounded-lg bg-accent px-4 text-base font-semibold text-white transition-colors hover:bg-accent-hover"
        >
          Back to the map
        </Link>
      </div>
    </div>
  );
}
