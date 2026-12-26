# 3. Low-level design

How the parts look inside: folders, tables, states, and what happens when two people do the same thing at once. Read [the high-level design](2-high-level-design.md) first.

The code samples are shortened. The real files are named beside them.

## The layers of the API

Every business area is a folder in `apps/api/src/modules`, and every folder has the same layers.

```mermaid
flowchart TB
  C[controllers<br/>read the request, call a service] --> S[services<br/>one use case and its transaction]
  S --> D[domain<br/>rules as plain functions]
  S --> R[repositories<br/>queries that decide nothing]
  R --> T[(Postgres)]
  S --> X[providers<br/>Razorpay, Stripe]
```

| Layer | May | May not |
|---|---|---|
| **controller** | read the address and body, call one service | contain a rule |
| **service** | open a transaction, call rules and queries in order | know about HTTP |
| **domain** | say yes, no or how much | touch the database, the network or the clock |
| **repository** | run a query | decide |

**Why it is worth the folders:** a rule without a database is tested in a millisecond. "Is this seat free?" is five lines, and we can ask it a thousand times with a thousand different clocks.

```ts
// apps/api/src/modules/inventory/domain/hold-lifecycle.ts
export const isSeatFree = (seat, now) => {
  switch (seat.status) {
    case SEAT_STATUS.AVAILABLE:
      return true;
    case SEAT_STATUS.HELD:
      return seat.holdExpiresAt !== null && seat.holdExpiresAt <= now;
    case SEAT_STATUS.SOLD:
      return false;
  }
};
```

Two habits are visible here. `now` is given to the function, so a test can move time. And the `switch` has no `default`: if somebody adds a fourth status, the type check fails until this function answers for it.

### What each area may use

`scripts/check-boundaries.ts` reads every import and refuses what is not allowed: no circles between areas, no area inside `common`, no framework inside `domain`. The picture of all areas is in
`docs/architecture.md`.

## One request, step by step

Asha holds seat B12. This is what the API does with her request, in order.

```mermaid
sequenceDiagram
  participant H as Fastify
  participant G as Guard
  participant I as Idempotency
  participant V as Validation
  participant C as Controller
  participant S as HoldsService
  participant D as TenantDb and Postgres
  H->>H: security headers, limit for the address
  H->>G: who is this, and for which organizer?
  G->>I: has this key been used before?
  I->>V: is the body well formed?
  V->>C: a typed object
  C->>S: hold these seats for this person
  S->>D: one transaction
  D-->>S: held
  S-->>H: 201 with the hold
```

Whatever goes wrong has one place where it becomes an answer:

| The code throws | The buyer's browser gets | Meaning |
|---|---|---|
| `BadRequestError` | 400 | We cannot read this |
| nothing found | 404 | Not there, or not yours. We do not say which |
| `ConflictError` | 409 | A good request, but the world changed. Try something else |
| `DomainError` | 422 | This breaks a rule and always will |
| `UpstreamError` | 502 | The payment company failed |
| `UnavailableError` | 503 | Too many people at once |

Each answer has a `code` such as `hold.seats_unavailable`. People read the message, programs read the code.

## The tables

There are 54 tables. These carry the sale:

```mermaid
erDiagram
  organization ||--o{ venues : owns
  venues ||--o{ venue_sections : has
  venue_sections ||--o{ venue_seats : has
  organization ||--o{ events : runs
  venues ||--o{ events : hosts
  events ||--o{ ticket_types : prices
  events ||--o{ event_seats : "one row for each seat"
  events ||--o{ ga_buckets : "standing places"
  events ||--o{ holds : receives
  holds ||--o| bookings : becomes
  holds ||--o{ checkouts : "is paid by"
  checkouts ||--o{ refunds : "may go back"
  bookings ||--o{ tickets : contains
  journal_entries ||--|{ ledger_lines : "adds up to 0"
```

Some decisions about the tables that people ask about:

| Decision | Why |
|---|---|
| Ids are `uuidv7()` | They are in order of time, so new rows land side by side in the index. And nobody can guess how many orders there are |
| Money is a whole number of paise | 0.1 + 0.2 is not 0.3 in floating point |
| Every table of an organizer has `org_id` and a policy | The wall is in the database |
| A foreign key often includes `org_id` | Otherwise an organizer could point at another organizer's venue |
| `event_seats` has only its primary key | A second index made every hold slower, and misled Postgres into reading 50,000 rows |
| Free seats are not counted in a column | That one number would be the busiest row in the system |

### The database as the last guard

If our code had a fault, these rules in the tables would still hold:

```sql
-- one row for each event and seat, with one booking: there is no place to write a second sale
primary key (event_id, seat_id)

-- held means that there is a hold, sold means that there is a booking
check ((status = 'held') = (hold_id is not null and hold_expires_at is not null))
check ((status = 'sold') = (booking_id is not null))

-- standing places can never go over the capacity
check (held >= 0 and sold >= 0 and held + sold <= capacity)
```

