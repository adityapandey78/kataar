# Phase 0 decisions: foundations

Built on 2026-12-16 and 2026-12-17 and committed to `master` as `2512110` ("Phase 0: foundations"), after the plan
commit `e552324`. Definition of done met: `pnpm dev` brings the stack up from a fresh clone, row-level security tests
prove organization A can neither read nor write organization B's rows, 17 integration and e2e tests passed against
real Postgres and Valkey containers, and traces showed up in Grafana Tempo. CI passed on GitHub Actions.

This document records what Phase 0 built and why. Where a later phase changed a Phase 0 component (for example the
API key check and the sign-in rate limit in Phase 1), the current code is described and the change is noted.

---

## 1. Scope

**Delivered**

- A pnpm workspace with one app, `apps/api` (NestJS 12 on Fastify 5, Node 24), type checked by TypeScript 7, built by
  SWC, linted by oxlint, tested by Vitest.
- A local stack in Docker Compose: Postgres 19, Valkey 9.2, Mailpit, and Grafana LGTM (Grafana, Tempo, Loki,
  Prometheus/Mimir and an OpenTelemetry collector in one container).
- Two Postgres roles: `kataar_owner` owns the schema and runs migrations; `kataar_app` serves traffic and cannot
  bypass row-level security.
- Identity: email and password sign-up with required email verification, sign-in, organizations, invitations and
  roles (Better Auth), plus organization API keys (`kt_...`) managed only through `/v1/api-keys`.
- Tenancy: a row-level security (RLS) policy on every tenant table, and `TenantDb.withTenant(orgId, fn)` to run work
  inside one organization.
- An audit trail for organization, member, invitation and API key changes.
- `Idempotency-Key` support for every mutating route.
- OpenTelemetry auto-instrumentation (HTTP, Fastify, pg, ioredis) exporting over OTLP.
- Liveness and readiness endpoints.
- GitHub Actions CI: typecheck, lint, build, test.

**Left out, and where it went**

| Item | Moved to | Why |
|---|---|---|
| Buyer passkeys | Phase 3 | They need the storefront UI to register and verify a passkey |
| `apps/worker` and Kafka | With their first job (Phase 2 onward) | No background job existed yet; an empty worker is scaffolding |
| Per-API-key rate limits | Phase 5, in the API (`phase-5.md`, D28) | Only the API can tell a real key from a made-up one |
| Per-IP request limit, security headers | Phase 1 | Added during the Phase 1 security review |
| Turborepo, shared `packages/*` | When a second app exists | One app gains nothing from a build orchestrator |

---

## 2. High-level design

### Components

| Component | Responsibility | Code |
|---|---|---|
| HTTP server | Fastify 5 under NestJS 12; global validation pipe, CORS for the web origin | `apps/api/src/main.ts`, `apps/api/src/app.setup.ts` |
| Config | Validates the environment once at boot and exposes it as the `ENV` token | `apps/api/src/config/env.ts` |
| Database | One `pg` pool (20 connections) as `kataar_app`, Drizzle on top, `TenantDb` for tenant work | `apps/api/src/common/db/` |
| Valkey | Shared ioredis client: auth sessions cache, rate-limit counters | `apps/api/src/common/cache/valkey.module.ts` |
| Auth | Better Auth instance, mounted under `/v1/auth/*`; `PrincipalGuard` resolves every other request to an org | `apps/api/src/modules/auth/` |
| Audit | Writes audit rows inside the caller's transaction; lists them per org | `apps/api/src/common/audit/`; the route is in `apps/api/src/modules/audit/` |
| Idempotency | Global interceptor and a per-org key table | `apps/api/src/common/idempotency/` |
| Mail | Nodemailer over SMTP (Mailpit locally) | `apps/api/src/common/mail/` |
| Health | `/healthz` (process up), `/readyz` (Postgres answers; it also tells whether Valkey does, Phase 8, D8) | `apps/api/src/modules/health/` |
| Tracing | OpenTelemetry Node SDK loaded before the app with `node --import` | `apps/api/src/instrumentation.ts` |

### Module boundaries

```mermaid
flowchart LR
  subgraph api[apps/api]
    config[ConfigModule\nENV]
    db[DbModule\nDB, TenantDb]
    valkey[ValkeyModule\nVALKEY]
    mail[MailModule]
    audit[AuditModule]
    auditLog[AuditLogModule\nGET /v1/audit-events]
    auth[AuthModule\nAUTH, PrincipalGuard]
    idem[IdempotencyModule\nAPP_INTERCEPTOR]
    health[HealthModule]
  end
  config --> db
  config --> valkey
  config --> mail
  config --> auth
  db --> audit
  db --> auth
  valkey --> auth
  mail --> auth
  audit --> auth
  audit --> auditLog
  auth --> auditLog
  db --> idem
  db --> health
  valkey --> health
  db --> pg[(Postgres 19\nkataar_app)]
  valkey --> vk[(Valkey 9.2)]
  mail --> smtp[(Mailpit SMTP)]
```

