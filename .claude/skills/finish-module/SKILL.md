---
name: finish-module
description: The checks, reviews and document updates that end every module or larger change in Kataar. Use when the code of a module, feature or refactor is written, before saying it is done.
---
# Finish a module

1. **Checks.** Run `pnpm typecheck`, `pnpm lint`, and the unit tests of all packages together. Then
   `pnpm --filter @kataar/api test:integration` alone, because it needs the whole machine. Then `pnpm test:e2e` if the
   storefront or a route it uses changed. Fix causes, not symptoms.
2. **Reviews.** Start `architecture-reviewer`, `security-reviewer` and `test-reviewer` at the same time. Give each the
   list of changed files and one sentence on the purpose, not your opinion. Check each finding in the code before acting.
3. **Less code.** Read the diff once more only to remove: anything unused, written twice, or added for later. List new
   `ponytail:` comments and check each names its limit and its replacement.
4. **Documents**, in the same change:
   - `docs/decisions/phase-<n>.md`: what was decided, what else was considered, what it costs, how it is proven, known limits.
   - `docs/architecture.md` if a module, folder, dependency or rule changed.
   - `README.md` if a command, route or setting changed; `PLAN.md` if the plan did.
   - `docs/benchmarks/` if the change claims a speed.
5. **Fix, then run step 1 again** for what the fixes touched.
6. **Report** what changed, what was checked with results, what was not checked, and what is left. Do not commit or push.
