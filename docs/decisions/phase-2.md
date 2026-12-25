# Phase 2 decisions: checkout, payments, ledger

Built 2026-12-17 to 2026-12-18, in the working tree on top of Phase 1 until PR #1 is merged, then on branch
`phase-2-checkout-payments`.

What Phase 2 delivers: the ledger (domain rules, tables, balance and append-only enforcement), the payment provider
adapters (Razorpay, Stripe, webhook verification, a local fake of both), checkout (opening a payment, webhook
settlement into a booking plus ledger entry, automatic refunds of payments that cannot become bookings), organizer
refunds of sold bookings (seats back on sale, sale reversed in the ledger), daily reconciliation against the
providers (lost webhooks, refunds a crash left unstarted), the chaos suite, and the checkout load test (200
checkouts/s per API process, [results](../benchmarks/phase-2.md)). Still open: 1k checkouts/s on staging hardware,
and a sandbox run against real Razorpay and Stripe test mode (section 7).

## 1. Scope

**Delivers:** a buyer can pay for a hold and the money is accounted for exactly.

- Ledger: double-entry journal for sales and refunds, with Kataar's fee and GST on it.
- Payments: Razorpay (UPI, India) and Stripe (international) adapters behind one interface, signed webhooks,
  refunds. Built and tested against a local fake of each provider; a sandbox run with real test keys comes later.
- Checkout: open a payment for a hold; the provider's webhook settles it in one transaction (booking, ledger entry,
  checkout). Money that cannot become a booking (paid after the hold expired, paid twice) is refunded automatically
  by a durable workflow (DBOS Transact).
- Refunds: organizer-initiated, reversed in the ledger, seats back on sale.
- Daily reconciliation of our ledger against the providers' records.
- Proof: a chaos suite (duplicate, delayed, out-of-order webhooks; a process killed mid-workflow) and a load test at
  1,000 checkouts/s.

**Leaves out:**

| Not in Phase 2 | Where it goes |
|---|---|
| Paying organizers out (Razorpay Route, Stripe Connect) | Phase 5 (organizer SaaS). The ledger already tracks `organizer_payable`. |
| Tickets (QR, wallet) and confirmation email | Phase 3 |
| Buyer accounts and the hosted checkout page | Phase 3. In Phase 2 the organizer's server creates the checkout through the API, like Stripe Checkout Sessions. |
| Outbox and Kafka | Phase 3, when the first consumer (tickets, email) exists |
| GST invoices, TCS (GST section 52) and TDS (income tax 194-O) for e-commerce operators | Before launch (Phase 8 compliance). See section 7. |

## 2. High-level design

```mermaid
flowchart LR
  Org[Organizer server] -->|POST /v1/holds/:id/checkout| Checkout
  subgraph API [apps/api]
    Checkout[checkout module] -->|create order| Payments[payments module]
    Webhooks[webhook routes] -->|verified event| Checkout
    Checkout -->|confirm + post + complete, one transaction| Inventory[inventory module]
    Checkout --> Ledger[ledger]
    Checkout -->|money with no booking| Refund[(DBOS refund workflow)]
    Refund -->|refund, retried| Payments
  end
  Payments <-->|HTTPS| Providers[Razorpay / Stripe]
  Providers -->|signed webhook| Webhooks
  Buyer -->|pays on the provider's page| Providers
  API --> PG[(Postgres: app tables + dbos schema)]
```

Checkout flow:

1. The organizer's server asks to check out a hold. One transaction locks the hold, snapshots the price and fee
   into a `checkouts` row (`opening`) and marks the hold as owned by it. From then until the hold expires, nobody can
   confirm or release the hold directly.
2. Outside any transaction, Kataar opens the payment at the provider (order or PaymentIntent), then records it
   (`awaiting_payment`) with a route from the provider's order id to the organization. The response carries what
   the provider's checkout script needs (`clientParams`). If several requests open the same hold at once, the first
   order recorded wins and every request answers with it (D35).
3. The buyer pays on the provider's page. The provider's signed webhook arrives; Kataar finds the organization
   through the route, locks the checkout and decides what the event means (section 3.3, table).
4. A capture on an open checkout settles in one transaction: the hold becomes a booking, the sale is posted to the
   ledger, the checkout is `completed`. All or nothing.
5. If the hold has expired or its seats are gone, the settle part rolls back (a savepoint) and the payment is handed
   to a refund workflow instead. The same happens to a second payment for a checkout that already has one.
6. No timer runs per checkout. A checkout still waiting when its hold expires is shown as `expired`; the hold's
   own expiry (and the Phase 1 reclaimer) frees the seats.

## 3. Low-level design

### 3.1 Ledger

**Sign convention:** debits positive, credits negative; every entry sums to zero.

**Accounts** (a fixed Postgres enum, `ledger_account`):

| Account | Kind | Meaning |
|---|---|---|
| `gateway_clearing` | asset | Money a gateway collected for us and has not yet settled to our bank |
| `organizer_payable` | liability | What we owe the organizer |
| `platform_fee_revenue` | income | Kataar's fee, charged to the organizer |
| `gst_payable` | liability | GST collected on that fee, owed to the government |
| `booking_fee_revenue` | income | The booking fee, charged to the buyer (Phase 5, D36) |
| `booking_fee_gst_payable` | liability | GST collected on the booking fee |

**A sale** at the organizer's price `P` with fee rate `f` (basis points): `fee = round_half_up(P × f / 10,000)`,
`gst = round_half_up(fee × 18%)`, `payable = P − fee − gst`.

| Account | Amount | Example: ₹2,500.00 at 2% |
|---|---|---|
| `gateway_clearing` | +P | +250,000 |
| `organizer_payable` | −payable | −244,100 |
| `platform_fee_revenue` | −fee | −5,000 |
| `gst_payable` | −gst | −900 |

Zero lines are dropped. A refund is the reversal: the same lines with opposite signs.

**The booking fee** `B` of the same payment is an entry of its own, `booking_fee`. `B` includes GST, so `gst = round_half_up(B × 18 / 118)`.

| Account | Amount | Example: 3% of ₹2,500.00, and GST |
|---|---|---|
| `gateway_clearing` | +B | +8,850 |
| `booking_fee_revenue` | −(B − gst) | −7,500 |
| `booking_fee_gst_payable` | −gst | −1,350 |

**Tables** (`apps/api/src/common/db/schema/ledger.ts`, migration `apps/api/drizzle/0005_ledger.sql`):

```mermaid
erDiagram
  organization ||--o{ journal_entries : "restrict"
  journal_entries ||--|{ ledger_lines : "same-org FK, restrict"
  journal_entries {
    uuid id PK
    uuid org_id
    enum kind "sale | refund"
    uuid reference_id "checkout or refund id"
    text currency
    timestamptz created_at
  }
  ledger_lines {
    uuid id PK
    uuid org_id
    uuid entry_id
    enum account
    bigint amount_minor "non-zero, signed"
  }
```

