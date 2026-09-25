# Meduha

Мобильная студия для создания и организации фото-, видео- и музыкальных работ.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/mobile-app run dev` — run the Expo mobile app
- `pnpm --filter @workspace/mobile-app run build` — create static iOS and Android Expo bundles
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required services: Replit PostgreSQL and Replit-managed Clerk authentication

### Photo background removal

- The separate "Удалить фон" action uses Bria RMBG 2.0 through the fal.ai HTTP API, not prompt-based image generation. fal.ai lists $0.018 per processed image (check current provider pricing before enabling). The API server requires a private `FAL_KEY` secret; without it this action returns 503 and does not process images. Never put this key in Expo variables or source code.
- The server accepts an existing ready JPG/PNG/WebP up to 10 MB, limits each account to 20 attempts per hour, validates that the provider returned an actual transparent PNG, and saves a separate private asset. The original is not modified. Provider fees are not deducted from Meduha credits.

### Replit setup

- Dependencies are installed from the committed `pnpm-lock.yaml` with `pnpm install --frozen-lockfile`.
- Use Node.js 24. The existing managed workflows are `artifacts/api-server: API Server`, `artifacts/admin-console: web`, and `artifacts/mobile-app: expo`. Start/restart them in that order; the API is served at `/api`, the admin console at `/admin/`, and the Expo app at `/` on the Expo preview domain.
- Replit PostgreSQL and Replit-managed Clerk are provisioned for development. The API runs the committed database migrations on startup; check `/api/healthz` for `{"status":"ok"}`.
- The admin console assigns administrator access to the earliest registered Clerk user automatically on the first authenticated admin request. Existing assignments remain in place; an explicit `ADMIN_CLERK_USER_IDS` allowlist takes precedence. Be aware that this first user may not be the project owner. Do not put administrator IDs in source control.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/mobile-app` — Expo/React Native app
- `artifacts/api-server` — Express API
- `lib/db` — Drizzle schema and migrations
- `lib/api-spec` — OpenAPI contract and generated API client inputs

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

- Account sign-up and sign-in with Clerk
- Creator studio for media generation, projects, assets, feed, and credit history

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
