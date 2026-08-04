import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-full flex-1 items-center justify-center overflow-hidden px-4 py-12">
      {/* Ambient globe-glow, echoing the map without loading Cesium here. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-[820px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-70"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, rgba(91,140,255,0.16), rgba(91,140,255,0.05) 42%, transparent 68%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 20% 20%, rgba(255,255,255,0.05) 0.5px, transparent 0.6px), radial-gradient(circle at 70% 60%, rgba(255,255,255,0.04) 0.5px, transparent 0.6px)",
          backgroundSize: "140px 140px, 90px 90px",
        }}
      />
      <div className="relative w-full max-w-sm">{children}</div>
    </div>
  );
}