| Constraint | Why |
|---|---|
| `journal_entries_reference_unique (org_id, kind, reference_id)` | A checkout or refund is posted once, however often the step posting it is retried |
| `ledger_lines_entry_same_org_fk (org_id, entry_id)` | A line can only belong to an entry of its own org |
| `ledger_lines_amount_nonzero` | Zero lines carry no information and hide mistakes |
| Constraint triggers `journal_entries_balanced`, `ledger_lines_balanced` (deferred) | At commit, every entry touched has two or more lines summing to zero |
| `REVOKE UPDATE, DELETE, TRUNCATE ... FROM kataar_app` | The API can only append |
| Org FKs `ON DELETE RESTRICT` | Money records outlive an organization (GST records must be kept for years) |
| RLS `tenant_isolation` | An organizer sees only its own entries |

**Code:** `apps/api/src/modules/ledger/domain/postings.ts` (pure rules: `splitSale`, `salePostings`,
`reversalOf`, `assertBalanced`) and `apps/api/src/modules/ledger/services/ledger.ts` (`postEntry(tx, entry)`: checks
balance, inserts the entry with `ON CONFLICT DO NOTHING`, inserts its lines, returns whether it posted).

### 3.2 Payments

**Contract** (`apps/api/src/modules/payments/providers/payment-provider.ts`):

| Member | What it does |
|---|---|
| `createPayment({ checkoutId, amountMinor, currency })` | Creates a Razorpay order or a Stripe PaymentIntent. Returns `providerOrderRef` (what webhooks refer to) and `clientParams` (what the storefront's checkout script needs, never secret). |
| `refund({ refundRef, providerPaymentId, amountMinor })` | Refunds, safe to retry with the same `refundRef` (one per attempt, D25 in `phase-4.md`). Returns `succeeded` or `pending`. |
| `parseWebhook(rawBody, headers, now)` | Verifies the signature, then reads the event into a provider-neutral `PaymentEvent`, or `null` for events Kataar ignores. Throws `InvalidWebhookError`. |

**Neutral events:** `payment_captured`, `payment_failed`, `refund_succeeded`, `refund_failed`.

| Provider event | Becomes |
|---|---|
| Razorpay `payment.captured`, Stripe `payment_intent.succeeded` | `payment_captured` |
| Razorpay `payment.failed`, Stripe `payment_intent.payment_failed` | `payment_failed` |
| Razorpay `refund.processed`, Stripe `refund.created`/`refund.updated` with status `succeeded` | `refund_succeeded` |
| Razorpay `refund.failed`, Stripe `refund.failed` or status `failed`/`canceled` | `refund_failed` |
| Anything else (including Stripe refunds still `pending`) | ignored |

**Calls made:**

| Provider | Call | Idempotency |
|---|---|---|
| Razorpay | `POST /v1/orders` (Basic auth, JSON; `receipt` and `notes.kataar_checkout_id` = checkout id) | None offered. A retry can leave an unused order, which expires and moves no money. |
| Razorpay | `GET /v1/payments/:id/refunds`, then `POST /v1/payments/:id/refund` (`notes.kataar_refund_id`) | Look up our refund id first; create only if absent. Razorpay also refuses refunds beyond the amount paid. |
| Stripe | `POST /v1/payment_intents` (Bearer, form-encoded) | `Idempotency-Key: checkout_<id>` |
| Stripe | `POST /v1/refunds` | `Idempotency-Key: refund_<refundRef>` |

**Webhook signatures:**

| Provider | Header | Signed bytes | Extra checks |
|---|---|---|---|
| Razorpay | `X-Razorpay-Signature` (hex) | the raw body | none (no timestamp is signed) |
| Stripe | `Stripe-Signature: t=..., v1=...` | `"<t>." + raw body` | timestamp within 5 minutes; any of several `v1` may match |

Both are HMAC-SHA256 with the endpoint's webhook secret, compared in constant time. The body is parsed as JSON only
after the signature verifies, then validated with zod.

**Failures** (`PaymentProviderError { provider, status, retryable }`): network errors, timeouts (10 s), 429 and 5xx
are retryable, and so is an answer that cannot be read; other 4xx answers are final. Messages carry the provider's own error
text, never credentials.

**Fake providers** (`apps/api/test/fakes/payment-providers.ts`): a real HTTP server implementing the calls above with
each provider's credentials check, idempotency and over-refund rules, plus "buyer actions" (`razorpayPays`,
`stripePays`, `...PaymentFails`, `...RefundSettles`) that return webhook deliveries signed exactly as the provider
signs them. Tests choose when, how often and in what order deliveries arrive.

### 3.3 Checkout and refunds

**Tables** (migration `0007_checkout.sql`):

