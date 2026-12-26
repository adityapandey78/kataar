# Tests and quality

A ticket shop makes promises: no seat is sold twice, no rupee gets lost, and what the page says is true. This chapter shows how we check these promises before a change reaches anybody.
There are tests of many kinds, rules that a machine checks, and guards that stop a mistake on its way to GitHub. Everybody who changes Kataar needs them, and so does everybody who has to believe us.

## What people see

Asha sees nothing of this. The person who changes the code does:

1. They write a test that says what should happen, and it fails.
2. They write the code until the test passes.
3. They run `pnpm lint` and `pnpm typecheck`. A wrong import, a bare word in an `if`, or a document that names a missing file stops here.
4. They commit. Git itself refuses a commit that holds a key or an `.env` file.
5. They open a pull request, which is a change that asks to be taken in. GitHub now runs everything again on clean machines, with real databases and a real Chrome. This is **CI**, short for "continuous integration". Then the owner reads it and merges it.

## The idea in one picture

Many quick tests at the bottom, few slow ones at the top. Each floor finds faults that the floor below cannot see.

```mermaid
flowchart TB
  L["Load tests: is it fast enough? By hand"]
  C["Chaos: what if a process dies?"]
  B["Browser tests: can Asha buy in Chrome?"]
  M["Model tests: random steps against a simple model"]
  I["Integration tests: real Postgres, Valkey, Kafka"]
  U["Unit and property tests: one rule, no database"]
  S["Types and lint: does it fit together?"]
  L --- C --- B --- M --- I --- U --- S
```

How many there are, counted in the source on 26 December 2026. A test with a table of examples counts once, so more than this run.

| Where | Tests | Kind |
|---|---|---|
| `apps/api/src` | 449 | unit and property |
| `apps/web/src` | 697 | unit |
| `packages/shared` and `packages/sdk` | 115 | unit and property |
| `packages/demo` | 36 | unit, on the saved answers |
| `apps/gate` | 42 | unit, and integration with a real Valkey |
| `apps/api/test` | 891 | integration, model, chaos |
| `apps/web/e2e` | 291 | browser, on a phone and on a desktop |
| `scripts` | 23 | the tests of our own lint rules, the guard and the hook for agents |

## How it works, step by step

### 1. Unit tests: one rule at a time

A **unit test** calls one function and looks at the answer. It needs no database and no network, so all of the API's take about a second. This works because the rules of Kataar stand apart as plain functions, in folders named `domain`.
From `apps/api/src/modules/inventory/domain/__test__/hold-lifecycle.spec.ts`:

```ts
  it('treats a seat whose hold expired as free, from the expiry instant on', () => {
    expect(isSeatFree({ status: 'held', holdExpiresAt: now }, now)).toBe(true);
    expect(isSeatFree({ status: 'held', holdExpiresAt: secondsFromNow(-60) }, now)).toBe(true);
  });
```

Two things are typical. The name is a promise, so the list of tests reads like a description of the system. And the test writes the word `'held'` itself, not our constant for it. If somebody changes the constant by mistake, the test fails.

The website's unit tests live by one more trick. `apps/web/vitest.config.ts` says that the computer stands in Los Angeles. A page that shows a time in the zone of the device, and not in the zone of the venue, fails at once.

### 2. Property tests: a rule for every number

An example shows that something works for 40 and for 502. A **property test** states what must be true for every number, and a library (fast-check) tries a hundred random ones.

Standing places are split into buckets, so that a thousand buyers do not wait for one row ([holding seats](03-holding-seats.md)). Whatever the size of the floor, no place may get lost. From `apps/api/src/modules/inventory/domain/__test__/ga-buckets.spec.ts`:

```ts
  it('always sums to the capacity with bucket sizes at most one apart', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500_000 }), (capacity) => {
        const buckets = planBuckets(capacity);
        expect(buckets.reduce((a, b) => a + b, 0)).toBe(capacity);
        expect(Math.max(...buckets) - Math.min(...buckets)).toBeLessThanOrEqual(1);
        expect(buckets.every((size) => size > 0)).toBe(true);
      }),
    );
  });
```

The same is done for the ledger, prices, ticket codes, hall layouts and the draw of the waiting room.

### 3. Integration tests: with real databases

An **integration test** sends a request to the whole API and lets it talk to a real Postgres. We do not use a pretend database, because our promises live in the real one: locks, constraints and the rule that one organizer cannot read another's rows.