`ConfigModule`, `DbModule`, `ValkeyModule`, `AuditModule` and `AuthModule` are `@Global()`, so feature modules inject
`ENV`, `DB`, `TenantDb`, `VALKEY`, `AuditService`, `AUTH` and `PrincipalGuard` without importing them. Writing the audit
log (`AuditModule`, in `common`) is apart from reading it (`AuditLogModule`), because sign-in writes to it and reading
needs sign-in (Phase 3, D31).

### Request flow: an authenticated API call

```mermaid
sequenceDiagram
  participant C as Client
  participant F as Fastify
  participant G as PrincipalGuard
  participant I as IdempotencyInterceptor
  participant H as Handler
  participant P as Postgres (kataar_app)
  C->>F: POST /v1/... (Bearer kt_... or session cookie, Idempotency-Key)
  F->>G: canActivate
  alt Bearer kt_ key
    G->>P: look up key by hash (Phase 1: cached 10 s)
  else session
    G->>P: session, active organization, membership role
  end
  G-->>F: req.principal = {kind, orgId, ...}
  F->>I: intercept
  I->>P: claim (org, key, request hash)
  alt replay
    I-->>C: stored status and body, Idempotent-Replayed: true
  end
  I->>H: run
  H->>P: BEGIN; set_config('app.org_id', org, true); queries; COMMIT
  H-->>I: response
  I->>P: store response (2xx and 4xx) or release key (5xx)
  I-->>C: response
```

### Request flow: the auth library's own routes

`/v1/auth/*` (sign-up, sign-in, verify email, organizations, invitations) is a raw Fastify route registered in
`AuthModule.onModuleInit`. The handler converts the Fastify request into a Web `Request`
(`fastify-bridge.ts: toWebRequest`), calls `auth.handler`, and copies the Web `Response` back, including multiple
`Set-Cookie` headers. These routes have no `PrincipalGuard`, so the idempotency interceptor does not apply to them
(it needs a principal to scope keys).

### Sign-up to API key

1. `POST /v1/auth/sign-up/email` creates the user; Better Auth emails a verification link (Mailpit locally).
2. The user opens the link; the email is verified and, by configuration, the user is signed in.
3. `POST /v1/auth/organization/create` creates an organization; the creator becomes `owner`, and an
   `organization.created` audit row is written through an organization hook.
4. `POST /v1/api-keys` (owner or admin, session only) creates an org key and returns the secret once.
5. Server-to-server calls send `Authorization: Bearer kt_...`.

---

## 3. Low-level design

### 3.1 Postgres roles and privileges

Created once by `infra/postgres/initdb/01-roles.sql` (local dev and the test containers), never by migrations:

| Role | Can | Cannot | Used by |
|---|---|---|---|
| `kataar_owner` | Own the schema, run DDL, bypass RLS as table owner | | `apps/api/scripts/migrate.ts` (`DATABASE_OWNER_URL`), test setup |
| `kataar_app` (`NOBYPASSRLS`) | `SELECT, INSERT, UPDATE, DELETE` on tables, `USAGE, SELECT` on sequences (default privileges granted by the owner) | DDL, `ALTER TABLE ... DISABLE ROW LEVEL SECURITY`, bypass RLS | The running API (`DATABASE_URL`) |

The init script also creates the `kataar` database owned by `kataar_owner`. (A later change, for Phase 1 performance
work, adds `CREATE EXTENSION pg_stat_statements` there.)

### 3.2 Tables

Ids are `uuid` with `DEFAULT uuidv7()` (native in Postgres 18+). Every instant is `timestamptz`.

**Auth tables** (generated by the Better Auth CLI into `apps/api/src/common/db/schema/auth.ts`, then rewritten to
`timestamptz` by `apps/api/scripts/auth-schema-timestamptz.mjs`): `user`, `session`, `account`, `verification`,
`organization`, `member`, `invitation`, `apikey`. They have **no RLS**: the auth library must find a user by email
before any organization is known. Our own code reads them only with an explicit org filter
(`apikey.reference_id = orgId`, `member.organization_id = orgId`).

**`audit_events`** (`apps/api/src/common/db/schema/audit.ts`)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, PK, `uuidv7()` | Time-ordered |
| `org_id` | uuid, FK `organization` ON DELETE CASCADE | Tenant key |
| `actor_type` | text: `user`, `api_key`, `system` | Who acted |
| `actor_id` | text, null for `system` | |
| `action` | text, e.g. `api_key.created` | Stable dotted names |
| `target_type`, `target_id` | text | What was acted on |
| `metadata` | jsonb, default `{}` | Small structured details, never secrets |
| `created_at` | timestamptz, default `now()` | |

Index `audit_events_org_created_idx (org_id, created_at desc)` serves "newest first for one org". RLS policy
`tenant_isolation`.