| Table | Tenant? | Holds | Key constraints |
|---|---|---|---|
| `checkouts` | yes (RLS) | one buyer paying for one hold: provider, status, amount (the hold's total and its booking fee), currency and the organizer's fee rate, provider order and payment ids, `client_params`, booking id, last failure | unique `hold_id` among checkouts that are not `failed`; `completed` must have a booking; amount > 0; `org_id` restrict |
| `refunds` | yes (RLS) | money going back for one payment: reason, status, amount, provider refund id | unique `(checkout_id, provider_payment_id)`; same-org FK to `checkouts` |
| `payment_routes` | no (platform) | provider + order or payment id, mapped to organization and checkout | primary key `(provider, provider_ref)`; API role may insert and read, never update or delete |
| `holds.checkout_id` | | the checkout that owns the hold while its payment is open | |
| `bookings.cancelled_at` | | set when a refund cancels the booking (migration `0008_refunds.sql`) | |

```mermaid
erDiagram
  holds ||--o{ checkouts : "paid for by"
  checkouts ||--o{ refunds : "returns"
  checkouts ||--o{ payment_routes : "found through"
  checkouts |o--o| bookings : "becomes"
  checkouts ||--o{ journal_entries : "sale (reference = checkout id)"
  refunds ||--o{ journal_entries : "payment_to_refund, refund (reference = refund id)"
```

**Checkout states:**

```mermaid
stateDiagram-v2
  [*] --> opening: POST checkout
  opening --> awaiting_payment: provider opened the payment
  opening --> failed: provider refused
  awaiting_payment --> completed: capture, hold still active
  awaiting_payment --> refunding: capture after the hold expired
  refunding --> refunded: provider paid the refund out
  completed --> completed: duplicate delivery, or a second payment (refunded separately)
  completed --> refunding: organizer refunds the booking
```

`expired` is not stored: the API shows `awaiting_payment` past the hold's expiry as `expired` (`visibleStatus`).

**What a payment webhook does** (`actionForPaymentEvent`, `checkout-lifecycle.ts`):

| Checkout | Event | Action |
|---|---|---|
| `opening`, `awaiting_payment` | captured | settle (falls back to refund `late_payment` if the hold cannot be confirmed) |
| `opening`, `awaiting_payment` | failed | record the reason, keep waiting |
| `completed` | captured, same payment | ignore (duplicate delivery) |
| `completed` | captured, another payment | refund `duplicate_payment` |
| `failed`, `refunding`, `refunded` | captured | refund (`late_payment` for its own payment, else `duplicate_payment`); starting the same refund again is a no-op |
| anything but open | failed | ignore |

**Ledger entries for refunds** (`postings.ts`; new account `refunds_payable`, money owed back to buyers):

| Entry kind | When | Lines |
|---|---|---|
| `payment_to_refund` | a payment that will not become a sale is accepted for refund | Dr `gateway_clearing` / Cr `refunds_payable` |
| `refund` | the provider paid the refund out | Dr `refunds_payable` / Cr `gateway_clearing` |
| `sale_reversal` | an organizer refunds a sold booking | the sale's lines reversed, with `refunds_payable` in place of `gateway_clearing` |

After a payment is refunded in full, every account it touched is back to zero (property-tested).

**Refund workflow** (`refunds.service.ts`, DBOS, workflow id `refund:<provider>:<payment id>`):

1. Step `record`: one transaction inserts the refund (or finds it), routes the payment id, and by reason:
   `late_payment` posts `payment_to_refund` and moves the checkout to `refunding`; `duplicate_payment` posts
   `payment_to_refund` only; `organizer_request` posts `sale_reversal`, cancels the booking (seats and places back on
   sale) and moves the checkout to `refunding`. An organizer's request runs this step in its own transaction first
   (with the audit record), so the step finds the refund already written.
2. Step `send`: asks the provider to refund, using our refund id as the idempotency key (Stripe) or note (Razorpay).
   Outages are retried quickly (5 attempts, 1 s doubling), then after a durable 15-minute wait, round after round,
   until the provider answers. A refusal is returned as an answer, not thrown.
3. Step `apply`: `succeeded` or `failed` settles the refund (status, `refund` ledger entry, checkout `refunded`);
   `pending` stores the provider's refund id and waits for the refund webhook, which settles it the same way.

```mermaid
sequenceDiagram
  participant P as Provider
  participant W as Webhook route
  participant C as PaymentEventsService
  participant DB as Postgres
  participant R as Refund workflow
  P->>W: payment.captured (signed)
  W->>C: verify signature, parse
  C->>DB: route lookup (platform table)
  C->>DB: BEGIN; lock checkout; decide
  alt hold still active
    C->>DB: SAVEPOINT; confirm hold, post sale, complete; COMMIT
  else hold expired or seats gone
    C->>DB: ROLLBACK TO SAVEPOINT; COMMIT
    C->>R: start refund (id from payment)
    R->>DB: record refund, post payment_to_refund
    R->>P: refund (retried)
    R->>DB: settle: refund entry, checkout refunded
  end
  W-->>P: 200
```

### 3.4 Reconciliation

A DBOS scheduled workflow, `daily-reconciliation`, every day at 03:30 IST (`reconciliation.service.ts`). Each
instance applies the same schedule; DBOS runs each occurrence once.

1. For each enabled provider, page through the payments captured in the last 48 hours (adapter
   `listCapturedPayments`: Razorpay `GET /v1/payments` by payment time; Stripe `GET /v1/events` of type
   `payment_intent.succeeded`). Each page is one step.
2. Each payment goes through the webhook's own path (`reconcilePayment`): route, lock, decide, settle or refund or
   ignore. A payment that cannot be applied is logged and counted; the next run (overlapping window) tries again.
3. Refunds the step decided on are started by the workflow itself (DBOS lets workflows start workflows, not steps).
4. Refunds still `pending` 15 minutes after they were recorded are started again; their workflow id comes from the
   payment, so one already running is not duplicated, and one a crash left unstarted begins.

## 4. Decisions

### D1. The user merges PR #1; Phase 2 branches from master afterwards
- **Context:** Phase 1 sat in an open PR when Phase 2 started. The project rule is one branch and PR per phase, and
  every git or GitHub write needs the user's go-ahead.
- **Decision:** the user merges PR #1 themselves. Work starts in the working tree; once the merge lands, master is
  pulled and `phase-2-checkout-payments` is created from it, carrying the uncommitted work along.
- **Alternatives considered:** stacking Phase 2 on the Phase 1 branch (its PR would show Phase 1's diff until PR #1
  merged); Claude merging PR #1 (the user preferred to do it).
- **Consequences:** Phase 2's PR shows only Phase 2. Nothing is committed until the branch exists.
- **Revisit when:** never; this is the standing flow.

### D2. Build against fake payment providers first
- **Context:** real sandbox runs need the user's Razorpay and Stripe test keys, which only they can create. Tests
  must also be deterministic and able to replay duplicate, late and out-of-order webhooks, which a real sandbox
  cannot do on demand.
- **Decision:** both adapters speak each provider's documented HTTP API with a configurable base URL.
  Tests run them against a local fake that implements those endpoints and signs webhooks exactly as the provider
  does. A sandbox run with real test keys follows when the user adds them to `.env`.
- **Alternatives considered:** real sandboxes from the start (blocked on keys, slow, not replayable); mocking the
  adapters in tests (would never exercise the HTTP contract or signature checks).
- **Consequences:** the fake must follow the providers' docs closely; the sandbox run is the check that it does.
- **Revisit when:** test keys are in `.env`.

### D3. The organizer pays Kataar's fee; the buyer pays the ticket price only
- **Changed by the owner on 2026-12-25:** both pay. The organizer's fee is as described here, and buyers pay a booking fee on top (`phase-5.md`, D36).
- **Context:** PLAN.md's business model is a per-ticket fee charged to the organizer. Indian ticketing sites mostly
  charge buyers a convenience fee instead.
- **Decision:** the buyer is charged the hold total. Kataar's fee, and 18% GST on that fee, come out of the
  organizer's payable. The fee rate is a platform setting, snapshotted on each checkout so later changes never alter
  past sales.
- **Alternatives considered:** a buyer convenience fee (shows a higher price than the organizer set, and adds a GST
  line to every buyer receipt); per-organizer choice (both ledgers from day one, for no current customer).
- **Consequences:** one simple sale entry. Per-organizer fee rates can be added as an override without changing the
  ledger.
- **Revisit when:** an organizer negotiates a different rate, or the business moves to buyer fees.

### D4. The ledger is double-entry in Postgres, not a separate ledger database
- **Context:** PLAN.md decision 4. Money must be exact and auditable, and must commit atomically with the booking it
  pays for.
- **Decision:** journal entries and lines in Postgres, written in the same transaction as the business change
  (booking confirmed, refund processed).
- **Alternatives considered:** TigerBeetle (built for this, very fast, but a second store means the booking and the
  money can disagree, and it needs its own operations); single-entry "payments" rows (cannot show where money is
  owed, and cannot be checked by "everything sums to zero").
- **Consequences:** one transaction covers inventory and money. Ledger write volume follows checkout volume, which
  Postgres handles at our targets.
- **Revisit when:** ledger writes become a measurable share of primary load.

### D5. Four fixed accounts, as an enum, not an accounts table
- **Context:** a general chart of accounts is flexible but invites accounts nobody uses.
- **Decision:** `gateway_clearing`, `organizer_payable`, `platform_fee_revenue`, `gst_payable`, defined once in code
  and mirrored as a Postgres enum. Every line also carries `org_id`, so "per organizer" is a filter, not more accounts.
- **Alternatives considered:** an `accounts` table with per-org rows (more joins and setup, no extra power today).
- **Consequences:** adding an account (gateway fees, payouts) is a one-line enum migration.
- **Revisit when:** settlements and payouts arrive (gateway fees, bank, payouts in transit).

### D6. Exact arithmetic: integer minor units, BigInt, half-up rounding, payable takes the remainder
- **Context:** percentages of money produce fractions of a paisa.
- **Decision:** amounts are integer minor units (`bigint` in Postgres, safe integers in TypeScript). Percentages are
  computed in BigInt and rounded half up; the organizer's payable is what remains, so fee + GST + payable always equals
  the price of the sale. The fee is capped at 20% so fee plus GST can never exceed the price.
- **Alternatives considered:** floating point (cannot represent 0.1 exactly); decimal libraries (unneeded for one
  multiplication and one division); rounding the payable too (the three parts could then miss the total by a paisa).
- **Consequences:** rounding error lands only on the organizer's side, at most half a paisa per line.
- **Revisit when:** multi-currency or tax rates other than 18% on the fee.

### D7. Balance is enforced twice: in the app and by the database at commit
- **Context:** an unbalanced entry is the worst bug a ledger can have, and code paths that write money will grow.
- **Decision:** `assertBalanced` rejects a bad entry before any SQL runs, and deferred constraint triggers re-check
  every entry at commit, whoever wrote it.
- **Alternatives considered:** app check only (one forgotten call or raw insert breaks the books); a `CHECK`
  constraint (cannot see other rows); an immediate trigger (fires after the first line, before the rest exist).
- **Consequences:** a bug fails the whole transaction (the booking does not commit either), loudly.
- **Revisit when:** never.

### D8. Append-only by privilege; corrections are reversing entries
- **Context:** an auditor must be able to trust that history was never rewritten.
- **Decision:** the API role has no UPDATE, DELETE or TRUNCATE on ledger tables. A mistake is fixed by posting the
  reversal and, if needed, a corrected entry.
- **Alternatives considered:** a trigger that refuses updates (also stops the owner, who may need emergency
  repairs under audit); soft deletes (rewrites history in place).
- **Consequences:** the books can always be replayed from the journal.
- **Revisit when:** never.

### D9. Posting is idempotent and happens inside the caller's transaction
- **Context:** workflow steps are retried after crashes, so the step that posts a sale can run more than once.
- **Decision:** a unique key on `(org_id, kind, reference_id)` with `ON CONFLICT DO NOTHING`. `postEntry` takes the
  caller's transaction, so the entry commits or rolls back with the booking it records.
- **Alternatives considered:** checking "already posted?" before inserting (two concurrent retries both see "no");
  posting in its own transaction (a crash between the booking and the posting leaves a sale with no money record).
- **Consequences:** retries are free; the test fires three concurrent posts and finds one entry.
- **Revisit when:** never.

### D10. Money records outlive organizations
- **Context:** other tenant tables cascade-delete with their organization. GST law requires keeping records for
  years.
- **Decision:** ledger tables reference `organization` with `ON DELETE RESTRICT` (`tenantOrgId('restrict')`).
- **Consequences:** deleting an organization with sales fails (`23001`); offboarding will archive or anonymize
  instead.
- **Revisit when:** organization offboarding is built.

### D11. `postEntry` is a plain function, not a Nest service
- **Context:** it has no state and no dependencies beyond the transaction it is given.
- **Decision:** an exported function in `apps/api/src/modules/ledger/services/ledger.ts`.
- **Consequences:** no module wiring; callers in checkout and refunds just import it.
- **Revisit when:** the ledger needs its own routes (balances for the organizer dashboard).

### D12. DBOS Transact 5.7 for durable workflows, through its function API
- **Context:** checkout waits minutes for a webhook and must survive process crashes without double-charging or
  losing a paid order. PLAN.md picked DBOS: durable execution stored in Postgres, no separate cluster.
- **Decision:** `@dbos-inc/dbos-sdk` 5.7.0, using `DBOS.registerWorkflow`, `DBOS.startWorkflow` and
  `DBOS.runStep` (plain functions, so no decorators for SWC or TypeScript 7 to handle). 5.8.0 was two days old,
  inside the pnpm release-age gate. D21 narrows what runs as a workflow.
- **Alternatives considered:** Temporal (a cluster to run and a second store); a hand-rolled state machine with a
  sweeper (the crash windows are exactly what a workflow engine has already solved); a queue with retries (no
  durable wait for the webhook).
- **Consequences:** workflow state lives in Postgres next to the data (D22 says where and how).
- **Revisit when:** the 5.8 line clears the release-age gate.

### D13. Thin adapters of our own, not the providers' SDKs
- **Context:** Kataar needs three calls per provider plus webhook verification. Tests must point the adapters at a
  local fake.
- **Decision:** each adapter is about 150 lines, with a configurable base URL and zod-checked responses.
- **Changed on 2026-12-24:** the requests go through axios instead of `fetch`, chosen by the owner because its code is easier to read. Both adapters send through one function, `callProvider`. axios's own error is
  never passed on: it carries the whole request, and with it our key, and errors are logged and stored with their workflow.
- **Alternatives considered:** the `stripe` SDK (large, its own retry and timeout behavior to reason about, a
  webhook helper we would still need to understand); the `razorpay` SDK (thin and callback-era). Both hide the HTTP
  contract the fake has to match.
- **Consequences:** we own the request shapes, so the sandbox run is the check that they are right. axios is the only dependency.
- **Revisit when:** payouts (Razorpay Route, Stripe Connect) multiply the endpoints we call.

### D14. Errors say whether to retry; adapters never retry themselves
- **Context:** a payment call can fail because the provider is briefly down (try again) or because it refused the
  request (trying again changes nothing, or worse).
- **Decision:** `PaymentProviderError.retryable` is true for network errors, timeouts, 429, 5xx and an answer that cannot be read (`phase-5.md`, D29), false otherwise.
  The workflow step decides how often and how long to retry.
- **Alternatives considered:** retries inside the adapter (a second, hidden retry loop under the workflow's own).
- **Consequences:** one retry policy, visible in the workflow.

### D15. Every money-moving call is safe to repeat
- **Context:** a crash after the provider acted but before we recorded it makes the workflow repeat the call.
- **Decision:** Stripe calls carry an `Idempotency-Key` derived from our checkout or refund id. Razorpay has no such
  key, so a refund first looks for an existing refund carrying our id in `notes`. A repeated Razorpay order create is
  accepted as harmless: an unpaid order moves no money and expires.
- **Alternatives considered:** recording "call in progress" before calling (still cannot tell whether the provider
  acted when the response is lost).
- **Consequences:** the test "a retried refund returns the first refund" holds for both providers.

### D16. Webhooks are verified on raw bytes, in constant time, before anything else
- **Context:** webhook routes are public. Anyone can post to them; only a valid signature proves the provider sent
  the event.
- **Decision:** HMAC-SHA256 over the exact raw bytes received, compared with `timingSafeEqual`; Stripe deliveries
  older or newer than 5 minutes are refused. JSON is parsed only after the signature verifies.
- **Alternatives considered:** verifying a re-serialized body (key order and whitespace change the bytes, so valid
  deliveries would fail); plain string comparison (leaks timing).
- **Consequences:** the webhook routes need the raw body (Nest's `rawBody` option). Razorpay signs no timestamp, so
  a captured Razorpay delivery stays valid forever. Replays are made harmless instead of refused: every effect is
  idempotent by state (a capture of a settled checkout is ignored or refunded once per payment, a refund outcome
  applies only to a pending refund, ledger entries are unique per reference). The chaos suite replays stale,
  re-signed deliveries out of order (D32).

### D17. One provider-neutral event model; unknown events are acknowledged and ignored
- **Context:** checkout and refunds should not care which provider a buyer used.
- **Decision:** four event kinds. Events Kataar does not act on return `null`, and the route answers 200 so the
  provider stops resending them.
- **Consequences:** adding a provider means writing one adapter that produces these four kinds.

### D18. The fake providers are a real HTTP server, kept in the tests
- **Context:** the chaos suite needs duplicate, late and out-of-order webhooks on demand, and the adapters' HTTP
  behavior must be exercised.
- **Decision:** `apps/api/test/fakes/payment-providers.ts` implements the calls and signs deliveries like the real
  providers. It is written in erasable TypeScript so the load test can run it with plain Node.
- **Alternatives considered:** a mock library intercepting `fetch` (would not exercise real HTTP); provider sandboxes
  (cannot script failures).
- **Consequences:** a test (`webhooks from the fake parse with the adapters`) keeps the fake and the adapters in step.

### D19. Fix the earlier phases' integrity gaps found while writing their decision records
- **Context:** writing `phase-0.md` and `phase-1.md` meant checking every claim against the code, which surfaced
  gaps that tests had not.
- **Decision:** fixed test-first in this phase (migration `apps/api/drizzle/0006_integrity_fixes.sql`):
  - `audit_events` is append-only for the API role, like the ledger (UPDATE, DELETE, TRUNCATE revoked).
  - `event_seats.booking_id` is a foreign key to `bookings`, so a sold seat always points at a real booking. No
    index is added, so seat updates stay HOT.
  - Health checks are exempt from the per-IP limit by path, ignoring the query string.
  - `.env.example`: the rate-limit setting no longer sits under the OpenTelemetry comment.
- **Left as is:** a hold placed while the general admission slow path waits for bucket locks expires slightly early
  (its clock reading is taken before the wait); it can never last longer than its TTL.
- **Consequences:** the decision records double as an audit of the code; they are worth writing for that alone.

### D20. A checkout is a row and two short transactions, not a workflow waiting for the webhook
- **Context:** the planned design ran one DBOS workflow per checkout: open the payment, durably wait (`recv`) for
  the webhook until the hold expires, then confirm. The wait needs a timer per checkout on wall-clock time, a mailbox,
  and a race between "timer fired" and "payment arrived" that has to be settled somewhere.
- **Decision:** no workflow on the success path. The webhook settles a capture directly: one transaction locks the
  checkout row, confirms the hold, posts the sale and completes the checkout. The hold's expiry, which already exists,
  is the only timer; a capture after it fails the confirm and becomes a refund.
- **Alternatives considered:** the workflow-per-checkout (above); a sweeper that expires checkouts (nothing needs a
  stored `expired`; it is derived on read).
- **Consequences:** settlement is as durable as a Postgres commit, and a crash before the commit means the webhook
  is not answered 200, so the provider delivers it again. Thousands of open checkouts cost nothing (no parked
  workflows). The race between expiry and payment is decided by the hold row lock and `assertConfirmable`, the same
  code that guards every confirm.
- **Revisit when:** checkout gains steps that call out between payment and booking (fraud checks, seat assignment
  by a third party).

### D21. DBOS runs only the refund, and the refund's id comes from the payment
- **Context:** a refund calls the provider, which can be down for minutes, and must happen exactly once even if the
  same webhook arrives five times or the process dies halfway.
- **Decision:** a DBOS workflow with three steps (record, send, apply). Its workflow id is
  `refund:<provider>:<payment id>`, so every path that wants this payment refunded (the late webhook, its
  redeliveries, a later reconciliation) starts the same workflow, and DBOS runs it once. The refund row is unique per
  `(checkout, payment)` and the ledger entry per reference, so even a re-run step changes nothing twice.
- **Alternatives considered:** refund inside the webhook request and answer 500 on failure so the provider retries
  (ties our retry schedule to theirs and leaves a refund half-done if the process dies between the row and the call);
  a sweeper over pending refunds (the crash windows again; kept as the reconciliation backstop).
- **Consequences:** the refund continues after a crash, from its last finished step. A provider refusal is an
  answer, not an error, so DBOS does not retry what will never succeed; the refund is marked `failed` and stays owed
  in the ledger. An outage never ends the workflow: DBOS replays a failed step's recorded error on recovery, so a
  workflow that failed on exhausted retries could not be resumed into trying again. The retry loop lives inside the
  workflow instead (quick retries, then `DBOS.sleep`, then again).
- **Revisit when:** refunds need approval or partial amounts.

### D22. DBOS in the API process, its tables in the `dbos` schema, migrated by the owner
- **Decision:** `db:migrate` runs Drizzle's migrations, then `DBOS.migrate` as `kataar_owner` into schema `dbos`
  with `kataar_app` granted use. The API launches DBOS on bootstrap as `kataar_app` with `runMigrations: false`, and
  shuts it down with the app. `applicationVersion` is pinned to `'1'`: DBOS resumes unfinished workflows only on the
  same version, and its default (a hash of the code) would strand pending refunds on every deploy. Bump it only when
  a workflow's steps change order.
- **Alternatives considered:** a separate `apps/worker` now (one more deployable before there is load to separate);
  letting DBOS create its tables at launch (the API role would need DDL rights).
- **Consequences:** on start, DBOS puts the unfinished workflows of the process's executor id (`DBOS__VMID`,
  default `local`) back on its internal queue, and any process of the same application and version may run them.
  For one deployment that is what we want: every instance has the same configuration. Tests are different: each test
  file has its own fake providers, so each test app gets its own workflow schema (D33).
- **Revisit when:** a second API instance runs (give each its own `DBOS__VMID` and recover dead instances' work),
  or workflow load needs its own process.

### D23. While a payment is open, only its checkout may confirm the hold, and nobody may release it
- **Context:** Phase 1's `POST /v1/holds/:id/confirm` sold without payment (marked "until Phase 2"). With payments,
  confirming or releasing a hold while the buyer is paying would sell the seats twice or take money for nothing.
- **Decision:** `holds.checkout_id` names the owning checkout. `assertNoOpenPayment` refuses a direct confirm or
  release (409 `hold.checkout_in_progress`) until the hold expires. Direct confirm stays for holds with no checkout:
  box office sales and complimentary tickets, which take no money through Kataar and post nothing to its ledger.
  A checkout whose payment could not be opened frees the hold again.
- **Consequences:** a hold cannot be sold both ways. After expiry the guard steps aside, because a late payment can
  no longer complete.

### D24. Webhooks find their organization through a platform routing table
- **Context:** a webhook carries the provider's ids, not our organization, and row-level security hides every
  tenant row until the organization is known.
- **Decision:** `payment_routes (provider, provider_ref) -> (org_id, checkout_id)`, written when the order opens and
  when a refund is recorded (refund webhooks name the payment, not the order; a payment that is never refunded never
  needs its own route). It has no row-level
  security: it holds only ids. The API role may insert and read it, never change or delete it, so a bug cannot
  redirect another organization's money.
- **Alternatives considered:** reading our checkout id from the provider's notes (Razorpay refund events do not
  carry the order's notes); a superuser lookup bypassing RLS (exactly the role the API must not have).
- **Consequences:** unknown references (another app on the same provider account) are acknowledged and ignored.

### D25. Settlement uses a savepoint, so an expired hold turns into a refund in the same request
- **Decision:** the settle part (confirm, post, complete) runs inside `tx.transaction`, a savepoint in the
  checkout's transaction. If the confirm throws a conflict (expired, seats lost), only the savepoint rolls back, the
  row lock is kept, and the request starts the refund.
- **Consequences:** no half-settled checkout, and no second round trip to discover what failed.

### D26. Mismatched amounts are refused loudly, not booked or refunded
- **Decision:** a capture whose amount or currency differs from the checkout's snapshot throws (500). Providers
  charge exactly the order's amount, so a mismatch is a provider fault; the webhook stays unacknowledged, the
  provider keeps retrying and the error is visible in logs until a human looks.

### D27. Webhook routes are public, unthrottled, and answer only to a valid signature
- **Decision:** `POST /v1/webhooks/:provider` has no session guard; the signature check runs first and anything
  unsigned or tampered gets 400 `webhook.invalid` before any database access. Unknown or unconfigured providers get
  404. The per-address rate limit skips these paths, because a provider sends a flash sale's webhooks from a handful
  of addresses.
- **Consequences:** an attacker can send unthrottled junk, each costing one HMAC; the edge must allow only the
  providers' published IP ranges before launch (marked `ponytail:` in `http-protections.ts`).

### D28. An organizer refund cancels the booking at once and returns the money in the background
- **Context:** an organizer refunds a sold booking (event changed, buyer asked). The provider may take days to pay
  a refund out (Razorpay `normal` speed) or be down.
- **Decision:** `POST /v1/checkouts/:id/refund` (managers only) answers 202. One transaction locks the checkout,
  records the refund, posts the `sale_reversal`, cancels the booking (seats and places back on sale) and writes the
  audit record; then the refund workflow pays it out. Asking again, even concurrently, changes nothing: the checkout
  lock serializes requests, the second sees `refunding` and restarts the same workflow (a no-op, or a resume if the
  first process died before starting it).
- **Why seats go back before the money:** the buyer has given the booking up; holding seats hostage to a provider's
  settlement time loses sales during an event's busiest days.
- **Alternatives considered:** refunding by booking id (a box office booking has no payment to refund; the checkout
  is the thing that holds the money); partial refunds (one ticket of four; deferred, see section 7).
- **Consequences:** a booking is cancelled once (`cancelled_at`, checked under the booking's row lock). Seats are
  found through the hold's seat list, so the update is a primary-key lookup, not a scan of a stadium's seats.

### D29. Reconciliation replays payments through the webhook path instead of comparing ledgers
- **Context:** webhooks can be lost (endpoint down past the provider's retry window, misconfigured secret). A paid
  order whose webhook never arrives is money taken with no booking and no refund.
- **Decision:** once a day, list what the providers captured in the last 48 hours and hand each payment to the same
  code a webhook uses. Because that code is idempotent, settled payments change nothing, unsettled ones settle or
  refund exactly as a timely webhook would have.
- **Alternatives considered:** a field-by-field comparison of the providers' settlement reports against our ledger
  (the right tool for gateway fees and bank settlements, which come later; it reports differences instead of fixing
  them); polling each open checkout's order (one provider call per abandoned checkout, most of the traffic in a flash
  sale).
- **Consequences:** there is one way a payment becomes a booking or a refund, tested once. The run's cost grows with
  the day's payments (one transaction each); marked `ponytail:` with the upgrade (skip already-settled payments per
  page).
- **Revisit when:** settlements and gateway fees are recorded, or nightly runs pass an hour.

### D30. Stripe payments are found through `payment_intent.succeeded` events
- **Context:** a PaymentIntent's `created` is when the checkout opened it. A buyer may pay much later (PaymentIntents
  do not expire), so listing PaymentIntents by creation time misses late payments.
- **Decision:** list events of type `payment_intent.succeeded` in the window: timed by payment, and the method
  Stripe documents for recovering missed webhooks. Razorpay's payments list is already timed by payment.
- **Consequences:** Stripe keeps events for 30 days, far longer than the 48-hour window.

### D31. Steps return work; the workflow body starts other workflows
- **Context:** DBOS refuses to start a workflow from inside a step.
- **Decision:** the replay step returns the refunds it decided on, and the reconciliation workflow starts them. The
  webhook path, which is not a workflow, starts its refund directly. `PaymentEventsService` therefore returns "refund to
  start" instead of starting it, and each caller starts it in the way its context allows.

### D32. Chaos is tested against the production build in a real process, killed with SIGKILL
- **Context:** "durable" and "exactly once" are claims about crashes and duplicate deliveries, which ordinary tests
  never produce.
- **Decision:** `apps/api/test/chaos.e2e.test.ts` builds the API with SWC as a deployment does, starts it as a child
  process, and kills it with `SIGKILL` (no shutdown hooks, transactions abandoned mid-statement): once during a
  provider outage while a refund workflow retries, and once in the middle of a burst of 12 settlements. A replacement
  process then has to finish the work. Seeded storms (three seeds, 15 checkouts each, both providers) deliver
  payments, failures and duplicates shuffled and concurrent, then expire every hold and deliver late payments and
  stale, re-signed redeliveries out of order.
- **What is checked, per checkout:** no payment refunded twice; at most one payment kept (no double charge); a kept
  payment has a live booking and exactly its amount in `gateway_clearing`; money without a booking is refunded in
  full and every account nets to zero; nothing is owed to buyers once refunds settle. Globally, all ledger lines sum
  to zero.
- **Proof the suite has teeth:** planting a bug that keeps a second payment on a completed checkout fails all three
  storm seeds (`paymentsKept: 2`).

### D33. Each test app gets its own workflow schema; fake provider ids are random
- **Context:** the chaos suite failed intermittently, only alongside other test files. DBOS's records showed the
  killed process's refund finished by another test file's process, which called its own fake provider and got
  "no such payment". Two causes: DBOS lets any process of the application run re-queued work (D22), and the fakes
  numbered their ids from 1 in every file, so payment routes and refund workflow ids collided across files.
- **Decision:** `createTestApp` migrates a fresh DBOS schema for each app (`DBOS_SCHEMA`), and the fake's ids are
  random, as real providers' ids are globally unique. The refund age cutoff in reconciliation now uses the database
  clock, like `created_at`, instead of the app clock that tests move.
- **Consequences:** test files are isolated the way separate deployments are. The full suite became faster (about
  20 s) because nothing waits on another file's work.

### D34. General admission prices come from the event's section map, never from the buckets
- **Context:** the first checkout load test missed at 200 checkouts/s. `pg_stat_statements` showed one statement at
  7.5 ms a call and about 70% of all Postgres time: pricing a general admission hold by joining `ga_buckets` to
  `ticket_types`. Every hold and every sale rewrites those few bucket rows, so the read kept landing on pages full of
  fresh row versions other buyers were writing.
- **Decision:** price from `event_sections` (section to ticket type), which nothing writes during a sale, joined to
  `venue_sections` to accept only general admission sections. 0.135 ms a call.
- **Principle:** on the hot path, read what is static from static tables. A row every buyer writes is a queue; only
  the statement that must change it should touch it.
- **Consequences:** the same answer, from rows that stay cold. Existing tests on unknown and reserved sections still
  pass unchanged.

### D35. Opening a payment answers from what it has; the first recorded order wins
- **Context:** `start` re-read the checkout before calling the provider and read it back again (checkout plus
  refunds) to answer: two extra transactions per checkout. The first attempt to drop them answered each request with
  the order it had just opened, and a new test showed four concurrent requests for one hold getting up to four
  different orders. Razorpay orders take no idempotency key, so racing requests can each open one; only the first
  recorded can settle, and a buyer paying into another would be refunded.
- **Decision:** the locking transaction returns what the call needs; the provider call follows; the recording
  update runs only while the checkout is still `opening`. If it is not, the request reads the order already
  recorded and answers with that. A checkout already past `opening` is answered as it is.
- **Consequences:** 4 transactions per checkout instead of 6, and every concurrent request names the one order that
  can settle. Unused orders expire at Razorpay and move no money (section 3.2, provider calls). Test: "gives every
  concurrent request for the same hold the one payment it recorded".

### D36. Load is measured as whole checkouts, against the fake provider, with Razorpay's latency as the bar
- **Context:** PLAN.md asks for 1k checkouts/s. A checkout is not one request: it is a hold, an open, a payment at
  the provider and a webhook, and real providers' test modes rate-limit and add their own latency.
- **Decision:** `load/checkout.js` (k6) runs the four calls per iteration at constant arrival rates in rising
  steps, against the fake provider run as a plain Node server (`node apps/api/test/fakes/payment-providers.ts`).
  The fake's test route makes the buyer pay and answers with the webhook the provider would sign. A step passes
  when every Kataar call's p99 is under 100 ms (Razorpay's stated latency), nothing fails and no iteration is
  dropped.
- **Alternatives considered:** a sandbox against real test mode (measures the provider and its rate limits, not
  Kataar); timing each endpoint alone (misses the locks a hold, a sale and a webhook take on the same rows).
- **Consequences:** the number is Kataar's alone. One process holds 200 checkouts/s; this laptop runs out of cores
  near 250 with one or two processes, so 1k/s (about 5 API processes and 5 Postgres cores by the measured costs) is
  shown on staging hardware with Phase 8, as Phase 1's 5k holds/s is. After all runs the money reconciled exactly:
  every completed checkout has one booking and one sale entry, and the ledger sums to zero.

## 5. Concepts

**Double-entry bookkeeping.** Every movement of money is recorded as an entry with at least two lines, and the
lines of an entry always sum to zero: what one account gains, others give. If every entry balances, the whole book
balances, so "sum of all lines is zero" is a check anyone can run at any time. An account's balance is the sum of its
lines.

**Debits and credits as signs.** Accountants write debits and credits in separate columns; storing debits as
positive and credits as negative numbers in one column gives the same information and makes "balanced" a simple
`sum = 0`. Assets grow with debits (`gateway_clearing` is +); liabilities and income grow with credits
(`organizer_payable`, `gst_payable` and `platform_fee_revenue` are −).

**Clearing accounts.** When a buyer pays, the money sits with Razorpay or Stripe for a day or two before it reaches
our bank. `gateway_clearing` holds that "owed to us by the gateway" balance. Settlement (later) moves it to the bank,
and reconciliation checks that what the gateway says it holds matches this account.

**Deferred constraint triggers.** A normal trigger runs immediately after each row. A constraint trigger declared
`DEFERRABLE INITIALLY DEFERRED` waits until `COMMIT`, then runs once per inserted row with the final state of the
transaction visible. That is what a cross-row rule like "the lines of this entry sum to zero" needs: during the
transaction the entry is legitimately half written.

**Append-only by privilege.** Postgres privileges are per role and per action. Granting the API role INSERT and
SELECT but not UPDATE or DELETE makes the rule hold no matter what the code does. Row-level security then limits which
rows it can see and insert.

**Idempotent writes with unique keys.** "Insert unless it exists" is only safe if the database decides it: a unique
constraint plus `ON CONFLICT DO NOTHING` makes concurrent duplicates wait for the first and then do nothing.
Checking first in the app leaves a race between the check and the insert.

**Rounding half up on integers.** `(amount × bps + 5,000) / 10,000` in integer division rounds `x.5` up and anything
below down, with no floating point involved.

**GST on Kataar's fees.** What Kataar charges, to the organizer and to the buyer, is an online service, taxed at 18% GST, which Kataar collects and owes to the
government. The ticket price itself is the organizer's supply; its GST is the organizer's matter. The e-commerce
operator rules (TCS, TDS) are noted in section 7.

**Webhook signatures (HMAC).** The provider and Kataar share a secret. The provider computes
`HMAC-SHA256(secret, body)` and sends it in a header; we compute the same over the bytes we received. Only someone
with the secret can produce a matching value, and any change to the body changes it completely.

**Constant-time comparison.** Comparing strings with `===` stops at the first differing character, so the time taken
leaks how much of a guess was right; an attacker can recover a valid signature byte by byte. `timingSafeEqual`
always compares every byte.

**Replay windows.** A valid signed delivery stays valid forever unless something else stops it. Stripe signs a
timestamp with the body, so old deliveries can be refused. Razorpay does not, so a replayed Razorpay delivery must
change nothing: each effect is keyed by state (the checkout's status and payment, one refund per payment, one ledger
entry per reference), so the second delivery finds the work done. Recording event ids would add a table and still
miss a provider resending the same event under a new id.

**Idempotency keys.** A client-chosen key sent with a request. The server stores the first response under the key
and returns it for any repeat, so a retry after a lost response cannot create a second payment or refund.

### Savepoints

A savepoint is a named point inside a transaction that can be rolled back to without ending the transaction. Locks
taken before it stay held. D25 uses one so a failed confirm leaves the checkout locked and the transaction usable.

### Durable workflows and deterministic workflow ids

A durable workflow records each finished step's result in the database. After a crash it runs again from the top,
but finished steps return their recorded results instead of running, so only the unfinished step repeats. Starting a
workflow with an id that already exists returns the existing one. Deriving the id from the thing being processed
(here, the payment) turns "start it again, just in case" into a safe operation.

### Lock order

Two transactions that lock the same rows in opposite orders can deadlock. Checkout locks the checkout row and then
the hold; starting a checkout locks only the hold; direct confirm and release lock only the hold. No path takes them
the other way round.

## 6. How it is proven

| Promise | Proof |
|---|---|
| Fee + GST + payable equals the price of the sale, never negative | Property test over any total and fee rate, `apps/api/src/modules/ledger/domain/__test__/postings.spec.ts` |
| Every sale and booking fee entry balances; a reversal undoes it exactly | Property tests, same file |
| Rounding is half up, to the paisa | Example tests at the 0.5 boundary, same file |
| The database refuses an unbalanced or empty entry at commit, even if the app check is skipped | `apps/api/test/ledger.test.ts` (raw inserts, expects `23514`) |
| The API cannot edit or delete ledger rows | Same file (expects `42501`) |
| A reference is posted once under concurrent retries | Same file (three concurrent posts, one entry) |
| An organization's ledger is private; money records survive organization deletion | Same file |
| Webhook signatures: tampered body, wrong secret, missing or repeated header, wrong length, stale or future Stripe timestamp, signed non-JSON are all refused | `apps/api/src/modules/payments/providers/__test__/razorpay.spec.ts`, `stripe.spec.ts` |
| Each provider event maps to the right neutral event; ignored events return null | Same files |
| A retried Stripe create and retried refunds on both providers never create twice | `apps/api/test/payment-providers.test.ts` |
| Outages are retryable, refusals final, unreachable providers retryable; errors never contain credentials | Same file |
| The fake signs exactly as the adapters verify | Same file |
| The API cannot change or delete audit events | `apps/api/test/rls.test.ts` (expects `42501`) |
| A sold seat can only point at an existing booking | `apps/api/test/inventory.e2e.test.ts` (expects `23503`) |
| Health checks are never rate limited, with or without a query string | `apps/api/test/http-protections.e2e.test.ts` |
| Every capture either settles, refunds, or is the completed payment again; nothing keeps money without a booking | `apps/api/src/modules/checkout/domain/__test__/checkout-lifecycle.spec.ts` |
| A refunded payment leaves every account at zero | Property tests, `postings.spec.ts` |
| Checkout opens a Razorpay order or Stripe PaymentIntent for the hold's total and booking fee; one live checkout per hold | `apps/api/test/checkout.e2e.test.ts` |
| A captured payment (both providers) becomes a booking and a balanced sale entry with the right fee and GST | Same file |
| A webhook delivered three times at once books once and posts once | Same file |
| A failed attempt keeps the checkout open; a failure delivered after the success changes nothing | Same file |
| A payment after the hold expired (both providers) is refunded in full, never booked, seats stay on sale, ledger nets to zero | Same file |
| A second payment for a completed checkout is refunded and the booking stands | Same file |
| While a payment is open the hold cannot be confirmed or released directly | Same file |
| Tampered or unsigned webhooks get 400 and change nothing; unknown orders are acknowledged and ignored | Same file |
| Members can read checkouts but not start them; organizations cannot see each other's | Same file |
| Webhooks are never rate limited | `apps/api/test/http-protections.e2e.test.ts` |
| The API cannot change or delete payment routes | `apps/api/test/rls.test.ts` (expects `42501`) |
| An organizer refund (both providers) returns the full amount, puts seats and general admission places back on sale, and leaves every account at zero | `apps/api/test/checkout.e2e.test.ts` |
| Three concurrent refund requests make one provider refund and release seats once | Same file |
| A refund survives a provider outage (retried) and is marked failed, still owed, when the provider refuses | Same file |
| Refunds are audited, manager-only, tenant-private, and only for paid checkouts | Same file |
| Both adapters list every captured payment in a window, across pages, and nothing outside it; listing outages are retryable | `apps/api/test/payment-providers.test.ts` |
| Reconciliation settles a payment whose webhook was lost, refunds a lost late payment, changes nothing for settled payments (run twice), and starts a refund a crash left unstarted | `apps/api/test/checkout.e2e.test.ts` |
| Reconciliation is scheduled daily | Same file |
| A refund finishes exactly once after its process is SIGKILLed during a provider outage and replaced | `apps/api/test/chaos.e2e.test.ts` |
| Every payment settles exactly once after the process is SIGKILLed in the middle of a webhook burst | Same file |
| Seeded storms of duplicated, shuffled, concurrent, late and stale out-of-order webhooks leave every payment booked once or refunded once, with no double charge and the ledger at zero for every unbooked payment | Same file |
| Provider credentials are all or none; the fee and workflow schema are validated | `apps/api/src/config/__test__/env.spec.ts` |
| Four concurrent requests to open the same hold all answer with the one order recorded | `apps/api/test/checkout.e2e.test.ts` |
| 200 checkouts/s on one API process with every call's p99 under 50 ms; 86,707 completed checkouts reconcile to one booking and one sale entry each, ledger at zero | [`docs/benchmarks/phase-2.md`](../benchmarks/phase-2.md) |

## 7. Known limits and deferred work

- **E-commerce operator tax rules.** As a marketplace collecting on organizers' behalf, Kataar will likely have to
  collect TCS under GST section 52 and deduct TDS under income tax section 194-O on organizers' sales, and issue GST
  invoices for its fees, to buyers too. Needs a tax adviser's confirmation before launch; the ledger will gain `tcs_payable` and
  `tds_payable` accounts when it does.
- **Gateway fees and settlement.** Razorpay and Stripe deduct their fees at settlement. Recording settlements (bank,
  gateway fees) comes with reconciliation.
- **Per-organizer fee rates:** one platform rate for now (D3).
- **Stripe API version.** Requests use the account's default API version. Pin `Stripe-Version` during the sandbox
  run, once the version the adapter was checked against is known.
- **Late payments are refunded even if the seats are still free.** Booking them would need a second hold under
  the same lock rules; refunding is simpler and is what buyers expect from a ticketing site. The provider's order
  also stays payable after the hold expires (a Stripe PaymentIntent never expires on its own); cancelling it at
  expiry would cut late payments but needs a timer, which D20 avoids.
- **A refund pending at the provider whose webhook is lost** stays `pending`: its workflow has finished, and
  reconciliation only restarts refunds with no workflow. Add a refund status lookup to the adapters (Razorpay already
  finds a refund by our id; Stripe needs `GET /v1/refunds/:id`) when one outlives the provider's settlement time.
- **A refused refund** stays owed in `refunds_payable` and shows on its checkout; there is no alert until Phase 6,
  and no API to retry it (its workflow has finished). A support tool for that comes with the organizer dashboard.
- **Full refunds only.** Refunding some tickets of a booking needs per-ticket bookings (Phase 3 tickets).
- **One API process** for workflows until each instance gets its own `DBOS__VMID` (D22).
- **Webhook paths are unthrottled** until the edge allows only provider IP ranges (D27).
- **1k checkouts/s is estimated, not shown.** One process holds 200 checkouts/s; the laptop runs out of cores near
  250. The measured costs (3.6 ms API CPU and 5 ms Postgres CPU per checkout) put 1k/s at about 5 API processes
  and 5 Postgres cores. The run moves to staging hardware with Phase 8 ([results](../benchmarks/phase-2.md)).
- **Sandbox run.** The adapters are proven against the fake only. A run against real Razorpay and Stripe test mode
  (with the user's keys in `.env`) is still to do.

## 8. References

- Martin Fowler, *Accounting Patterns* and *Analysis Patterns* (ch. 6, Inventory and Accounting)
- Modern Treasury, *Accounting for developers* (parts 1 to 3)
- PostgreSQL docs: `CREATE TRIGGER` (constraint triggers), `GRANT`, row security policies
- DBOS Transact TypeScript docs: workflows, steps, workflow ids and recovery, application versions
- Razorpay docs: Orders API, payment signature verification, webhooks; Stripe docs: PaymentIntents, webhook
  signatures, refunds
- CBIC: GST on e-commerce operators (section 52 TCS); Income Tax Act section 194-O