**Testcontainers** is a library that starts a program in a container for a test and throws it away afterwards. `apps/api/test/containers.ts` starts Postgres 19 and Valkey 9.2, creates the same database users as everywhere else, and runs the same migrations as a deploy.
The tests connect as `kataar_app`, the user without special rights, so tenant isolation is checked in every test.
Only the worker uses Kafka, so only `apps/api/test/worker.test.ts` starts one. It checks, for example, that a sale made while no worker was running is mailed once, also with two workers up.

Most files share one Postgres and run side by side. Three groups run alone, each with stores of their own, because they look at everybody's data: the worker, trust and figures, and videos. `apps/api/vitest.config.ts` names them.

### 4. Races: many buyers, one moment

Some faults only show when two things happen at once. So the tests let them happen at once. From `apps/api/test/inventory-concurrency.test.ts`:

```ts
    const attempts = await race(
      event.id,
      Array.from({ length: 60 }, () => ({ seatIds: pair })),
    );

    expect(attempts.filter((attempt) => attempt.outcome === 'created')).toHaveLength(1);
    expect(attempts.every((attempt) => RACE_OUTCOMES.has(attempt.outcome))).toBe(true);
```

60 buyers want the same two seats. One gets them. The last row matters as much: everybody else gets a polite answer from a short list, and never "500 internal error".

### 5. Model tests: random stories

An example test follows the story that its author thought of. A **model-based test** makes up stories. `apps/api/test/inventory.property.test.ts` builds a tiny hall with 6 seats and 8 standing places, then runs up to 30 random steps: hold, confirm, release, jump forward in time. It does so 40 times.

Beside the real API stands a **model**: a very simple program in memory that says what should be true.

```ts
  isSeatFree(seatId: string): boolean {
    if (this.soldSeats.has(seatId)) {
      return false;
    }
    const holder = this.seatHolder.get(seatId);
    return holder === undefined || !this.isLive(holder);
  }
```

After each step, every seat in the API must be what the model says. When they differ, fast-check **shrinks** the story: it removes steps until only those remain that are needed for the fault.
We tested the test. We put a bug into the code on purpose, so that seats of an expired hold were never freed. The test found it and shrank it to "place one seat, advance 500 s" (`docs/decisions/phase-1.md`, D21). The same idea guards the limit for each person, the prices of batches, and "on sale now" in Explore.

### 6. Moving time

A hold lives for 8 minutes. No test waits 8 minutes. Every service asks a small object for the time, the `CLOCK`, and in tests that object is this one, from `apps/api/test/support.ts`:

```ts
/** Real time plus an offset the test can move forward, e.g. past a hold's expiry. */
export class TestClock implements Clock {
  private offsetMs = 0;
  // ...
  advance(seconds: number): void {
    this.offsetMs += seconds * 1000;
  }
}
```

So a test says `testApp.clock.advance(HOLD_TTL_SECONDS + 1)` and the hold is over. In the browser tests, Playwright moves the clock of the page in the same way, with `page.clock`.

### 7. A payment company that does what we say

A real payment company does not fail when a test asks it to. So `apps/api/test/fakes/payment-providers.ts` is a small web server that behaves like Razorpay and Stripe: the same addresses, the same answers, the same signatures on its messages. The API calls it over real HTTP and does not know the difference.

A test can tell it what to do next:

- `failNext(503, 1000)`: be out of order for the next thousand calls.
- `loseRefundAnswers`: do the refund, but let the answer get lost on the way. The hardest case with money.
- "The buyer pays", "the payment fails", "the buyer pays twice": each gives back a signed message, and the test decides when it arrives, how often, and in what order.

One test (`webhooks from the fake` in `apps/api/test/payment-providers.test.ts`) feeds these messages to our real adapters, so the fake cannot drift away from what the code expects. The check for robots has a fake too, `apps/api/test/fakes/turnstile.ts`.

### 8. Chaos: pull the plug

"A refund happens exactly once" is a promise about crashes. So `apps/api/test/chaos.e2e.test.ts` builds the API as a deploy does, starts it as a process of its own, and kills it:

```ts
    /** SIGKILL: no shutdown hooks, no finally blocks, open transactions abandoned mid-statement. */
    async kill(): Promise<void> {
      const exited = new Promise((resolve) => this.child.once('exit', resolve));
      this.child.kill('SIGKILL');
      await exited;
    }
```

Then it starts a new one and looks at the money. The stories:

