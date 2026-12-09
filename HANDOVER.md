# Handover: 101·Analytics

Free, privacy-first, cookieless web analytics for Stellar projects. A tenant signs up, adds a site, pastes one script tag, verifies the domain and sees only its own statistics. This note is for whoever takes the project to Cloudflare Workers and runs the demo.

## What is where

| Path | What |
|---|---|
| `apps/portal` | TanStack Start portal (already builds for Workers: `wrangler.jsonc`, `nodejs_compat`) |
| `apps/ingest` | Hono service: collect (`/e`), query API (`/api/*`), tracker files (`/v/*`), demo page (`/demo`) |
| `packages/tracker` | `sc.js`, 579 bytes gzipped, versioned build with an SRI hash |
| `packages/schemas`, `packages/path-rules` | Zod types shared by both apps; URL normalization (wallets, IDs) |

## Run it

```
pnpm install
pnpm demo          # seeds demo data, starts ingest :8787 and portal :3000 with the demo button on
pnpm check         # typecheck + lint + tests (about 560) + format check
pnpm build
```

Node 22 or newer, pnpm 11. `pnpm dev:api` is the same without seeding. `pnpm dev` is the portal alone on in-browser sample data (no backend, any email signs in).

## The demo, and how to let people try it

**Locally (works today):** `pnpm demo`, open http://localhost:3000, press **Try the demo**. It signs in read-only. On the demo site's dashboard press **Open the demo page** (`http://demo.localhost:8787/demo?site=...`), press the buttons there, and watch two things go up: the server's own count on that page (read back from the database) and **Page views** on the dashboard (refreshes every 5 s in `pnpm dev:api`). Chrome, Firefox and Edge resolve `*.localhost`; Safari needs `127.0.0.1 demo.localhost` in `/etc/hosts`.

**Hosted (needs the Worker port below).** Recipe, with the ingest Worker on `api.example.org`:

1. Ingest: `DEMO_LOGIN=true`, `ENABLE_DEMO=true` (the demo page is off in production unless asked for), `PORTAL_ORIGINS=https://app.example.org`, `PORTAL_URL=https://app.example.org`, `TRUST_PROXY=true`, secret `AUTH_SECRET_KEY` (64 hex characters, `openssl rand -hex 32`).
2. Seed the demo data with `DEMO_DOMAIN=api.example.org`. **Why that domain:** the server accepts an event only if the page's hostname equals the site's domain. The demo page is served by the ingest, so register the demo site under the ingest's own hostname and no extra DNS or hostname is needed.
3. Portal build (these are baked in at build time): `VITE_DATA_SOURCE=api VITE_API_URL=https://api.example.org VITE_TRACKER_ORIGIN=https://api.example.org VITE_DEMO_LOGIN=true`. Build `@n101/tracker` first: the portal reads the tracker's SRI hash from `packages/tracker/dist`.
4. Portal and ingest must be on the same *site* (`app.` and `api.` of one domain) or the session cookie is not sent.
5. The dashboard guide card and the demo page then work on the real host with no localhost trick.

**Is SQLite needed? No, not on Workers, and you do not need another database.** Cloudflare D1 *is* SQLite: the SQL in `apps/ingest/src/sqlite-storage.ts` is plain SQLite and ports as is. What cannot run on Workers is the `better-sqlite3` driver (a native add-on). Everything the app needs from a database is the `Storage` interface in `apps/ingest/src/storage.ts`: write a `D1Storage` that implements it. Keep SQLite (`pnpm demo`) for local development.

## The Workers port (the real work)

The Hono app (`app.ts`, `auth-routes.ts`, `team-routes.ts`, `site-routes.ts`, `ingest.ts`, `stats.ts`, `totp.ts`, `secrets.ts`, `visitor-key.ts`) uses Web Crypto only and has no Node imports. These edges are Node-only:

| File | Node-only because | On Workers |
|---|---|---|
| `sqlite-storage.ts` | `better-sqlite3` | `D1Storage` implementing `Storage`. `db.transaction(...)` (tenant/site delete, recovery codes) becomes `D1Database.batch()`. Schema and `PRAGMA user_version` migration become D1 migrations (`SCHEMA` and `migrate()` show the target tables). `LIKE ... ESCAPE '\'` and `INSERT OR IGNORE` work in D1. |
| `scrypt-hasher.ts` | `node:crypto` scrypt | A `PasswordHasher` using Web Crypto PBKDF2 (Workers allow at most 100,000 iterations) or an argon2 wasm module. Stored hashes start with the algorithm name (`scrypt$...`), so add a new prefix. Existing scrypt hashes cannot be verified on Workers: reseed accounts, or accept both. |
| `dns-verifier.ts` | `node:dns` | `dnsVerifier(resolveTxt)` already takes the resolver as a parameter: give it one built on DNS-over-HTTPS (`https://cloudflare-dns.com/dns-query?name=...&type=TXT`, header `accept: application/dns-json`; unquote the TXT strings). |
| `tracker-assets.ts` | `node:fs` | Serve `packages/tracker/dist/v/<version>/sc.js` as a static asset or import it as text; the `.sri` file holds its hash. Implements `TrackerAssets`. |
| `server.ts`, `dev-secret.ts` | `process.env`, files, `@hono/node-server` | A Worker entry that builds the deps from `env` bindings and exports `app.fetch`. Secrets as Worker secrets. |
| `seed.ts` | builds a `SqliteStorage` directly | Change that one line to build your `Storage` (it also uses `collect()`, so events go through the real pipeline), then run it as a one-off. |

