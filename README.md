# friends

A quiet map of the people you care about. The landing page is an interactive
atlas showing roughly where your friends are — deliberately never precisely.

## Getting started

```bash
npm install
cp .env.example .env.local     # then fill in the two secrets below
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

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm test` | Location-fuzzing tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Biome |
| `npm run db:generate` / `db:migrate` / `db:studio` | Drizzle |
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
- **Drizzle + better-sqlite3.** One file, `sqlite.db`, migrations in `drizzle/`.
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

Real email delivery (invite emails are logged to the server console), avatar
uploads, OAuth providers, realtime sockets, group chat, and rate limiting.
