import { Spinner } from "@/components/ui/controls";

export default function AppLoading() {
  return (
    <output className="flex flex-1 items-center justify-center gap-2.5 p-6 text-muted">
      <Spinner />
      Loading…
    </output>
  );
}
