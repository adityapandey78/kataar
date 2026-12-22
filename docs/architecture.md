# Code structure

Two apps, each split by business area. `pnpm lint` checks the import rules below, so CI refuses a change that breaks them.

## API (`apps/api/src`)

```
main.ts, worker.ts     the two entry points
app.module.ts          puts the modules together
config/                the environment, validated once at start
common/                shared by every module; knows none of them
  audit/ cache/ clock/ db/ errors/ events/ http/ idempotency/ mail/ validation/ workflows/
  constants/           lists that tables and business rules both use (statuses, ledger accounts)
  types/
modules/<area>/        audit, auth, catalog, checkout, health, inventory, ledger, payments, realtime, store, tickets
  <area>.module.ts
  controllers/         HTTP: reads the request, calls a service
  services/            use cases and their transactions
  repositories/        queries shared by several services (inventory only, so far)
  domain/              business rules as plain functions: no framework, database or network
  dto/ guards/ decorators/ helpers/ providers/
worker/                outbox relay and emails, the second process
```

A module has only the folders it needs. Tests of one file sit in a `__test__` folder beside it; tests that need a real
database are in `apps/api/test`.

## Storefront (`apps/web/src`)

```
app/                   routes only: read the address, fetch, render a module's page
common/                shared by several modules
  components/ helpers/ hooks/ services/ types/ constants.ts
modules/<area>/        landing, store, event, checkout, tickets, auth
  pages/               one per route: owns data, session, timers and navigation
  components/          what it looks like; no fetching
  helpers/             plain functions
  hooks/ services/     state shared by components; calls to the API and to Razorpay
  constants.ts types.ts
```

## Import rules

| Code in | May import |
|---|---|
| `common`, `config` | each other, never a module |
| API `modules/<area>` | `common`, `config`, and other modules as long as no loop forms |
| any `domain/` | itself, Node, and `common`'s constants, types and domain errors |
| `worker` | `common`, `config` |
| storefront `modules/<area>` | `common` only; what two modules need moves to `common` |

The rules are in `scripts/boundaries.ts`, with tests in `scripts/boundaries.test.ts`.

## Why it is like this

- **Tables stay together** in `common/db/schema`. They reference each other (tickets to bookings to holds to events), so
  a schema per module would bring the loops back.
- **Status lists are in `common/constants`**, because a table's check constraint and the rules about it need the same list.
- **Writing the audit log is in `common/audit`; reading it is a module.** Sign-in writes audit events and the audit route
  needs sign-in, which was a loop.
- **Holds and bookings are separate services.** `HoldsService` takes and gives back inventory, `BookingsService` sells it
  and takes a sale back. Both use the queries in `inventory/repositories`, so there is one place for each lock.
