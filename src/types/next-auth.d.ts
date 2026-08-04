import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      username: string;
      avatarSeed: string;
    } & DefaultSession["user"];
  }

  interface User {
    username?: string;
    avatarSeed?: string;
  }
}

// Must target @auth/core/jwt, not next-auth/jwt: the latter is only a
// `export * from "@auth/core/jwt"` re-export, so augmenting it would declare a
// new module instead of extending the real JWT interface.
declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    username: string;
    avatarSeed: string;
  }
}
