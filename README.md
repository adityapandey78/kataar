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
| `pnpm test` | Unit and property tests, then integration and e2e tests against real Postgres and Valkey containers |
| `pnpm load:contention` / `pnpm load:throughput` | k6 load tests against a running API ([results](docs/benchmarks/phase-1.md)) |
| `pnpm --filter @kataar/api db:generate --name <change>` | Create a migration from schema changes |
| `pnpm --filter @kataar/api db:migrate` | Apply migrations (as `kataar_owner`) |
| `pnpm --filter @kataar/api auth:schema` | Regenerate the auth tables after changing auth plugins |

## How tenancy works

Every tenant table has a Postgres row-level security policy keyed on `app.org_id`. The API connects as `kataar_app`,
which cannot bypass those policies, and runs tenant queries through `TenantDb.withTenant(orgId, ...)`, which sets
`app.org_id` for that transaction only. A query that forgets the tenant sees no rows instead of every org's rows.

## API

| Route | Auth | Purpose |
|---|---|---|
| `/v1/auth/*` | public / session | Sign-up with email verification, sign-in, organizations, invitations |
| `GET /v1/me` | session or API key | The caller and their organization |
| `GET/POST /v1/api-keys`, `DELETE /v1/api-keys/:id` | session (owner/admin to create or revoke) | Org API keys (`Authorization: Bearer kt_...`) |
| `GET /v1/audit-events` | session or API key | The org's audit trail |
| `POST /v1/venues`, `GET /v1/venues/:id` | session or API key (owner/admin to create) | Venues: reserved sections (rows of seats) and general admission sections |
| `POST /v1/events`, `GET /v1/events/:id`, `POST /v1/events/:id/publish` | session or API key (owner/admin to create or publish) | Events at a venue with ticket types; publishing stocks the seats and puts the event on sale |
| `GET /v1/events/:id/availability`, `GET /v1/events/:id/seats?sectionId=` | session or API key | Places left per section, and the seat map of one section |
| `POST /v1/events/:id/holds` | session or API key (owner/admin) | Hold seats and general admission places for the event's hold time, all or nothing |
| `POST /v1/holds/:id/confirm`, `DELETE /v1/holds/:id` | session or API key (owner/admin) | Turn a hold into a booking, or release it |

Mutating requests accept an `Idempotency-Key` header: a retry with the same key and body returns the stored response
instead of running twice.