Also: the collect rate limiter (`rate-limit.ts`, per visitor key) and the sign-in throttle are **in memory per Worker isolate**, so limits are per isolate, not global. Use a Durable Object, KV or Cloudflare's rate limiting binding. The daily salt cache is per isolate too but is safe (D1 is the source of truth; `getOrCreateSalt` is `INSERT OR IGNORE` then `SELECT`). Statistics are computed in TypeScript from `eventsInRange` (ranges capped at 400 days); fine for the MVP, move to SQL aggregation if sites get big. Behind Cloudflare set `TRUST_PROXY=true`: the visitor's address comes from `CF-Connecting-IP` and the country from `CF-IPCountry` (empty locally, filled for real there).

## Deployed on Cloudflare Workers (December 2026)

The port above is done and live on the node101 account. Neither host is indexed by search engines (`X-Robots-Tag: noindex` on every response, plus a robots meta tag in the portal).

| What | Where |
|---|---|
| Portal (Worker `stellar-analytics`) | https://stellar-analytics.node101.io |
| Ingest (Worker `stellar-analytics-api`) | https://stellar-analytics-api.node101.io (collect, API, `/v/1.0.0/sc.js`, `/demo`) |
| Database | D1 `stellar-analytics`, schema in `apps/ingest/migrations` |

- Worker entry `apps/ingest/src/worker.ts`; `D1Storage`, `pbkdf2Hasher`, `dohResolveTxt`, `bindingTrackerAssets` replace the Node-only edges. Rate limits: in-memory per isolate for "suspect", plus the Workers rate limiting binding for hard 429s.
- `TEST_STORAGE=d1 pnpm --filter @n101/ingest test` runs the whole ingest suite on `D1Storage` (over an in-memory SQLite that behaves like D1, built from the migrations).
- Deploy is automatic: every push to `main` deploys both Workers through Cloudflare Workers Builds (Worker → Settings → Builds), one trigger per Worker:
  - Portal (root `apps/portal`): build `pnpm --filter @n101/tracker build && pnpm run build`, deploy `pnpm exec wrangler deploy`. The production `VITE_*` values are build variables on the trigger (`VITE_DATA_SOURCE=api`, `VITE_API_URL` and `VITE_TRACKER_ORIGIN` = `https://stellar-analytics-api.node101.io`, `VITE_DEMO_LOGIN=true`). Without them the build silently falls back to mock data and hides the demo button, so change them there, not only in a local `.env`.
  - Ingest (root `apps/ingest`): build `pnpm --filter @n101/tracker build`, deploy `pnpm exec wrangler d1 migrations apply DB --remote && pnpm exec wrangler deploy`. A new migration in `apps/ingest/migrations` runs before the new code goes live, so keep migrations backward compatible with the running version.
- Manual deploy, when needed: `pnpm --filter @n101/ingest deploy` and `pnpm --filter @n101/portal deploy:prod` (same steps and values). The secret `AUTH_SECRET_KEY` is set on the ingest Worker and survives deploys.
- Demo data was seeded with `SEED_HASHER=pbkdf2 DEMO_DOMAIN=stellar-analytics-api.node101.io` and loaded with `src/export-sql.ts` + `wrangler d1 execute --remote` (recipe at the top of that file).
- Local Workers run: `pnpm --filter @n101/ingest dev:worker`. Note `wrangler dev` rewrites the Host and Origin to the custom domain, so a locally seeded demo site needs that domain.

## Environment variables

Ingest: `AUTH_SECRET_KEY` (required in production), `PORTAL_ORIGINS` (CORS, comma separated), `PORTAL_URL` (invite links), `TRUST_PROXY`, `VERIFY_MODE` (`dns` default, `dev` accepts every domain and is refused in production), `VERIFY_ALLOW_LOCALHOST`, `DEMO_LOGIN`, `DEMO_EMAIL`, `ENABLE_DEMO`, `DEMO_DOMAIN` (seed). The session cookie is `__Host-` and `Secure` whenever `NODE_ENV=production`. Full list with comments: `apps/ingest/.env.example`.
Portal (build time): `VITE_DATA_SOURCE`, `VITE_API_URL`, `VITE_TRACKER_ORIGIN`, `VITE_DEMO_LOGIN`, `VITE_REFRESH_MS`; `VITE_TRACKER_VERSION` and `VITE_TRACKER_SRI` are filled from the tracker build. See `apps/portal/.env.example`.

## Rules that must still hold after the port

- The tracker uses no cookies, localStorage or sessionStorage. The ingest never stores an IP address or a raw user agent: both are used in memory to derive the daily key (`HMAC(daily_salt, ip, ua, site_id)`), the country, and browser/OS/device classes, then dropped. Old salts are deleted at the day's rollover. `apps/ingest/src/privacy.test.ts` asserts this against a request with a known IP and user agent and against every table: keep it passing on D1.
- Paths are normalized before storage (wallet addresses become `{account}`, secret keys `{redacted}`); custom event names shaped like addresses are refused.
- Suspect traffic is kept and labelled, never dropped. The only refusals are a wrong Origin (403) and over 300 events a minute from one visitor (429).
- Tenants only ever see their own data: another tenant's anything answers 404 (`tenant-isolation.test.ts`). Owners vs members is enforced on the server.
- The demo login is off by default, signs in as one fixed account, refuses unless that account is a read-only member, and its session lasts 12 hours. Keep `DEMO_LOGIN` off wherever a public demo is not intended.

## Known limits

No email verification and no password reset (no mail service; invites are links the owner sends). One account belongs to one organization. The audit log has no screen. Unique visitors are exact per day only. Not tested on Safari, Firefox, ad blockers or a screen reader; the Workers runtime has not run the ingest. Design decisions and their reasons are in `docs/DECISIONS.md` (local only, not in the repository).