1. A refund is running, the payment company is down, and our process dies. The next process finishes the refund, once.
2. An event with 60 orders is cancelled. We ask twice, the process dies on the way, and the payment company refuses some refunds. Each buyer gets their money at most once, and what was refused is shown as still owed.
3. The process dies in the middle of 12 payment messages.
4. A **storm**: 15 checkouts whose buyers pay, pay twice, fail first, pay late or walk away. Messages are copied, shuffled and sent eight at a time. Three fixed seeds make three storms that can be repeated.

After each story the test asks for every payment: was it refunded twice? Is there one booking for the money we kept? Does the ledger add up to zero? A planted bug, which kept the second payment of a buyer who paid twice, failed all three storms (`docs/decisions/phase-2.md`, D32).

### 9. Browser tests: as Asha does it

**Playwright** is a tool that drives a real browser. It opens the built website in Chrome, once as a phone (Pixel 7) and once as a desktop of 1440 by 900. Behind it stand the built API, the waiting room, and throwaway databases (`apps/api/test/browser-stack.ts`). Only the payment company and the check for robots are fakes.

From `apps/web/e2e/buy-tickets.spec.ts`:

```ts
  await holdSeat(page, 'B', 4);
  await expect(page.getByText('₹2,500 and a booking fee of ₹88.50, GST included')).toBeVisible();

  const pay = page.getByRole('button', { name: 'Pay ₹2,588.50' });
  await pay.click(); // closes Razorpay's window without paying
  await expect(pay).toBeEnabled();
  await pay.click();

  await openNewTicket(page);
```

Tests find things by what a person sees: a button with the name "Pay ₹2,588.50", not the third `div`. A screen reader finds them in the same way, so a button without a name fails a test. Passkeys work too, because Chrome can pretend to have a fingerprint reader.
Tests wait for something to be true and never for a number of seconds.

### 10. Stories: to look at, not to test

A **story** shows one part of the website in all its states, without the rest. `pnpm --filter @kataar/web storybook` opens them at port 6106. `apps/web/src/common/components/notice.stories.tsx` shows a refused refund and a lost seat side by side, which would take an hour to cause by hand. No test runs the stories. A person looks at them.

### 11. Load tests: how much and how fast

A load test sends far more requests than a person could. We use **k6**, a tool that plays thousands of buyers. The scripts are in `load`, and there are two kinds:

| Kind | How it works | Script | What it proves |
|---|---|---|---|
| Closed | 1,000 buyers, each waits for an answer before they ask again | `load/contention.js` | correctness: 20,000 try for 500 seats, exactly 500 bookings |
| Open | a fixed number of new requests each second, whatever happens | `load/throughput.js`, `load/checkout.js` | speed: how long an answer takes at that rate |

The difference is a common trap. When a server gets slow, closed buyers also ask less often, so the numbers look better than what real people would feel. Speed is measured only with the open kind.

The results, all on one laptop with 12 cores that also ran the databases and k6 itself:

| Question | Result | Where |
|---|---|---|
| 20,000 buyers for 500 seats | exactly 500 bookings, in 8.4 seconds | `docs/benchmarks/phase-1.md` |
| Holds, one API process | 600 a second, 99 of 100 answered within 16.2 ms | `docs/benchmarks/phase-1.md` |
| Whole checkouts, one API process | 200 a second, 99 of 100 presses on "Pay" answered within 34 ms | `docs/benchmarks/phase-2.md` |
| People who watch one seat map, one process | 14,000, and none missed a change | `docs/benchmarks/phase-3.md` |
| Seat map with 50,544 seats | about 60 pictures a second, with the processor slowed 4 times | `docs/benchmarks/phase-3.md` |

The targets are higher: 5,000 holds and 1,000 checkouts a second. A laptop cannot show them, so they wait for real servers.

### 12. Types: both sides must agree

What the API sends and the website reads is described once, in `packages/shared`. The API must return that type, and the website reads it as `Json<T>` (over the wire a date becomes text, and `Json` knows that). Rename a field on one side, and `pnpm typecheck` fails on the other. No test is needed for that whole family of faults.

### 13. What lint refuses

**Lint** reads code without running it and complains about patterns. `pnpm lint` is four checks in a row:

| Check | What it refuses, with one example |
|---|---|
| Prettier | code that is not formatted |
| oxlint (`.oxlintrc.json`) | `any`, `console`, `else` after `return`, a question mark inside a question mark, functions over 70 lines (110 on the website) |
| `scripts/check-boundaries.ts` | a wrong import, a wrong place, a bare word |
| `scripts/check-docs.ts` | a document that names a file or a link that is gone, or a module diagram that differs from the real imports |

