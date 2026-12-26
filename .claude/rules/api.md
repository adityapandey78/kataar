---
paths:
  - "apps/api/**/*.ts"
---
# API code

- A module has only the folders it needs: `controllers`, `services`, `repositories`, `domain`, `dto`, `guards`, `decorators`, `helpers`, `providers`, `constants`, `types`.
- `domain/` imports no framework, database or network: only itself, Node, `@kataar/shared`, `date-fns`, `es-toolkit`, the `constants` and `types` of its own module, and `common`'s constants, types, helpers and domain errors. `common/helpers` keeps to the same.
- Modules import each other in one direction. When you add or remove a dependency, update the diagram in `docs/architecture.md`; lint compares them.
- A module changes only its own tables. It may read others' in its queries. To change another's, call its service with your transaction (`tx`).
- Take locks in the order the existing code does, and never wait on a seat another buyer is taking: fail fast.
- A route that acts for a member checks a permission (`assertCan`; who has which is in `packages/shared/src/constants/access.ts`); one that acts for a buyer filters by that buyer. "Not yours" answers 404, like "does not exist".
- Refusals are `DomainError`, `ConflictError` or `BadRequestError` with a stable `code` such as `hold.sold_out`. Clients depend on codes: never rename one.
- Every input goes through a DTO with limits on length, count and range.
- Changes to money, access or inventory write an audit event in the same transaction.
- A service method behind a store route declares its return type from `@kataar/shared`.
- Imports are `@/...` and end in `.js`.
- Migrations: change `apps/api/src/common/db/schema`, then `pnpm --filter @kataar/api db:generate --name <change>`. Never edit one that is merged. Old code must keep working while a migration rolls out.
