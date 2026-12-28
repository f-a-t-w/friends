import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { FatW, Logo } from "@/components/brand";
import { NightSky } from "../(app)/night-sky";
import { LineGlobe } from "./line-globe";

export const metadata = {
  title: { absolute: "friends around the World" },
  alternates: { canonical: "/" },
};

/** What "/" shows to anyone who isn't signed in. See `authorized` in auth.ts. */
export default async function WelcomePage() {
  const session = await auth();
  if (session?.user) redirect("/");

  return (
    <main className="landing relative grid min-h-dvh flex-1 place-items-center overflow-hidden px-5 py-10">
      <NightSky map={null} />
      <LineGlobe />

      <div className="relative flex max-w-[38rem] flex-col items-center text-center">
        <span className="mb-5 flex rounded-full bg-(--landing-globe)">
          <Logo className="size-[clamp(5.5rem,14vw,8rem)]" />
        </span>
        <h1 className="text-[clamp(2.6rem,8.4vw,5.5rem)] leading-[1.02] tracking-[-0.02em]">
          <span className="sr-only">friends around the World</span>
          <span aria-hidden="true">
            friends
            <br />
            around the{" "}
            <span className="whitespace-nowrap">
              <FatW />
              orld
            </span>
          </span>
        </h1>

        <p className="font-heading mt-7 text-[clamp(1.35rem,3.4vw,1.75rem)] leading-snug">
          Wait, who lives in Lisbon now?
        </p>
        <p className="mt-3 max-w-[31rem] text-lg leading-relaxed text-pretty">
          Get your friends on one map and you'll know. It shows roughly where
          everyone is, give or take 25&nbsp;km, so you can say hi when you're in
          town. Nobody's exact spot is ever kept.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/signup"
            className="flex h-12 items-center rounded-lg bg-(--landing-action) px-6 text-lg font-semibold text-(--landing-on-action) transition-opacity hover:opacity-85"
          >
            Create account
          </Link>
          <Link
            href="/login"
            className="flex h-12 items-center rounded-lg px-5 text-lg font-semibold underline underline-offset-4 hover:no-underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