**`idempotency_keys`** (`apps/api/src/common/db/schema/idempotency.ts`)

| Column | Type | Notes |
|---|---|---|
| `org_id` | uuid, FK `organization` | Part of the PK: keys are per org |
| `key` | text | Client-chosen, 1 to 255 characters |
| `request_hash` | text | SHA-256 of `[method, url, body]` |
| `state` | enum `in_progress`, `completed` | |
| `response_status`, `response_body` | integer, jsonb | Stored when completed |
| `created_at` | timestamptz | Drives the 24 h retention and the 60 s takeover |

PK `(org_id, key)`. RLS policy `tenant_isolation`.

### 3.3 Row-level security policy

Every tenant table gets the same policy, generated from `tenantIsolation()` in
`apps/api/src/common/db/schema/rls.ts`:

```sql
CREATE POLICY "tenant_isolation" ON <table> AS PERMISSIVE FOR ALL TO "kataar_app"
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);
```

- `USING` filters what the app role can read, update and delete; `WITH CHECK` refuses inserts and updates that
  would write another org's `org_id`.
- `current_setting('app.org_id', true)` returns null instead of erroring when the setting is absent, and
  `nullif(..., '')` turns an empty setting into null. `org_id = null` is never true, so **no org set means no rows**
  (fail closed).
- `tenantOrgId()` defines the `org_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE` column.

### 3.4 `TenantDb.withTenant`

```ts
await this.db.transaction(async (tx) => {
  await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
  return fn(tx);
});
```

`set_config(..., true)` is transaction-local: Postgres drops it at commit or rollback, so a pooled connection handed
to the next request never carries the previous org. Everything inside `fn` runs on one connection in one
transaction. (Phase 1 added mapping of lost-race errors to `409 busy.retry` here.)

### 3.5 Principal resolution (`PrincipalGuard`)

1. If `Authorization: Bearer <token>` starts with `kt_`, verify it as an org API key. Unknown, disabled or expired
   keys get `401 Invalid API key`. Result: `{ kind: 'api_key', keyId, orgId }`.
2. Otherwise read the Better Auth session from the request headers. None: `401`.
3. The session must have an `activeOrganizationId`, else `403 Choose an organization first`.
4. The user must be a member of that org (looked up in `member`), else `403`. Result:
   `{ kind: 'user', userId, orgId, role }`.

The principal is attached as `req.principal` and read by the `@CurrentPrincipal()` decorator.

### 3.6 API key management

- Plugin: `apiKey({ references: 'organization', defaultPrefix: 'kt_', rateLimit: { enabled: false } })`. Keys belong
  to an organization (`apikey.reference_id`), not to a user. Only a hash is stored.
- The library's own `/v1/auth/api-key/*` routes are closed: a `before` hook throws `NOT_FOUND` for any `/api-key/`
  path that arrives with an HTTP request. Server-side calls (`auth.api.createApiKey`) still work.
- `ApiKeysService` enforces: only `user` principals (an API key cannot mint or revoke keys) with role `owner` or
  `admin` (`MANAGER_ROLES`). Every create and revoke writes an audit row.
- `POST /v1/api-keys` is `@IdempotencyExempt()`: its response contains the secret, which must never be stored.

### 3.7 Idempotency algorithm

Applies when the request has a principal, a mutating method (`POST`, `PUT`, `PATCH`, `DELETE`), an
`Idempotency-Key` header, and the route is not exempt.

1. Reject a key that is empty or longer than 255 characters with `400`.
2. Hash `[method, url, body]` with SHA-256.
3. `claim` in one tenant transaction:
   1. Delete this key if it is older than 24 hours (lazy expiry).
   2. `INSERT ... ON CONFLICT DO NOTHING` an `in_progress` row. Inserted: **claimed**, run the handler.
   3. Otherwise lock the existing row (`FOR UPDATE`). Different hash: **mismatch** (`422`). Completed: **replay**
      the stored status and body with `Idempotent-Replayed: true`.
   4. Still `in_progress`: if its `created_at` is older than 60 seconds, take it over (its process died) and run;
      otherwise **in progress** (`409`).
4. After the handler: store status and body for 2xx and for 4xx `HttpException`s (a client error is the outcome);
   delete the key on anything else (5xx, unexpected errors) so a retry runs again.

### 3.8 Audit

- `AuditService.record(tx, orgId, event)` inserts inside the caller's transaction, so the audit row commits or rolls
  back with the change it describes.
- `recordForOrg(orgId, event)` opens its own tenant transaction, for changes the auth library makes outside our
  transactions (organization hooks: `organization.created`, `member.added`, `member.removed`, `member.role_updated`,
  `invitation.created`).
- `GET /v1/audit-events?limit=` returns the newest events, `limit` clamped to 1..200, default 50.

### 3.9 Routes

