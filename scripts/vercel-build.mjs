/**
 * The build Vercel runs (see vercel.json): check the environment, apply pending
 * migrations, then build.
 *
 * Only production migrates by default. A preview that shares the production
 * database would otherwise apply an unmerged branch's migrations to it. Set
 * MIGRATE_PREVIEWS=true for the Preview environment once each preview has its
 * own Neon branch.
 */
import { execSync } from "node:child_process";

const required = ["DATABASE_URL", "AUTH_SECRET", "LOCATION_SALT"];
// Previews work without these; they just can't send email.
if (process.env.VERCEL_ENV === "production") {
  required.push("RESEND_API_KEY", "EMAIL_FROM");
}
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(
    `Missing environment variables: ${missing.join(", ")}. ` +
      "Add them in Vercel under Settings > Environment Variables.",
  );
  process.exit(1);
}

const run = (command) => execSync(command, { stdio: "inherit" });

if (
  process.env.VERCEL_ENV === "production" ||
  process.env.MIGRATE_PREVIEWS === "true"
) {
  run("npm run db:migrate");
} else {
  console.log("Not a production build: skipping database migrations.");
}
run("npm run build");