And a trigger refuses to save a ledger entry whose lines do not add up to 0.

### The wall between organizers, in code

```ts
// apps/api/src/common/db/tenant-db.service.ts
await db.transaction(async (tx) => {
  await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
  return fn(tx);
});
```

```sql
-- the policy on every table of an organizer
using (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
```

The `true` at the end of `set_config` means "only for this transaction". Connections are shared, so a setting that stayed would show the next organizer the data of the one before.

There is one door for each kind of caller:

| Door | Who sees what |
|---|---|
| `withTenant(orgId)` | One organizer's rows |
| `forReport(orgId)` | The same, read only, over connections of its own, so a big report never slows a sale |
| `asBuyer(userId)` | One person's own rows, in every store |
| `asPublic()` | Published events of all, for Explore |
| `asKataar()` | What people asked Kataar to do for them |
| `asOperator()` | What waits for somebody at Kataar, read only |

## The states

A thing that lives through stages has one column with a closed list of words, never a handful of yes and no columns that can contradict each other.

**A seat**

```mermaid
stateDiagram-v2
  [*] --> available
  available --> held: hold
  held --> available: let go
  held --> held: time ran out, somebody else holds it
  held --> sold: paid
  sold --> available: booking cancelled
```

There is no arrow "time ran out, so it becomes available". A held seat whose time is over **is** free, because `isSeatFree` says so. Nothing has to run for that. If a clean-up job sleeps for an hour, no seat is lost.

**A checkout**

```mermaid
stateDiagram-v2
  [*] --> opening
  opening --> awaiting_payment: the payment company has an order
  opening --> failed: it could not be opened
  awaiting_payment --> completed: the money came in time
  opening --> completed: the money came before our own answer
  awaiting_payment --> refunding: the money came too late
  failed --> refunding: money came all the same
  completed --> refunding: somebody asks for it back
  refunding --> refunded: the money is on its way
```

"Expired" is not in the list. It is worked out when somebody looks: still waiting for a payment, and the hold is over. What can be worked out is not stored, because a stored copy can be wrong.

**What to do with a message from the payment company** is a table and not a chain of ifs:

| The message | The checkout is | We |
|---|---|---|
| Money came | waiting | settle: sold |
| Money came | complete, and it is the same payment | do nothing |
| Money came | complete, and it is another payment | give the second one back |
| Money came | failed or going back | give it back |
| Payment failed | waiting | note the reason. The buyer may try again |
| Payment failed | anything else | do nothing |

This is `decidePaymentAction` in `apps/api/src/modules/checkout/domain/checkout-lifecycle.ts`: facts in, decision out, and nothing else.

## Two people at once

This is the heart of the project. The table shows where two things can meet, and who decides.

| Who meets | What we do | Why that |
|---|---|---|
| Two buyers, one seat | Lock the row with `FOR UPDATE SKIP LOCKED`. The second hears "taken" at once | Waiting would keep a connection for each loser, and there are thousands of losers |
| Many buyers, standing places | Split the places into up to 64 rows, and each buyer takes a random one | One counter would be one queue |
| One buyer, two windows | A unique index: one live hold for each buyer and event | Two requests can both look first and see nothing. An index cannot be fooled |
| "Time is up" and "the money came" | Both need the lock of the hold. Whoever has it first wins, and the other sees the result | One lock, one truth |
| The same webhook twice | Lock the checkout and look at its state | The second finds it complete |
| Two refunds of one payment | The workflow has the payment's id as its name | A name can be started once |
| Two workers, one mail | `SKIP LOCKED` again: each takes other rows | They share the work without speaking to each other |
| Two processes, one publisher of notes | An advisory lock in Postgres | The notes of one booking stay in order |

### Holding seats

```ts
// the idea of apps/api/src/modules/inventory/services/place-hold.ts
withTenant(orgId, async (tx) => {
  check the event is on sale, and that this buyer may buy;

  const seats = await tx.select()...
    .orderBy(eventSeats.seatId)               // always the same order, so nobody waits in a circle
    .for('update', { skipLocked: true });     // a row that somebody has is left out, not waited for

  if (some are missing or not free) throw new ConflictError('hold.seats_unavailable');

  add up the prices; insert the hold; mark the seats held;
});                                           // all of it is saved now, or none of it
```

**Remember this sentence for an interview:** *the check and the change are in one transaction, under a lock.* Almost every double sale in the world comes from checking first and changing later.

### Settling a payment

```ts
// the idea of apps/api/src/modules/checkout/services/payment-events.service.ts
withTenant(orgId, async (tx) => {
  const checkout = await lockCheckout(tx);
  if (decide(checkout, event) !== 'settle') return;

  try {
    await tx.transaction(async (savepoint) => {   // a small transaction inside the big one
      confirm the hold;                           // fails when its time is over
      write the sale into the ledger;
      make the tickets; write the note for the outbox;
      mark the checkout complete;
    });
  } catch (conflict) {
    return 'refund: late payment';                // only the small one is undone. The lock stays
  }
});
```

