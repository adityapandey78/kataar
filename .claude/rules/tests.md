---
paths:
  - "**/__test__/**"
  - "apps/api/test/**"
  - "apps/web/e2e/**"
---
# Tests

- Write the test first and see it fail for the right reason.
- Test what is promised, through the public function or route, not how it is done. A refactor should not break tests.
- The name states the promise: "refunds a payment that arrives after the hold expired".
- Unit tests sit in `__test__` beside the code and touch no network or database. Real Postgres, Valkey and Kafka are for `apps/api/test`. Do not mock the database.
- Write the words and codes themselves, not our constants: a test that reads the constant does not notice when it changes.
- Reuse `apps/api/test/support.ts`, `fixtures.ts`, `checkout-driver.ts` (`openTestStore`) and `apps/web/e2e/support.ts`.
- For money, inventory and access, also test the race, the repeat and the stranger: two at once, the same twice, someone else's.
- Use a property test (fast-check) when the rule holds for every input.
- Wait for a condition (`eventually`, `expect.poll`), never for a time. Do not add a retry to hide a failure: find the cause.
- In the browser, find things as a person does: by role and name.