The third one is ours. Its rules are in `scripts/boundaries.ts`: a small table says which folder may import which, for example that `common` may never import a module. It also finds modules that import each other in a circle, a `domain` folder that reaches for the database, two modules that change the same table, a type outside its `types` folder, and `status === 'paid'` where a constant belongs. The error says what is wrong in one sentence.

Some oxlint rules carry a lesson. The routes of the website may not ask the API with `api`, only with `getForVisitor`, or all visitors would share one limit. Why that matters is in [servers](19-servers.md).

### 14. CI: again, on a clean machine

| Job | What it does |
|---|---|
| `ci / check` | types, lint, build, all tests but the browser's |
| `ci / browser` | the browser tests in three parts at once, because in a row they take a quarter of an hour |
| `ci / demo` | builds the demo without a server, and clicks through it |
| `ci / images` | builds the four images, starts them together, asks them, stops them |
| `scan / packages` | looks for packages with a known serious fault. Also every Monday |
| `scan / keys` | looks for keys in every commit there ever was |

Each step of CI is pinned to one exact version by its commit, and CI may only read the repository.

### 15. Guards against leaks

The repository is public. A key that is pushed is lost, even if it is deleted a minute later. There are three fences:

1. **Git hooks** (`.githooks`), small scripts that Git runs by itself. Before a commit they refuse `.env` files, text that looks like a real key, a wrong author, and words from a private list. Before a push they refuse any other repository, and `master`.
2. **The guard for coding agents** (`scripts/guard.ts`). Claude Code is asked to work here, and before each command or file change this function may say no: nothing outside the folder, no force push, no merge.
3. **The scan in CI**, for whoever has not installed the hooks.

The guard stops mistakes, not somebody who wants around it. Its own comment says so.

### 16. Rules and reviewers for coding agents

`CLAUDE.md` holds the working rules for agents, and people can read them too. `.claude/rules` adds rules for the part of the code that is being changed. `.claude/agents` describes three reviewers that may read and not write.
One asks whether code is in the right place and the documents still match. One asks whether somebody can reach another organizer's data, lose money, or sell a seat twice. One asks which bug every test would let through. A machine checks what a rule can say, and a reader looks at the rest.

## The data

Tests keep no data. What matters is who gets a store of their own, so that tests do not disturb each other:

| Thing | Shared or own | Why |
|---|---|---|
| Postgres and Valkey | one for each group of test files | starting takes seconds |
| Organizer, venue, event | each test file makes its own, with random names | two files never meet |
| Schema of the workflow engine (`dbos_<random>`) | one for each test API | otherwise one test's process finishes another test's refund. This happened (`docs/decisions/phase-2.md`, D33) |
| Clock | one for each test API | moving time in one test must not end the holds of another |

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| A test only passes when it runs alone | test files run side by side all the time, so it shows | `apps/api/vitest.config.ts` |
| The fake payment company drifts away from our code | a test feeds its messages to the real adapters | `apps/api/test/payment-providers.test.ts` |
| Somebody leaves a single test switched on | CI refuses `test.only` in browser tests | `apps/web/playwright.config.ts` |
| A test needs to act in the exact middle of a hold | a second connection locks a row, waits until the hold is stuck behind it, acts, then lets go | `whileHoldIsHalfway` in `apps/api/test/support.ts` |
| A browser test fails once and never again | CI prints what stood on the page at that moment | `.github/workflows/ci.yml` |

## Why this way, and not the popular other way

| Popular way | What is good about it | Why we did not take it | When we would |
|---|---|---|---|
| Mock the database, or use SQLite in tests | very fast, no Docker | it has no row-level security and no such locks. It would test nothing that matters here | not planned. If the tests get too slow, we split them over more machines |
| One shared test database for the team | nothing to start | tests depend on what others left behind | not planned |
| The test mode of Razorpay and Stripe | real behaviour | it cannot be told to fail, repeat or arrive late | we need it as well, before the first real sale. It is not done yet |
| A library that intercepts `fetch` | less code than a fake server | no real HTTP, so timeouts and lost answers are not real | not planned |
| Fake timers of the test library | no clock to pass around | they do not move Postgres or the network | never, says D14 of `docs/decisions/phase-1.md` |
| Test the development server in the browser | no build, quicker start | it is not what buyers get | not planned |
| ESLint with rules that know types | more rules | slow, and it needs a part of the compiler that TypeScript 7 no longer offers | when a rule we need exists only there |
| Playwright on Safari and Firefox too | finds faults of those browsers | we did not write down a reason | before the first real sale is a good moment |

