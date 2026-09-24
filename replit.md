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

### Replit setup

- Dependencies are installed from the committed `pnpm-lock.yaml` with `pnpm install --frozen-lockfile`.
- Use Node.js 24. The existing managed workflows are `artifacts/api-server: API Server`, `artifacts/admin-console: web`, and `artifacts/mobile-app: expo`. Start/restart them in that order; the API is served at `/api`, the admin console at `/admin/`, and the Expo app at `/` on the Expo preview domain.
- Replit PostgreSQL and Replit-managed Clerk are provisioned for development. The API runs the committed database migrations on startup; check `/api/healthz` for `{"status":"ok"}`.
- The admin console needs a signed-in administrator before protected data is available. For the first administrator, set a private `ADMIN_BOOTSTRAP_TOKEN` secret and enter that code in the console after signing in. Alternatively, set `ADMIN_CLERK_USER_IDS` to an existing administrator's Clerk user ID. Do not put either value in source control.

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