| Route | Auth | Result |
|---|---|---|
| `GET/POST /v1/auth/*` | Public or session | Better Auth: sign-up, sign-in, verify email, organizations, invitations |
| `GET /v1/me` | Session or API key | `{ principal, organization }` |
| `POST /v1/api-keys` | Session, owner or admin | `201` with the secret once; `403` for API keys or members; `400` invalid body |
| `GET /v1/api-keys` | Session or API key | `{ data: [{ id, name, start, lastRequest, expiresAt, createdAt }] }`, never the secret |
| `DELETE /v1/api-keys/:id` | Session, owner or admin | `204`; `404` if not this org's key |
| `GET /v1/audit-events` | Session or API key | `{ data: [...] }` newest first |
| `GET /healthz` | None | `200 { status: 'ok' }` |
| `GET /readyz` | None | `200` with checks, or `503` if Postgres does not answer. A missing Valkey is only told (Phase 8, D8) |

Validation: a global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted` and `transform`; unknown body fields
are a `400`.

### 3.10 Configuration (`apps/api/src/config/env.ts`, `.env.example`)

| Variable | Rule | Local default |
|---|---|---|
| `NODE_ENV` | `development`, `test`, `production` | `development` |
| `PORT` | positive integer | `4100` |
| `API_URL`, `WEB_URL` | URLs | `http://localhost:4100`, `http://localhost:3100` |
| `DATABASE_URL` | URL, as `kataar_app` | port `5442` |
| `DATABASE_OWNER_URL` | used only by `apps/api/scripts/migrate.ts` | as `kataar_owner` |
| `VALKEY_URL` | URL | port `6400` |
| `BETTER_AUTH_SECRET` | at least 32 characters | dev-only value |
| `SMTP_URL`, `MAIL_FROM` | URL, string | Mailpit on `1030` |
| `OTEL_SERVICE_NAME`, `OTEL_EXPORTER_OTLP_ENDPOINT` | read by the OTel SDK itself | `kataar-api`, `http://localhost:4318` |

`loadEnv` fails the boot with every invalid variable listed. `pnpm dev` copies `.env.example` to `.env` if missing.

### 3.11 Local ports

Chosen to avoid ports already used on the development machine by other stacks (PLAN.md section 9): API 4100, web
3100, Postgres 5442, Valkey 6400, Mailpit 8030 (SMTP 1030), Grafana 3300, OTLP 4317/4318.

### 3.12 Build, test and CI

- `tsc -p tsconfig.json` type checks only (`noEmit`); strict, `noUncheckedIndexedAccess`, `nodenext` modules.
- `swc src -d dist` builds; `.swcrc` keeps legacy decorators and decorator metadata (Nest DI needs them) and class
  names.
- Vitest runs through `unplugin-swc` for the same reason. Two projects: `unit` (`src/**/__test__/*.spec.ts`, no I/O) and
  `integration` (`test/**/*.test.ts`) with a global setup that starts one Postgres 19 container (with the same
  `01-roles.sql` and all migrations) and one Valkey container for the whole run.
- `pnpm dev`: start the stack, migrate, build, then SWC watch plus `node --watch-path=dist` in parallel (pnpm runs
  every `watch:*` script).
- CI (`.github/workflows/ci.yml`): Node from `.nvmrc`, `pnpm install --frozen-lockfile`, typecheck, lint, build,
  test. Concurrent runs for the same ref cancel each other.

---

## 4. Decisions

### D1. A modular monolith in NestJS 12 on Fastify 5

- **Context:** one developer, many modules (identity, catalog, inventory, checkout, payments, ledger, ...), and a
  plan to split services only when load data demands it.
- **Decision:** one deployable API split into modules, where each changes only its own tables,
  and may read others' in its queries; NestJS for dependency injection and module structure, Fastify as the HTTP engine.
- **Alternatives considered:** microservices from day one (network hops, distributed transactions and deploy
  overhead before any load exists); Express under Nest (slower, weaker hooks); a lighter framework like Hono (less
  structure for a large modular codebase, and the developer knows Nest deeply).
- **Consequences:** in-process calls and single-database transactions (an inventory change and its audit row commit
  together). Since Phase 3 `pnpm lint` checks which code may import which (`docs/architecture.md`); that a
  module changes only its own tables is still up to review.
- **Revisit when:** one module's load or deploy cadence differs sharply from the rest (PLAN.md section 3 says split
  then, not before).

### D2. TypeScript 7 for type checking, SWC for building and testing

