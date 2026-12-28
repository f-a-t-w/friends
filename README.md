# friends

A quiet map of the people you care about. The landing page is an interactive
atlas showing roughly where your friends are — deliberately never precisely.

## Getting started

You need Node 24 (`nvm use` picks it up from `.nvmrc`) and a Postgres database.
A development branch of the Neon project works well.

```bash
npm install
cp .env.example .env.local     # then fill in the database URLs and secrets
npm run db:migrate
npm run seed                   # optional: 100 demo friends around the world
npm run dev
```

Generate the secrets:

```bash
openssl rand -base64 33        # -> AUTH_SECRET
openssl rand -base64 33        # -> LOCATION_SALT
```

The seed creates a demo login:

```
demo@friends.app / demo1234
```

## Deploying

The app runs on Vercel with a Neon Postgres database.

1. **Import the repository in Vercel.** `vercel.json` already sets the build
   command.
2. **Set the environment variables** for Production: `DATABASE_URL` (Neon's
   pooled string), `DATABASE_URL_UNPOOLED` (the direct one), `AUTH_SECRET` and
   `LOCATION_SALT`. Generate fresh secrets rather than reusing local ones, and
   keep a copy of `LOCATION_SALT`: it can never change. Neon's Vercel
   integration sets the two database URLs for you.
3. **Keep the regions together.** `vercel.json` runs functions in Frankfurt
   (`fra1`), next to the Neon project in `aws-eu-central-1`. If the database
   moves, change that too: most pages make several queries, so distance adds up.
4. **Set up email.** Verify your domain at [resend.com](https://resend.com/domains),
   then set `RESEND_API_KEY` and `EMAIL_FROM` for Production. Keep click tracking
   off: it would route password reset links through a third party.
5. **Add the domain** under Settings > Domains. Invite links use it
   automatically, through `VERCEL_PROJECT_PRODUCTION_URL`.

Production builds apply pending migrations before building, so commit the output
of `npm run db:generate` with any schema change. The old version keeps serving
until the build finishes, so migrations must not break it.

Signing up takes an invite, so create the first account yourself, with
`DATABASE_URL` pointing at production:

```bash
npm run create-user -- you@example.com yourname "Your Name"
```

It prints a password to sign in with. Change it in the app, then invite people.

Preview builds don't migrate, because a preview sharing the production database
would apply unmerged migrations to it. If you turn on a Neon branch per preview,
set `MIGRATE_PREVIEWS=true` for the Preview environment.

Don't seed production: the demo login is public. `npm run seed` refuses to run
on a database that has real accounts.

## How the location privacy works

This is the part of the codebase worth reading first — `src/lib/geo/fuzz.ts`.

- **The precise coordinate is never stored.** It exists in memory for the one
  request that sets it and is discarded. `user_locations.lat/lon` *is* the
  fuzzed value, so there is nothing on disk to leak and no query that can
  accidentally select it.
- **Coarsened to a ~25km grid cell, deterministically.** Random jitter would
  average out to the true position over repeated observations; a stable snapped
  point does not move at all while you stay inside the cell.
- **The grid is secretly offset per user**, derived from `LOCATION_SALT` and the
  user id. Without that, cell boundaries would be public knowledge and someone
  near an edge would be pinned far tighter than 25km.
- **The map can't zoom past what the data supports.** A latitude- and
  viewport-aware maximum zoom always keeps at least 250km visible along the
  short map edge, and it applies to gestures, clusters, and programmatic focus.

`npm test` covers the fuzzing guarantees directly, including that 500 repeat
observations of the same point return exactly one distinct value.

## Accounts and abuse

- **Signup is invite-only.** An invite works once, for 14 days, and only for the
  email it was made for, if any. Add a CAPTCHA before opening signup to everyone.
- **Unconfirmed emails** can't be searched for. The account works otherwise.
- **Emailed links** work once and are stored only as hashes. Resetting a password
  ends every session.
- **Accepting an invite takes a click**, never just opening the link, because it
  shares your location.
- **Pages and actions check sessions with `src/lib/session.ts`**, not `auth()`.
  Tokens outlive password changes and deleted accounts; the check there doesn't.
- **Rate limits** are in `src/lib/rate-limit.ts`, counted in Postgres. When
  self-hosting, the proxy in front must set `X-Forwarded-For`.
- **Blocking** ends the friendship and prevents new requests and invites.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run vercel-build` | What Vercel runs: check env, migrate, build |
| `npm test` | Unit tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Biome |
| `npm run db:generate` / `db:migrate` / `db:studio` | Drizzle |
| `npm run create-user -- <email> <username> "<name>"` | Create an account without an invite |
| `npm run seed` | Reset and reseed the demo world |
| `node scripts/verify.mjs` | End-to-end browser checks against a running dev server |
| `node scripts/build-geo.mjs` | Refresh the vendored Natural Earth data |
| `node scripts/shoot.mjs <path> <out.png>` | Screenshot a page as the demo user |

## Stack notes

- **Next.js 16** (App Router, Turbopack). Note `src/proxy.ts` — `middleware.ts`
  was renamed in 16 and a leftover file is silently ignored.
- **Auth.js v5** with a credentials provider and JWT sessions. Sign-in runs
  through the client `signIn` from `next-auth/react` rather than the server
  action, which currently fails on Next 16
  ([#13388](https://github.com/nextauthjs/next-auth/issues/13388)).
- **Drizzle + Postgres**, through `pg` with a connection pool. Migrations live in
  `drizzle/`.
- **MapLibre GL JS** renders a client-only, 2D map. Set
  `NEXT_PUBLIC_MAP_STYLE_URL` to a first-party-hosted, OSM-derived MapLibre
  style in production. This repository intentionally does not hard-code public
  OSM tile servers: tile requests expose a viewer's map area and OSMF's public
  tile services are best-effort, not an application CDN. Without the setting,
  the app uses its local, broad-scale offline atlas fallback.
- A production OSM style must retain visible `© OpenStreetMap contributors`
  attribution and any source-specific credits. Host its style, glyphs, sprites,
  and tiles on a controlled origin; do not put marker coordinates in style or
  tile URLs.
- The privacy zoom cap lives in `src/components/map/privacy-zoom.ts`. It is
  applied after manual movement and for roster or cluster focus, so 25km grid
  cells never appear as street-level locations.
- **Avatars are generated** from a seed (gradient + initials), rendered as inline
  SVG in the DOM and painted to a canvas for map markers. Nothing is uploaded.

## Not in this MVP

Sending invites by email (they are only logged in development), avatar
uploads, OAuth providers, realtime sockets, and group chat.
