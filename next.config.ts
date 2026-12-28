import type { NextConfig } from "next";

// On every response. The CSP leaves scripts and styles alone: restricting those
// needs a nonce per request.
const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value:
      "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Keeps invite links out of the Referer sent to other sites.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self)",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactCompiler: true,
  // Out of the way of the dock and the zoom buttons.
  devIndicators: { position: "top-right" },
  // Every file under these paths has its version or content hash in its URL, so
  // browsers never need to revalidate them. Keep it that way when adding files.
  async headers() {
    const headers = [
      { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
    ];
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/geo/:file(.+\\.[0-9a-f]{8}\\.geojson)", headers },
      { source: "/map/:version(\\d+\\.\\d+\\.\\d+)/:file", headers },
    ];
  },
};

export default nextConfig;