- **Context:** TypeScript 7 (the Go compiler) is 8 to 12 times faster, but it ships no JavaScript API, so tools that
  `import 'typescript'` (ts-node, ts-jest, the Nest CLI compiler, typescript-eslint) do not work with it. Nest needs
  decorator metadata, which esbuild (Vite's default transform) does not emit.
- **Decision:** `tsc` only type checks (`noEmit`). SWC compiles source for `dist/` and, through `unplugin-swc`, for
  Vitest, with legacy decorators and decorator metadata on.
- **Alternatives considered:** TypeScript 5.x with `tsc` builds (slower, and the plan targets the current compiler);
  esbuild or tsx (no `emitDecoratorMetadata`, so Nest constructor injection by type breaks).
- **Consequences:** two tools see the code (tsc for types, SWC for output), so `isolatedModules` is on to keep them in
  agreement. Tooling choices must avoid anything that imports the TypeScript compiler API.
- **Revisit when:** TypeScript 7 ships a stable programmatic API, or a tool we need cannot run without one.

### D3. oxlint instead of ESLint

- **Context:** typescript-eslint depends on the TypeScript compiler API (see D2) and is slow.
- **Decision:** oxlint with the `typescript`, `unicorn`, `import`, `node` and `vitest` plugins; correctness rules are
  errors, suspicious ones warnings; `no-explicit-any` and `no-console` are errors (`.oxlintrc.json`).
- **Alternatives considered:** ESLint flat config (type-aware rules, but the compiler API problem and speed).
- **Consequences:** no type-aware lint rules. Type safety comes from `strict` tsc settings instead.
- **Revisit when:** a rule we need exists only in ESLint (PLAN.md section 5 keeps that door open).

### D4. pnpm workspaces with pinned versions, a release-age gate and an install-script allowlist

- **Context:** supply-chain attacks increasingly ship through freshly published package versions and `postinstall`
  scripts.
- **Decision:** pnpm 12 workspaces; exact versions in `package.json`; pnpm's release-age policy left on (very new
  releases are refused, so we pin a slightly older version rather than adding exclusions); `allowBuilds` in
  `pnpm-workspace.yaml` lists the only packages allowed to run install scripts (`@swc/core`, `esbuild`); CI installs
  with `--frozen-lockfile`.
- **Alternatives considered:** npm or Yarn (weaker defaults for script control); Turborepo now (one app does not need
  task orchestration).
- **Consequences:** upgrades are deliberate; a brand-new package version may need a short wait.
- **Revisit when:** builds get slow enough to need caching (add Turborepo; Phase 3 added a second app and did not), or a needed security fix is younger than the gate.

### D5. Postgres 19 as the single source of truth, with uuidv7 ids and timestamptz everywhere

- **Context:** money and inventory need transactions, constraints and row-level security; ids must be safe to expose
  and sort by creation time.
- **Decision:** Postgres 19 for all durable state. Primary keys default to native `uuidv7()`. All timestamps are
  `timestamptz`, including the auth tables (the generator emits `timestamp`, so a script rewrites them).
- **Alternatives considered:** bigserial ids (leak volume, collide across shards later); uuidv4 (random inserts
  scatter the primary key index); `timestamp without time zone` (ambiguous instants).
- **Consequences:** ids are unguessable and time-ordered (lists can order by `id`). Requires Postgres 18 or later.
- **Revisit when:** never for these; they are cheap to keep.

### D6. Drizzle ORM with SQL migrations generated from the schema

- **Context:** the core of the product is SQL that ORMs tend to hide: conditional updates, `FOR UPDATE SKIP LOCKED`,
  partial indexes, check constraints, RLS policies.
- **Decision:** Drizzle 0.45 with the schema in TypeScript (`apps/api/src/common/db/schema/`), migrations generated
  by drizzle-kit into `apps/api/drizzle/` and applied as `kataar_owner`. Hand-written SQL is appended to a migration
  when drizzle cannot express it.
- **Alternatives considered:** Prisma (hides locking clauses, weaker RLS story, heavier runtime); raw `pg` only (no
  typed query results, more boilerplate).
- **Consequences:** queries stay close to SQL and fully typed. Drizzle builds SQL at runtime on every call, which later
  showed up as CPU cost (Phase 1, D18 there).
- **Revisit when:** the query builder's CPU cost limits a hot path (a `ponytail:` marker in `holds.service.ts` tracks
  this since Phase 1).

### D7. Two database roles: the owner migrates, the app role cannot bypass RLS

- **Context:** RLS does not apply to a table's owner or to superusers. If the API connected as the owner, every
  policy would be decorative.
- **Decision:** `kataar_owner` owns the schema and runs migrations. `kataar_app` (`NOBYPASSRLS`) is what the API
  connects as, with only DML privileges granted through default privileges.
- **Alternatives considered:** one role with `FORCE ROW LEVEL SECURITY` (the owner could still disable it; DDL rights
  would stay with the runtime); application-only filtering (one forgotten `where org_id = ?` leaks data).
- **Consequences:** the API cannot run DDL or turn RLS off (tested: `alter table ... disable row level security`
  fails with "must be owner"). Migrations need a second connection string.
- **Revisit when:** never; a production deployment keeps the same split with managed-database roles.

### D8. Tenant isolation through RLS keyed on a transaction-local setting