### Standing places

A section with 2,000 places becomes 8 rows of 250.

- **Fast way:** take one random row that has enough left and that nobody is touching.
- **Slow way,** near the end: lock all rows in the order of their ids, and collect the last places from several.

Nearly everybody takes the fast way. The slow one is slow only when few places are left, and then few people can win.

## Notes that are never lost: the outbox

```mermaid
flowchart LR
  subgraph One transaction
    S[seat sold] --- L[ledger] --- N[note in outbox_events]
  end
  N --> R[relay in the worker]
  R -->|1 publish| K[[Kafka]]
  R -->|2 then delete| N
  K --> M[mails]
  K --> W[webhooks]
```

Publish first, delete second. If the worker dies in between, the note goes out twice. The readers keep a list of what they have done (`processed_events`) and skip the second. The other order would lose notes, and nobody would notice.

## Work that survives a crash

A refund calls the payment company, which may be down for an hour. It runs as a **durable workflow** (DBOS): after each step the result is saved in Postgres. After a crash another process continues at the next step.

```mermaid
flowchart LR
  A[write down that<br/>a refund is owed] --> B[ask the payment company]
  B -- it is down --> Z[sleep, then again] --> B
  B -- yes or no --> C[write down the answer]
```

Selling needs no workflow. It is one transaction, and a transaction already survives a crash. We use the big tool only where there is a call to somebody else in the middle.

## The gate

The gate keeps a room in Valkey. Some steps must happen in one piece, such as "does this person have a number? If not, give the next one". Valkey runs small scripts without interruption, so each such step is one script in
`apps/gate/src/scripts.ts`.

The draw is the part people like most. Nobody sorts a list of 15 million:

```ts
// packages/shared/src/helpers/draw.ts
const position = await positionOf(number, { seed, size });
```

It is a **Feistel network**, the machine inside many ciphers: it turns every number from 1 to N into another number from 1 to N, and no two get the same. Each browser works out its own place in a moment. Before the
draw we publish the fingerprint of the seed, and afterwards the seed. So everybody can check that we did not choose a seed that suits us.

## The website, low level

- **A route** in `app/` reads the address, fetches what is public, and shows a page of a module.
- **A page** in a module says which data it needs and which parts it is made of.
- **A component** gets data and functions. It does not know where they come from, so Storybook can show it in every state.
- **A hook** does one job: hold, pay, wait, count down.
- **A service** is a file of questions to the API.
- **TanStack Query** remembers answers in the memory of the tab, so two pages with the same question ask once.

More in [the website](features/15-website.md).

## One definition for both sides

```ts
// packages/shared: said once
export const HOLD_STATUS = { ACTIVE: 'active', CONFIRMED: 'confirmed', RELEASED: 'released', EXPIRED: 'expired' } as const;
export type HoldStatus = ValueOf<typeof HOLD_STATUS>;
```

The table, the rule, the API's answer and the website all read this. Rename a word, and everything that does not fit stops compiling.

## The principles, with an example each

Interviewers like to ask for SOLID. Here is where it is in this code, without decoration:

| Principle | Where |
|---|---|
| **S**ingle responsibility | The checkout is seven services: one for the buyer who opens a payment, one for what the payment company reports, one for money going back, and so on |
| **O**pen for more, closed for change | A third payment company is one new file that fits `PaymentProvider`. The checkout does not change |
| **L**iskov: a part can be replaced by another of its kind | The checkout works the same with Razorpay and with Stripe, and never asks which one it has |
| **I**nterfaces are small | `PaymentProvider` has four functions, because we need four |
| **D**epend on an idea, not on a thing | Services ask for `CLOCK`. In production it is the real clock, in tests one that we can turn |

And one that is not in SOLID: **no interface with only one implementation.** It would be a second place to change and no gain.

## Where to look

| You want to see | Open |
|---|---|
| The best single file of the project | `apps/api/src/modules/inventory/services/place-hold.ts` |
| Rules without a framework | `apps/api/src/modules/checkout/domain/checkout-lifecycle.ts` |
| Double-entry bookkeeping in 150 lines | `apps/api/src/modules/ledger/domain/postings.ts` |
| The wall between organizers | `apps/api/src/common/db/tenant-db.service.ts` and `apps/api/src/common/db/schema/rls.ts` |
| Reading a queue safely | `apps/api/src/worker/services/outbox-relay.ts` |
| The fair draw | `packages/shared/src/helpers/draw.ts` |

Next: the features, beginning with [accounts and organizations](features/01-accounts-and-organizations.md), or [why this and not that](4-decisions.md).
