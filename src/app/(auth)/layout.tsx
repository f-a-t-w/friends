import type { ReactNode } from "react";
import { NightSky } from "../(app)/night-sky";
import { LineGlobe } from "../welcome/line-globe";

/** The front page's sky and globe, with the form on a sheet of paper on top. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="landing relative grid min-h-dvh flex-1 place-items-center overflow-hidden px-4 py-12">
      <NightSky map={null} />
      <LineGlobe />
      <div className="relative w-full max-w-sm">{children}</div>
    </main>
  );
}