- **Context:** 10k organizers in one database; a leak between organizers is the worst bug a SaaS can have.
- **Decision:** every tenant table has `org_id` and the `tenant_isolation` policy (section 3.3). The org is set per
  transaction by `TenantDb.withTenant` with `set_config('app.org_id', orgId, true)`. No org set means no rows.
- **Alternatives considered:** schema per tenant (10k schemas, painful migrations); database per tenant (cost,
  connection count); app-level `where` clauses only (one mistake leaks).
- **Consequences:** a forgotten filter returns nothing rather than everything. Every tenant query must run inside
  `withTenant`. Auth tables are the deliberate exception (section 3.2).
- **Revisit when:** a cell or shard holds a single large organizer, where per-database isolation may also apply.

### D9. Better Auth for identity, organizations and API keys

- **Context:** sign-up with verification, sessions, organizations with roles and invitations, API keys, and later
  passkeys; building these by hand is weeks of security-sensitive work.
- **Decision:** Better Auth 1.7 with the organization and api-key plugins, Drizzle adapter on our Postgres, sessions
  stored in Postgres and cached in Valkey (`secondaryStorage`), email verification required, minimum password length
  12, ids generated as uuid.
- **Alternatives considered:** Auth.js (weaker organization and API key story); Clerk or Auth0 (user data held by a
  third party, cost per active user, harder DPDP story); Keycloak (another service to run); hand-rolled (risk).
- **Consequences:** auth tables follow the library's shape and live outside RLS. The library is reached through a
  Fastify bridge (D10).
- **Revisit when:** buyer passkeys land (Phase 3), or the library blocks a requirement.

### D10. Mount the auth library under `/v1/auth` through a small Fastify bridge

- **Context:** Better Auth speaks the Web `Request`/`Response` API; Nest on Fastify speaks Fastify objects.
- **Decision:** one raw Fastify route, `GET|POST /v1/auth/*`, converts in both directions
  (`apps/api/src/modules/auth/helpers/fastify-bridge.ts`), preserving multiple `Set-Cookie` headers. Fastify has already
  parsed the JSON body, so the bridge re-serializes it.
- **Alternatives considered:** a Nest controller per auth route (duplicates the library); a community Nest adapter
  (another dependency for about 25 lines).
- **Consequences:** auth routes skip Nest guards, pipes and interceptors. Phase 1 added the client address header
  here (see Phase 1, D16).
- **Revisit when:** Fastify or Better Auth ships an official adapter that covers the same ground.

### D11. Organization API keys, managed only through our own routes

- **Context:** organizers integrate server to server; keys must be scoped to an organization, revocable, audited, and
  creatable only by people allowed to.
- **Decision:** keys reference the organization; prefix `kt_` so they are recognizable in logs and by secret
  scanners; the library's HTTP key routes are closed by a `before` hook; `/v1/api-keys` allows only owner or admin
  sessions to create and revoke; the secret is returned once and the create route is idempotency-exempt.
- **Alternatives considered:** the library's own routes (no org-role checks and no audit trail); per-user keys (a key
  must survive the person who created it leaving).
- **Consequences:** every API key has full rights in its org (tracked:
  `ponytail: every org API key has full rights; add scoped keys (read-only, per-event) when an organizer needs to hand
  a key to a third party.`).
- **Revisit when:** that trigger, or third-party apps (Phase 5 or 7).

### D12. One guard resolves every caller to a `Principal`

- **Context:** handlers must not care whether a session or an API key called; they need an org id and, for users, a
  role.
- **Decision:** `PrincipalGuard` produces a discriminated union `{ kind: 'user', userId, orgId, role } |
  { kind: 'api_key', keyId, orgId }`. Users must have an active organization and be a member of it.
