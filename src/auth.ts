import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyPassword } from "@/lib/password";
import { getUserByEmail } from "@/lib/users";
import { signInSchema } from "@/lib/validation";

export const PUBLIC_PATHS = ["/login", "/signup", "/invite", "/welcome"];

function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  // The Credentials provider only works with JWT sessions — Auth.js throws
  // "Signing in with credentials only supported if JWT strategy is enabled".
  // Consequence: session.user is built entirely from the token, so anything the
  // app needs must be copied across in the callbacks below.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = signInSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await getUserByEmail(parsed.data.email);
        if (!user) return null;

        const ok = await verifyPassword(
          parsed.data.password,
          user.passwordHash,
        );
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.displayName,
          username: user.username,
          avatarSeed: user.avatarSeed,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user, trigger, session }) {
      // `user` is only present on the sign-in pass.
      if (user) {
        token.id = user.id as string;
        token.username = user.username ?? "";
        token.avatarSeed = user.avatarSeed ?? "";
      }
      // Lets the settings page push profile edits into the existing token via
      // useSession().update() instead of forcing a re-login.
      if (trigger === "update" && session) {
        if (session.name) token.name = session.name;
        if (session.username) token.username = session.username;
        if (session.avatarSeed) token.avatarSeed = session.avatarSeed;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      session.user.username = token.username;
      session.user.avatarSeed = token.avatarSeed;
      return session;
    },
    // Used by proxy.ts. Purely a UX-level redirect — every server action and
    // query re-checks auth() independently.
    authorized({ auth: session, request }) {
      if (isPublicPath(request.nextUrl.pathname)) return true;
      if (session?.user) return true;
      // Signed out, the front page introduces the app instead of asking for a
      // password. Everything else still goes to /login.
      return request.nextUrl.pathname === "/"
        ? NextResponse.rewrite(new URL("/welcome", request.nextUrl))
        : false;
    },
  },
});
