/**
 * Creates an account directly in the database. Signing up takes an invite, so
 * this is how the first person gets in; everyone else can be invited from there.
 *
 *   npm run create-user -- <email> <username> "<name>"
 *
 * Prints a random password. Change it in the app after signing in.
 */
import { randomBytes } from "node:crypto";
import env from "@next/env";

env.loadEnvConfig(process.cwd());

const { db } = await import("@/db");
const { violatedUniqueIndex } = await import("@/db/errors");
const { users } = await import("@/db/schema");
const { generateAvatarSeed } = await import("@/lib/avatar");
const { hashPassword } = await import("@/lib/password");
const { fieldErrors, signUpSchema } = await import("@/lib/validation");

const [email, username, displayName] = process.argv.slice(2);
const password = randomBytes(15).toString("base64url");
const parsed = signUpSchema
  .omit({ inviteCode: true })
  .safeParse({ email, username, displayName, password });
if (!parsed.success) {
  console.error('Usage: npm run create-user -- <email> <username> "<name>"');
  console.error(fieldErrors(parsed.error));
  process.exit(1);
}

try {
  await db.insert(users).values({
    email: parsed.data.email,
    username: parsed.data.username,
    displayName: parsed.data.displayName,
    passwordHash: await hashPassword(password),
    avatarSeed: generateAvatarSeed(),
  });
} catch (error) {
  if (violatedUniqueIndex(error) === null) throw error;
  console.error("That email or username is already taken.");
  process.exit(1);
}

console.log(`Created @${parsed.data.username}. Password: ${password}`);
process.exit(0);
