// Next 16 renamed middleware.ts to proxy.ts. A leftover middleware.ts is
// silently ignored, so this file must keep this exact name and export.
//
// This is a UX-level redirect only: it runs before rendering and bounces signed
// out visitors to /login. Authorization is re-checked inside every server
// action and query, because Server Functions POST to the route that uses them
// and a matcher change can silently drop coverage.
export { auth as proxy } from "@/auth";

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|cesium|geo|favicon.ico|.*\\.svg$).*)",
  ],
};
