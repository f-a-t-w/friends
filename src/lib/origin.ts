import "server-only";

import { headers } from "next/headers";

/**
 * Where links to this app should point.
 *
 * Emailed links carry secrets, so in production this never uses the Host header:
 * a forged one would send a password reset link to someone else's server.
 */
export async function appOrigin(): Promise<string> {
  const {
    APP_URL,
    NODE_ENV,
    VERCEL_ENV,
    VERCEL_PROJECT_PRODUCTION_URL,
    VERCEL_URL,
  } = process.env;

  if (APP_URL) return new URL(APP_URL).origin;
  // The real domain, even for someone on a *.vercel.app address.
  if (VERCEL_ENV === "production" && VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (VERCEL_URL) return `https://${VERCEL_URL}`;
  if (NODE_ENV === "production") {
    throw new Error("APP_URL is not set. See .env.example.");
  }
  return `http://${(await headers()).get("host") ?? "localhost:3000"}`;
}