## Limits today

- **The payment companies are always fakes.** A run against the test mode of Razorpay and Stripe is still to do.
- **Chrome only.** Safari, a screen reader and a real scanner at a door have not been tried, and the documents say so (`docs/decisions/phase-5.md`, `docs/decisions/phase-5.5.md`).
- **Load and speed tests are started by hand** (`pnpm load:contention`, `pnpm --filter @kataar/web test:speed`). A change that makes Kataar slower passes CI.
- **Nobody measures coverage**, the share of the code that tests run through. The test reviewer asks a better question, but it is an opinion and not a number.
- **Chaos means killing the API and breaking the payment company.** `PLAN.md` also names Toxiproxy, a tool that makes networks slow. It is not used.
- **The rule "one table, one module" sees only Drizzle's own calls**, not SQL written by hand. The code says so (`scripts/boundaries.ts`).
- **A check for agents was broken for a while, and nobody saw it.** `.claude/hooks/check.ts` runs the import rules after each edit, and lint and types before an agent says "done". It used a function before it was defined and stopped with an error at once. CI runs the same checks, so nothing got past them. Now `scripts/check-hook.test.ts` runs the hook itself.

## Questions you may be asked

**1. What is the difference between a unit test and an integration test here?**
A unit test calls one rule as a plain function, without a database, and takes milliseconds. An integration test sends a real request to the whole API with a real Postgres and Valkey behind it. The first tells me that the rule is right. The second tells me that the lock, the transaction and the permissions are right as well.

**2. Why do you not mock the database?**
Because our most important promises are kept by the database: a seat is locked by Postgres, and one organizer cannot see another because of a policy in Postgres. A mock would say yes to everything. With containers, a real one starts in seconds, so there is little to win.

**3. How do you test something that takes eight minutes?**
No code asks the computer for the time. It asks an object that we hand in, and tests hand in one that can jump. The test moves the clock by eight minutes and one second, and the hold is over. Fake timers would not be enough, because Postgres and the network do not know them.

**4. How do you know that two people cannot buy one seat?**
Three ways. A race test lets 60 buyers grab the same pair and expects one winner. A model test runs random stories and compares every seat with a simple model after each step. And a load test lets 20,000 buyers fight for 500 seats and counts exactly 500 bookings. All of them use the real database, because the lock is what we are testing.

**5. What is a model-based test, and when is it worth the work?**
You write a tiny version of the system that is obviously right, then run random steps against both and compare. It pays off when the order of steps matters, as with hold, release, expire and buy. It finds stories that nobody thought of, and shrinks them to the shortest one that fails. For a form with three fields it would be too much.

**6. How do you test "exactly once"?**
By breaking things at the worst moment. We start the built API as a process, make the payment company fail, kill our process with a signal it cannot catch, and start a new one. Then we count refunds at the payment company and add up the ledger. We also planted a bug to see that the test would notice.

**7. Why measure speed with a fixed number of requests each second?**
If each simulated buyer waits for an answer before the next request, a slow server gets fewer requests, and the slow moments hide. This is called coordinated omission. With a fixed rate the requests keep coming, as they do from real people, and the waiting shows up in the numbers.

**8. Your tests pass. What could still be wrong on the first day?**
What we replaced and what we did not try. The payment companies are fakes built from their documentation, so a run against their test systems has to come first. Everything was measured on one laptop. And we test in Chrome only, while buyers will also come with Safari and with old phones. I would close these three before the first real sale.

## Read the code in this order

1. `apps/api/src/modules/inventory/domain/__test__/hold-lifecycle.spec.ts`: the simplest kind, and how names are written.
2. `apps/api/test/support.ts`: the test API, the clock that jumps, and organizers made in one call.
3. `apps/api/test/inventory-concurrency.test.ts`: races, in a few rows each.
4. `apps/api/test/inventory.property.test.ts`: the model beside the real thing.
5. `apps/api/test/fakes/payment-providers.ts`: a payment company that obeys.
6. `apps/api/test/chaos.e2e.test.ts`: killing a process, and proving that the money is right.
7. `apps/web/e2e/buy-tickets.spec.ts`: Asha's way, in a browser.
8. `scripts/boundaries.ts`: how a rule of the architecture becomes a check.
9. `.github/workflows/ci.yml`: all of it, once more, on a clean machine.