- **Alternatives considered:** separate guards per auth method (every route would need both); trusting the session's
  active org without a membership check (a removed member's session would keep working).
- **Consequences:** a membership lookup on every session request. Authorization rules switch on `kind`.
- **Revisit when:** member lookups show up in profiles (cache with the session).

### D13. Stripe-style idempotency keys stored in Postgres, per organization

- **Context:** clients retry on timeouts; a retried "create hold" or "pay" must not happen twice.
- **Decision:** a global interceptor and an `idempotency_keys` table (section 3.7): per-org keys, request-hash
  mismatch `422`, concurrent duplicate `409`, replay with `Idempotent-Replayed: true`, client errors replayed, server
  errors release the key, a 60 s takeover for abandoned claims, 24 h retention.
- **Alternatives considered:** Valkey for keys (fast, but a cache flush would let duplicates through); no
  idempotency until payments (every API client would have to handle duplicates itself).
- **Consequences:** two extra tenant transactions per keyed request. Expired keys are deleted lazily (tracked:
  `ponytail: an expired key is deleted only when the same key comes back; add a sweeper job in apps/worker when the
  table passes a few million rows.`).
- **Revisit when:** that trigger.

### D14. The audit trail is written in the same transaction as the change

- **Context:** PLAN.md promises an audit row for every money and inventory mutation; an audit row that can be lost
  while the change survives is worthless.
- **Decision:** `AuditService.record(tx, ...)` inside the caller's transaction; `recordForOrg` only for changes the
  auth library commits itself.
- **Alternatives considered:** an event stream or log shipping (can lose or reorder entries relative to the data);
  database triggers (no actor information).
- **Consequences:** audit writes add latency to every mutation. Library-driven changes are audited in a separate
  transaction, so in a crash between the two the change can exist without its row.
- **Revisit when:** the outbox exists (Phase 2 onward) and audit volume justifies shipping rows elsewhere.

### D15. Validate configuration once, at boot

- **Context:** a missing or malformed variable should stop the process at start, not fail a request at 3 am.
- **Decision:** a zod schema parsed in `loadEnv`; the result is injected as `ENV`. Every problem is listed in one
  error.
- **Alternatives considered:** `@nestjs/config` (more machinery for the same result); reading `process.env` ad hoc.
- **Consequences:** tests override `ENV` with `testEnv()` plus per-test overrides.
- **Revisit when:** secrets move to a secret manager (Phase 8).

### D16. Valkey 9.2 for cache and counters, reached through ioredis

- **Context:** sessions cache, rate-limit counters now; queue state and seat bitsets later (Phase 3 and 4).
- **Decision:** Valkey (the open-source Redis fork) with ioredis, `maxRetriesPerRequest: 2`, as a cache only: losing
  it must never lose data (sessions are also in Postgres).
- **Alternatives considered:** Redis 8 (license); Postgres for counters (row-lock contention under a crowd).
- **Consequences:** callers must tolerate Valkey being down (Phase 1's rate limit fails open for this reason).
- **Revisit when:** Phase 4 queue state needs persistence settings or clustering.

### D17. OpenTelemetry auto-instrumentation loaded before the app, Grafana LGTM locally

- **Context:** PLAN.md wants one trace from edge to ledger. ESM modules can only be patched by a loader hook
  registered before they load.
- **Decision:** `apps/api/src/instrumentation.ts`, loaded with `node --import`, registers the OTel ESM hook and starts
  the Node SDK with auto-instrumentations (filesystem instrumentation disabled as noise). The exporter is configured
  by the standard `OTEL_*` variables. Locally, `grafana/otel-lgtm` receives OTLP on 4317/4318 and serves Grafana on
  3300.
- **Alternatives considered:** manual spans only (no database or HTTP client spans); a vendor agent (lock-in).
- **Consequences:** a small per-request overhead; load tests run without the preload to measure the code alone.
- **Revisit when:** production observability is chosen (Phase 8).

### D18. Separate liveness from readiness

- **Context:** a load balancer should not restart an instance just because Postgres blipped, but should stop sending
  it traffic.
- **Decision:** `/healthz` answers if the process runs; `/readyz` runs `select 1` and a Valkey `PING` and answers
  `503` with per-dependency checks if either fails.
- **Alternatives considered:** one endpoint (restarts healthy processes during a database failover).
- **Consequences:** none worth noting. Phase 1 exempts both from rate limiting.
- **Changed in Phase 8, D8:** only Postgres decides. A missing Valkey is still told, but no longer answers `503`.
- **Revisit when:** more dependencies join the request path (Kafka is not one; it is async).

### D19. Real Postgres and Valkey in tests, through Testcontainers

- **Context:** the system's guarantees live in Postgres (RLS, constraints, locks). Mocking the database would test
  nothing that matters.
- **Decision:** one Postgres 19 and one Valkey container per test run, created by Vitest's global setup with the same
  role script and migrations as development; tests connect as `kataar_app`, so RLS is exercised in every test.
  Pure rules get fast unit tests in a separate Vitest project.
- **Alternatives considered:** pg-mem or SQLite (no RLS, no locking semantics); a shared dev database (flaky,
  order-dependent).
- **Consequences:** integration tests need Docker (also in CI) and take seconds to start.
- **Revisit when:** the suite gets slow enough to shard across CI runners.

### D20. Mail through SMTP, caught by Mailpit locally

- **Context:** sign-up requires email verification; tests and local development must not send real mail.
- **Decision:** nodemailer with `SMTP_URL`; Mailpit catches everything locally (UI on 8030); tests replace
  `MailService` with an in-memory capture.
- **Alternatives considered:** a provider SDK now (lock-in before a provider is chosen).
- **Consequences:** mail is sent inside the request. Phase 2 onward moves slow side effects to the outbox.
- **Revisit when:** a transactional mail provider is chosen.

---

## 5. Concepts

### Row-level security (RLS)

A Postgres table with RLS enabled filters every query through its policies. `USING (expr)` decides which existing
rows a role can see, update or delete; `WITH CHECK (expr)` decides which new or changed rows it may write. Policies do
not apply to superusers, to roles with `BYPASSRLS`, or to the table owner (unless `FORCE ROW LEVEL SECURITY`). That is
why the API connects as a separate, non-owner role: the policy is then the database's rule, not a convention.

### Transaction-local settings and connection pools

`set_config(name, value, is_local)` stores a custom setting. With `is_local = true` it lasts only until the end of the
current transaction. A connection pool hands the same physical connection to many requests in turn; a session-level
setting would leak from one request (org A) to the next (org B). A transaction-local one cannot. The RLS test runs
every query over one connection to prove it.

### Fail-closed defaults

A system fails closed when a missing input denies access instead of granting it. Here, no org setting means the policy
compares `org_id` with null, which is never true, so the query returns nothing.

### Idempotency keys

The client generates a unique key per logical operation and sends it with every retry. The server records the first
outcome under the key and returns it again for retries with the same request, so "at least once" delivery from the
client becomes "exactly once" in effect. Storing the request hash catches a client that reuses a key for a different
request.

### Liveness and readiness

Liveness answers "should this process be restarted"; readiness answers "should it receive traffic now". Conflating
them restarts healthy processes whenever a shared dependency is briefly down.

### Decorator metadata in NestJS

Nest injects constructor parameters by their TypeScript types. Those types exist only at compile time; the compiler
must emit them as runtime metadata (`emitDecoratorMetadata`) for Nest to read with `reflect-metadata`. SWC can, esbuild
cannot, hence D2. Tokens such as `ENV`, `DB` or `VALKEY` (symbols with `@Inject`) are used where a type alone is
ambiguous.

### OpenTelemetry auto-instrumentation in ESM

Instrumentation works by wrapping library functions when the library is loaded. In CommonJS that means patching
`require`; in ESM it needs a loader hook registered with `module.register` before the libraries load, which is why the
SDK file is passed to `node --import`.

---

## 6. How it is proven

| Promise | Proof |
|---|---|
| Org A cannot read or write org B's rows | `apps/api/test/rls.test.ts`: each org sees only its rows; inserting another org's row fails with "violates row-level security policy"; no org set returns nothing, on a connection that served a tenant before; updates touch only the current org; the app role cannot disable RLS |
| Identity flow works end to end | `apps/api/test/identity.e2e.test.ts`: sign-up, verification, organization, API key, audit trail; organizations kept apart; only owners and admins manage keys; unverified, unauthenticated and malformed requests refused |
| Idempotency | `apps/api/test/idempotency.test.ts`: replay, mismatch `422`, no key runs every time, client errors replayed, server errors released, concurrent duplicate `409`, keys scoped per org, oversized key `400` |
| Fresh-clone bootstrap | `pnpm dev` (manual check at phase end) |
| Traces | Manual check in Grafana Tempo at phase end |
| CI | `.github/workflows/ci.yml` green on `2512110` |

17 integration and e2e tests at the end of Phase 0.

---

## 7. Known limits and deferred work

`ponytail:` markers from Phase 0:

| Where | Ceiling | Upgrade trigger |
|---|---|---|
| `apps/api/src/common/db/db.module.ts` | Fixed pool of 20 connections per instance | Make it configurable and put PgBouncer in front when cells are sized for production |
| `apps/api/src/common/idempotency/idempotency.service.ts` | Expired keys deleted only when the same key returns | Sweeper job in `apps/worker` when the table passes a few million rows |
| `apps/api/src/modules/audit/controllers/audit.controller.ts` | Newest 200 events, no cursor | Keyset pagination when the dashboard shows full history |
| `apps/api/src/modules/auth/helpers/permissions.ts` (Phase 1 wording) | Every org API key has full rights | Scoped keys when an organizer hands a key to a third party |

Open questions carried forward:

- Fixed in Phase 2 (migration `0006_integrity_fixes.sql`): `audit_events` was writable (update, delete) by
  `kataar_app`; the API role can now only insert and read it, like the ledger.
- Audit rows for library-driven changes commit separately from the change (D14).
- Passkeys for buyers (Phase 3); secret management for production (Phase 8).

---

## 8. References

- Postgres row security policies: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- `set_config` and configuration functions: https://www.postgresql.org/docs/current/functions-admin.html
- Postgres `uuidv7()`: https://www.postgresql.org/docs/current/functions-uuid.html
- Better Auth: https://www.better-auth.com/docs (organization and API key plugins)
- Stripe on idempotent requests: https://docs.stripe.com/api/idempotent_requests
- Brandur Leach, "Implementing Stripe-like idempotency keys in Postgres": https://brandur.org/idempotency-keys
- Drizzle ORM (RLS and migrations): https://orm.drizzle.team/docs/rls
- OpenTelemetry JS, ESM support: https://opentelemetry.io/docs/languages/js/
- Testcontainers for Node: https://node.testcontainers.org/
- TypeScript 7 announcement: https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
- oxlint: https://oxc.rs/docs/guide/usage/linter
