# Kataar

Ticketing SaaS for high-demand on-sales. Organizers sell, buyers get a fair shot, nothing oversells, nothing crashes.
Product and build plan: [PLAN.md](PLAN.md).

## Run it locally

Needs Node 24 (`nvm use`), Docker, and pnpm via corepack (`corepack enable pnpm`).

```bash
pnpm install
pnpm dev
```

`pnpm dev` creates `.env` from `.env.example` if it is missing, starts the local stack, runs migrations and starts the
API in watch mode on http://localhost:4100.

| Service | Local address |
|---|---|
| API | http://localhost:4100 (`/healthz`, `/readyz`) |
| Postgres 19 | localhost:5442 (app role `kataar_app`, owner role `kataar_owner`) |
| Valkey 9 | localhost:6400 |
| Mailpit (all outgoing mail) | http://localhost:8030 |
| Grafana (traces, logs, metrics) | http://localhost:3300 |

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Stack up, migrate, API in watch mode |
| `pnpm stack:up` / `pnpm stack:down` | Start or stop the local stack |
| `pnpm typecheck` | TypeScript 7 type check |
| `pnpm lint` | oxlint |
| `pnpm test` | Integration and e2e tests against real Postgres and Valkey containers |
| `pnpm --filter @kataar/api db:generate --name <change>` | Create a migration from schema changes |
| `pnpm --filter @kataar/api db:migrate` | Apply migrations (as `kataar_owner`) |
| `pnpm --filter @kataar/api auth:schema` | Regenerate the auth tables after changing auth plugins |

## How tenancy works

Every tenant table has a Postgres row-level security policy keyed on `app.org_id`. The API connects as `kataar_app`,
which cannot bypass those policies, and runs tenant queries through `TenantDb.withTenant(orgId, ...)`, which sets
`app.org_id` for that transaction only. A query that forgets the tenant sees no rows instead of every org's rows.

## API (Phase 0)

| Route | Auth | Purpose |
|---|---|---|
| `/v1/auth/*` | public / session | Sign-up with email verification, sign-in, organizations, invitations |
| `GET /v1/me` | session or API key | The caller and their organization |
| `GET/POST /v1/api-keys`, `DELETE /v1/api-keys/:id` | session (owner/admin to create or revoke) | Org API keys (`Authorization: Bearer kt_...`) |
| `GET /v1/audit-events` | session or API key | The org's audit trail |

Mutating requests accept an `Idempotency-Key` header: a retry with the same key and body returns the stored response
instead of running twice.
