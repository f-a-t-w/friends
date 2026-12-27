import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
      { source: "/geo/:file(.+\\.[0-9a-f]{8}\\.geojson)", headers },
      { source: "/map/:version(\\d+\\.\\d+\\.\\d+)/:file", headers },
    ];
  },
};

export default nextConfig;
