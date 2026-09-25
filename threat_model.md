# Threat Model

## Project Overview

Meduha is a mobile media-creation studio. It is a pnpm monorepo:

- `artifacts/api-server` — Express 5 API (TypeScript, port 5000), the primary trust boundary and production attack surface.
- `artifacts/admin-console` — Vite/React admin SPA served at `/admin/`.
- `artifacts/mobile-app` — Expo/React Native app; ships a dependency-free static server (`server/serve.js`) for production Expo bundles.
- `artifacts/mockup-sandbox` — design/mockup canvas (`/__mockup`), development-only.
- `lib/db` — Drizzle ORM schema + migrations (PostgreSQL).
- `lib/api-spec` — OpenAPI contract; Orval/Zod codegen.

Authentication is Replit-managed Clerk. Media generation is delegated to external providers (APInet/NewAPI, Together, Suno, fal.ai). Object storage is Replit/GCS via a local sidecar (`127.0.0.1:1106`).

## Assets

- **User accounts & Clerk sessions** — identity is a Clerk `userId` mapped to an internal `users` row. Compromise enables impersonation.
- **Credit balance & ledger** — `users.creditsBalance` and `credit_ledger`. Directly monetizable; must only be mutated server-side under transactional guards.
- **Private media assets** — user uploads and generated outputs in private object storage, reachable only via short-lived signed URLs.
- **Provider API keys & app secrets** — `APINET_API_KEY`, `FAL_KEY`, `CLERK_SECRET_KEY`, `ADMIN_BOOTSTRAP_TOKEN`, DB connection, `PRIVATE_OBJECT_DIR`. Must never reach clients.
- **Admin console data** — cross-tenant overviews (all users, generations, credits, AI cost analytics).

## Trust Boundaries

- **Client ↔ API** — every request is untrusted; auth + per-object authorization enforced server-side in each route.
- **API ↔ PostgreSQL** — all queries via Drizzle parameterization; raw SQL (`rate_limit_buckets`, worker claim) uses bound parameters.
- **API ↔ External providers** — outbound fetches to APInet/Together/Suno/fal.ai; provider-returned URLs are treated as untrusted (host allowlist + size caps + redirect limits).
- **API ↔ Object storage sidecar** — signing/read/write through a fixed loopback endpoint; object paths validated against `/objects/media/<owner>/...` prefixes.
- **Public ↔ Authenticated** — only `/api/healthz`, `/api/readyz`, `/api/capabilities` are unauthenticated; everything else requires a Clerk session.
- **User ↔ Admin** — `requireAdmin` (via `ADMIN_CLERK_USER_IDS` allowlist or a bootstrap-claimed slot) gates all `/api/admin/*` routes.

## Scan Anchors

- Production entry points: `artifacts/api-server/src/routes/*` mounted under `/api` in `routes/index.ts`; `app.ts` builds the middleware chain.
- Auth enforcement: `middlewares/auth.ts` (`requireAuth`), `middlewares/admin.ts` (`requireAdmin`, bootstrap), `middlewares/rateLimit.ts`.
- Highest-risk areas: `lib/objectStorage.ts` (signing, path validation), `lib/apinet.ts` + `lib/generationWorker.ts` + `lib/backgroundRemoval.ts` (outbound fetch / SSRF surface), `routes/generations.ts` (credit reservation), `routes/assets.ts` (upload/confirm/remove-background).
- Public/unauth surfaces: `routes/health.ts`, `routes/capabilities.ts`.
- Admin surfaces: `routes/admin.ts`, `routes/admin-ai.ts`.
- Dev-only / ignore unless proven reachable: `artifacts/mockup-sandbox` (`/__mockup`), test files (`*.test.ts`), `lib/db/dist` build output.

## Threat Categories

### Spoofing
Identity relies on Clerk session verification (`getAuth`) in `requireAuth`. In production a Clerk FAPI proxy (`clerkProxyMiddleware`) restricts forwarding to an explicit host allowlist. Admin identity derives from an env allowlist or a one-time bootstrap slot with a timing-safe code comparison. Guarantee: every non-public route must resolve a trusted Clerk `userId` before acting.

### Tampering
Credit spending is transactional: balance is decremented with a `gte(creditsBalance, cost)` guard and an idempotency key, and refunded on failure under a claim-token guard. Generation settings are strictly validated with Zod (`.strict()`) and per-kind allowlists. Guarantee: credit/state mutations remain server-authoritative and race-safe.

### Information Disclosure
Read/list endpoints filter by `ownerId`/`userId`; media is only exposed via short-lived signed URLs derived from validated object paths. Admin cross-tenant reads are gated by `requireAdmin`. Provider secrets stay server-side; clients receive only the Clerk publishable key. Guarantee: no endpoint returns another user's data or any secret.

### Denial of Service
A shared per-IP DB-backed rate limiter (120/min) fronts all routes except liveness; AI chat is limited per-user hourly; background removal is capped at 20/hour/user before any paid call. Uploads and request bodies are size-limited (JSON 256KB; media size caps enforced at confirm and download). Poster optimization has bounded concurrency/queue. Guarantee: expensive/paid operations are bounded per actor.

### Elevation of Privilege
Function-level authorization (`requireAdmin`) protects every admin route; object-level authorization scopes each resource to its owner. SSRF is contained via https-only host allowlists, manual redirect handling, and size limits on all provider media fetches. Object paths are validated against per-owner prefixes with UUID checks. Guarantee: no user can reach admin functions, other users' objects, or internal services.
