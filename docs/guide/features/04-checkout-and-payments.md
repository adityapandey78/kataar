# Checkout and payments

A **checkout** turns held seats into sold tickets: it asks a payment company for the money, and waits for proof that the money came. This is the place where most ticket sites go wrong,
because three computers take part (the buyer's, ours and the payment company's) and each of them can stop in the middle.
This chapter follows Asha from "Pay" to her ticket, and then asks at each step: what if everything stops right here?

## What people see

1. Asha holds seat B12. The page shows the price, a clock and one button: "Pay ₹517.70". Below it stands what is in it: ₹500.00 for the ticket, and a booking fee of ₹17.70 with GST.
2. She presses. The payment window of Razorpay opens over the page. She pays with UPI or a card, in that window and not in ours.
3. The window closes. The page waits for a moment, and then shows her ticket.
4. If her payment fails, she can try again as long as the clock runs.
5. If she pays too late, she reads "Refund on its way", and all of her money goes back without her doing anything.

Rang Bhavan can later give an order back with one press. The seats go on sale again at once, and the money follows.

## The idea in one picture

```mermaid
sequenceDiagram
  participant B as Asha's browser
  participant K as Kataar API
  participant DB as Postgres
  participant P as Razorpay
  B->>K: Pay for my hold
  K->>DB: 1st transaction: write the checkout
  K->>P: open an order for ₹517.70
  P-->>K: order id
  K->>DB: 2nd transaction: remember the order id
  K-->>B: order id
  B->>P: pays in Razorpay's window
  P-->>B: "paid" (we do not believe this)
  P->>K: signed webhook: payment captured
  K->>DB: one transaction: seats sold, tickets, ledger, checkout done
  K-->>P: 200, got it
  B->>K: is it done?
  K-->>B: yes, here is your ticket
```

The most important line is the one that we do not believe. A **webhook** is a call from the payment company's server to ours. Only that one is signed, so only that one makes a sale.

## How it works, step by step

### 1. Two short transactions with the call in between

`CheckoutService.start` in `apps/api/src/modules/checkout/services/checkout.service.ts` does three things, one after the other:

```
transaction 1:  lock the hold
                is there a checkout for it already?  then use that one
                write a checkout: amount, currency, fee rate, status "opening"
                write its id into the hold
no transaction: ask Razorpay for an order over this amount
transaction 2:  still "opening"?  then store the order id, status "awaiting_payment"
```

(Pseudocode.) Why not all in one transaction? The call to Razorpay may take up to 10 seconds. For that long we would keep a database connection and the lock on the hold. One API process has 20 connections for selling
(`apps/api/src/common/db/db.module.ts`), so 20 slow answers from Razorpay would stop every other buyer.
So there is a fixed rule: **no call to the outside inside a transaction.**

**The amounts are copied into the checkout.** `amount_minor` is everything Asha pays, and `fee_bps` is the organizer's fee rate of this moment. A new price or a new fee later cannot change a sale that has begun.

**Two presses at once are harmless.** Each may open an order at Razorpay, because Razorpay has no way to say "this is the same request". But only one can store its order id, because the second transaction changes the row only while its
status is still `opening`. The other request reads what was stored and answers with that. An order nobody pays moves no money.

**From now on the hold is protected.** While the payment is open, nobody can release the hold or sell it at the box office (`409 hold.checkout_in_progress`), until its time is over. Asha may be at her bank at this moment.

### 2. The adapters: one form for all payment companies

The rest of Kataar does not know what Razorpay is. It knows this interface, from `apps/api/src/modules/payments/types/providers.ts`:

```ts
export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createPayment(request: CreatePaymentRequest): Promise<ProviderPayment>;
  refund(request: RefundRequest): Promise<ProviderRefund>;
  listCapturedPayments(from: Date, to: Date, cursor: string | null): Promise<CapturedPaymentPage>;
  /** Verifies the signature, then reads the event. Returns null for events Kataar does not act on. */
  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, now: Date): PaymentEvent | null;
}
```

| | Razorpay | Stripe | Fake |
|---|---|---|---|
| File | `apps/api/src/modules/payments/providers/razorpay.ts` | `apps/api/src/modules/payments/providers/stripe.ts` | `apps/api/test/fakes/payment-providers.ts` |
| Used by | the website and the API | the API only, the website cannot open its window yet | tests, load tests and `pnpm demo` |
| Asking twice | orders: harmless. Refunds: we look for one with our own note first | an `Idempotency-Key`: the same key gets the first answer again | behaves like the real one |
| Signature | over the body | over a time and the body, not older or newer than 5 minutes | signs like the real one |

The fake one is not a mock inside our code. It is a small web server that behaves like the two companies, and Kataar talks to it over HTTP. So the tests use the real adapters. It can also be told to fail, to be late, or to send the same webhook five times.

Every error says whether trying again makes sense (`retryable`). Only 400, 402, 404 and 422 with the company's own words count as a "no". Everything else, also an answer that we cannot read, means **"we do not know"**, and the money may
have moved. So it is asked again under the same name.

### 3. The webhook: check first, read later

`POST /v1/webhooks/razorpay` is open to the whole internet, so anybody can send "Asha has paid" to it. The proof is a signature. Razorpay and we share a secret. Razorpay makes a fingerprint of the body with that secret (this is called an
**HMAC**), and we make the same one and compare. From `apps/api/src/modules/payments/providers/razorpay.ts`:

```ts
  private verifySignature(rawBody: Buffer, signature: string | undefined): void {
    const expected = createHmac('sha256', this.config.webhookSecret).update(rawBody).digest('hex');
    if (!signature || !isSameSignature(expected, signature)) {
      throw new InvalidWebhookError('Razorpay signature does not match');
    }
  }
```

Two details matter here, and interviewers like both:

- **Raw bytes.** The fingerprint is made of the exact bytes that were sent. If we read the JSON and wrote it again, a space or the order of two fields could change, and real webhooks would fail. So the body is kept as it came
  (`rawBody: true` in `apps/api/src/main.ts`), and it is read as JSON only after the check.
- **Constant time.** `isSameSignature` uses Node's `timingSafeEqual`. A normal `===` stops at the first wrong character, so somebody could measure how much of a guess was right.

A wrong signature gets `400 webhook.invalid`, and no database is asked anything.

A webhook does not say which organizer it is for, and the database shows no rows until we know the organizer. A small table, `payment_routes`, answers that: "order X belongs to this organization and this checkout". It holds nothing but ids.

### 4. Settling: everything in one transaction

Now the money is there. `PaymentEventsService` in `apps/api/src/modules/checkout/services/payment-events.service.ts` locks the checkout and asks a plain function, `decidePaymentAction`, what to do:

| The checkout is | A payment was captured | Then |
|---|---|---|
| opening or awaiting payment | the first one | **settle**: make the sale |
| completed | the same payment again | ignore. The webhook came twice |
| completed | another payment | refund it: `duplicate_payment` |
| failed, refunding or refunded | any | refund it: `late_payment` or `duplicate_payment` |

To settle means, all in **one** transaction: the hold becomes a booking, the seats are sold, the tickets are written, the ledger gets its entries, the checkout is completed, and an event for mails and webhooks goes into the outbox
([chapter 10](10-events-mails-webhooks.md)). Either all of it is true or nothing.

### 5. The savepoint: when the hold has run out

What if Asha pays after 8 minutes and 5 seconds? The confirm fails in the middle of that transaction. Then we want two things at the same time: undo the half-made sale, and **keep** the lock on the checkout while we decide about the refund.
A **savepoint** does that. It is a mark inside a transaction that one can go back to. From the same file:

```ts
      case PAYMENT_EVENT_ACTION.SETTLE:
        assertPaidExactly(route.checkoutId, checkout, event);
        try {
          // A savepoint: a sale that fails halfway is undone, and the checkout stays locked
          await tx.transaction((savepoint) =>
            this.completeSale(savepoint, route, checkout, event.providerPaymentId),
          );
          return null;
        } catch (error) {
          // The hold expired or its seats are gone: the money cannot become a booking.
          if (error instanceof ConflictError) {
            return REFUND_REASON.LATE_PAYMENT;
          }
          throw error;
        }
```

Look at the `catch`. Only a `ConflictError` means "this money cannot become a booking". A crash, a deadlock or a fault of ours is thrown on, the whole transaction is undone, and Razorpay gets no 200. It sends the webhook again later.
A refund must never start because of a hiccup.

### 6. The refund: a workflow that survives a crash

A refund has to call Razorpay, and Razorpay may be down for an hour. The process may be restarted meanwhile. For this one job we use a **durable workflow**: a function that writes down each finished step in the database, and goes on
from there after a crash. The library is DBOS, and it keeps its notes in our own Postgres. From `apps/api/src/modules/checkout/services/refunds.service.ts`:

```ts
  private async runRefund(order: RefundOrder): Promise<void> {
    const refundId = await untilDone('record', () =>
      this.tenantDb.withTenant(order.orgId, (tx) => this.recordRefund(tx, order)),
    );
    const attempt = { refundId, attempt: order.attempt ?? 1 };
    const answer = await untilDone('send', () => this.sendToProvider(order, attempt));
    await untilDone('apply', () => this.applyAnswer(order.orgId, attempt, answer));
  }
```

- **record:** write the refund, and move the money in the ledger to "owed to the buyer".
- **send:** ask the payment company.
- **apply:** write down what it said.

`untilDone` tries a step up to five times within about 15 seconds, then sleeps 15 minutes, and begins again. It never gives up, because a refund that is owed must not be forgotten. That sleep is written down as well, so a restart does not lose it.

**Only once:** the name of the workflow comes from the payment, `refund:razorpay:<payment id>`. Whoever starts it a second time starts nothing. And the table allows one refund for each payment.

A clear "no" from the company is an answer and no error. The refund is marked `failed`, the money stays "owed" in the ledger, and somebody can press "Try the refund again". That is a new attempt with a new name, because the old name would
only bring back the old "no".

### 7. Every night: did we miss anything?

Webhooks can get lost. At 3:30 in the morning (India) `ReconciliationService` asks each payment company: "which payments did you capture in the last 48 hours?" It hands each of them to **the same code** that a webhook uses.
A payment that is settled already changes nothing. One that we never heard of becomes a sale, or a refund if it is too late.

It also starts refunds that were written down and never started, and goes once more over events that were cancelled in the last 7 days.

## The data

| Table | Columns that matter | Why |
|---|---|---|
| `checkouts` | `hold_id`, `status`, `amount_minor`, `fee_bps`, `provider_order_ref`, `provider_payment_id`, `booking_id` | One attempt to pay for a hold. Amount and fee are copies from the moment it opened |
| `refunds` | `provider_payment_id`, `reason`, `status`, `attempt`, `paid_attempt` | One for each payment, always for the whole amount |
| `payment_routes` | `provider`, `provider_ref`, `org_id`, `checkout_id` | Finds the organizer of a webhook. The API may add rows, and never change or delete one |

Rules that the database keeps by itself (`apps/api/src/common/db/schema/checkout.ts`): one open checkout for each hold, no amount of zero or less, no `completed` checkout without a booking, and one refund for each payment.

`expired` is not stored. A checkout that still waits when its hold is over is **shown** as expired. So no job has to run through the table.

## What can go wrong, and what happens then

**The process dies.** This is the question that everybody asks, so here is each point:

| It dies | What is true then | What happens next |
|---|---|---|
| before the first transaction ends | nothing happened | Asha presses again |
| after it, before Razorpay is asked | a checkout that is `opening` | She presses again, and the same checkout is opened. Or the hold runs out |
| after Razorpay made the order, before we stored it | an order at Razorpay that nobody knows | She presses again and gets a new one. The old one is never paid |
| after she paid, before our sale is committed | the money is at Razorpay, and nothing is sold | We never said 200, so Razorpay sends the webhook again. If all of those get lost: the nightly check |
| after the commit, before our 200 | the sale is complete | The webhook comes again and is ignored: same payment, checkout completed |
| after we decided on a refund, before the workflow began | nothing is written yet | No 200, so the webhook comes again and decides the same |
| in the middle of a refund | some steps are done | The workflow goes on after its last finished step |
| after Razorpay refunded, before we wrote it down | the money is on its way, and we do not know | The step runs again and finds the refund by our note, so there is no second one |

**Other trouble:**

| Problem | What Kataar does | Where |
|---|---|---|
| Razorpay is down when she presses "Pay" | "Nothing was charged. Your tickets stay held", and she can press again | `openPayment` in `apps/api/src/modules/checkout/services/checkout.service.ts` |
| The same webhook comes five times, or an old "failed" comes after "paid" | The checkout's state decides. The rest is ignored | `apps/api/src/modules/checkout/domain/checkout-lifecycle.ts` |
| She pays twice | The second payment goes back in full | same file |
| The amount is not what we asked for | An error, no sale and no refund. A person has to look | `assertPaidExactly` in `apps/api/src/modules/checkout/services/payment-events.service.ts` |
| The event was cancelled while she was at her bank | No ticket, and all of the money goes back | `assertNotCancelledForBuyers` in `apps/api/src/modules/inventory/domain/hold-lifecycle.ts` |
| Her bank sends a refund back days later | It is owed to her again, and can be sent again | `decideRefundChange` in `apps/api/src/modules/checkout/domain/refund-attempts.ts` |
| An event with 1,000 orders is cancelled | One workflow gives back ten orders a second. It took 118 seconds in a test, with a crash and an outage in the middle ([numbers](../../benchmarks/phase-5.5.md)) | `apps/api/src/modules/checkout/services/event-refunds.service.ts` |

**How do we know?** `apps/api/test/chaos.e2e.test.ts` builds the real API, kills it with `SIGKILL` in the middle of a refund and in the middle of a burst of webhooks, starts it again, and counts the money.

**How fast is it?** On one laptop with the fake provider, December 2026 ([all numbers](../../benchmarks/phase-2.md)): 200 complete checkouts a second in one API process, with 99 of 100 answers under 37 ms in the first run.
A second run was close to it (at most 46 ms). The goal of 1,000 a second was **not** reached there, because the laptop ran out of CPU at about 250. The estimate is 5 API processes and 5 cores for Postgres.
After 86,958 checkouts there were 86,707 completed ones, as many bookings, as many sales in the ledger, and the ledger added up to 0.

## Why this way, and not the popular other way

The first four reasons are written down in `docs/decisions/phase-2.md` (D12, D13, D16, D20 and D21). For the last two **we did not write down a reason**, so the table says what the code gains.

| Other way | What is good about it | Why not here | When we would |
|---|---|---|---|
| **Believe the browser** when it says "paid" | The ticket is there at once, and there is no webhook to build | Anybody can send that message. And an honest browser can lose its connection just after paying | Never for the sale. We use it for one thing: the page knows that it should wait |
| **The companies' own libraries (SDKs)** | Ready made and kept up to date | We need three calls and a signature for each. The libraries bring their own retries and timeouts, and hide the HTTP that our fake has to copy | When we use many more of their calls |
| **Temporal,** a server for workflows | The best known one, with a good screen to look into runs | A cluster and a second store to run, for one kind of job. DBOS is a library and writes into our Postgres | When many teams have many long workflows |
| **A job queue such as BullMQ** | Simple, fast, many know it | It repeats a whole job, and does not remember which step is done. The dangerous gap, "sent, but not written down", stays ours to solve. It also needs Redis to be safe, and ours is only a cache | For work that may get lost or run twice, such as making a thumbnail |
| **A saga over a queue:** each service does its part and sends a message, and a failed one is undone by a counter-message | Right when seats, money and tickets are in different services with different databases | Ours are in one Postgres, so one transaction does it, and there is no moment in which half of it is true. Our refund is the one small saga that we do need | If payments ever got a database of their own |
| **Two-phase commit:** all systems first say "ready", then all commit | Everything or nothing over several systems | Razorpay does not offer it, so it is not possible | It is not our choice |

**A plan that we threw away.** The first design had one workflow for each checkout, which waits for the payment. It needed a timer for each checkout, and somebody had to decide a race: "the time is over" against "the money came". But the hold
already has an end, and the lock on the hold already decides that race. So there is no workflow on the way of a normal sale (D20). A thousand people who never pay cost nothing.

## Limits today

- **Never tried with real money.** The adapters were tested against our fake only. A run with real test keys of Razorpay and Stripe is still to do (step 18 of `docs/decisions/phase-8.md`).
- **A late payment goes back even if the seat is still free.** Selling it would need a second hold under the same locks. Giving it back is simpler.
- **Refunds are for the whole order.** One ticket out of four cannot be given back yet.
- **A refund that waits at the company, and whose webhook gets lost,** stays "on its way". Its workflow has ended, and the nightly check cannot start it again.
- **Workflows need care with more than one API process.** Each needs a name of its own (`DBOS__VMID`), or the work of a process that never comes back is picked up by nobody (`apps/api/src/common/workflows/workflows.module.ts`).
- **Webhook addresses have no limit on requests,** because a big sale sends them all from a few addresses. Before the first real sale only the companies' own addresses may reach them (step 25 of `docs/decisions/phase-8.md`).
- **What Razorpay keeps for itself is not in the ledger yet.** See [money](05-money.md).

## Questions you may be asked

**1. How do you know that somebody has paid?**
Only from a webhook with a valid signature, or from asking the payment company ourselves at night. The browser also says "paid", but anybody can send that. So the page uses it only to say "we are waiting for your payment".

**2. The webhook comes twice. What happens?**
The first one locks the checkout, makes the sale and marks it completed. The second one waits for the lock, sees "completed" and the same payment id, and does nothing. It gets a 200, so it is not sent again. Three at once is one of our tests.

**3. Why do you check the signature on the raw body?**
The signature is made of the exact bytes. If I parse the JSON and write it again, a space or the order of the fields may change, and then even real webhooks fail. It is also safer: nothing unknown is parsed before we know who sent it.

**4. The server dies after the buyer paid. Do they lose their money?**
No. The sale is one transaction, so either all of it is there or nothing. If nothing is there, we never answered 200, and the company sends the webhook again. If every webhook gets lost, the nightly check finds the payment and sends it
through the same code.

**5. Somebody pays one second after the hold ran out. What do you do?**
The sale runs inside a savepoint. The confirm sees that the time is over, and only that part is undone. The checkout stays locked, and we start a refund for the whole amount. The buyer reads on the page that the money is on its way back.

**6. How do you make sure that a refund happens exactly once?**
Nobody can promise "exactly once" for a call over the network. We send it at least once and make a repeat harmless. The workflow's name comes from the payment, so it starts once. The table allows one refund for each payment. Stripe gets a key
that means "same request", and for Razorpay we first look for a refund with our own note.

**7. Why a workflow engine for refunds and not for the checkout?**
Because the checkout has nothing to wait for on our side. The payment company calls us, and one transaction does the rest. A refund calls **out**, to a system that may be down for an hour, and it must go on after a crash. That is what a
workflow is good at.

**8. Why not one transaction over Kataar and Razorpay?**
Because Razorpay offers no such thing, and a transaction must not stay open during a call to the outside. So we accept that the two can differ for a moment, and make sure that they always meet again: webhooks, repeats that are harmless, and a check
every night.

## Read the code in this order

1. `apps/api/src/modules/payments/types/providers.ts`: what Kataar wants from any payment company.
2. `apps/api/src/modules/checkout/services/checkout.service.ts`: opening a payment, two transactions with the call in between.
3. `apps/api/src/modules/checkout/domain/checkout-lifecycle.ts`: the table of decisions as a plain function.
4. `apps/api/src/modules/checkout/services/payment-events.service.ts`: from the webhook to the sale, with the savepoint.
5. `apps/api/src/modules/payments/providers/razorpay.ts`: a whole adapter, signature included.
6. `apps/api/src/modules/checkout/services/refunds.service.ts` and `apps/api/src/common/workflows/until-done.ts`: the durable part.
7. `apps/api/src/modules/checkout/services/reconciliation.service.ts`: the nightly check.
8. `apps/web/src/modules/checkout/hooks/use-checkout-order.ts`: how the page waits for the answer.
9. `apps/api/test/chaos.e2e.test.ts`: what happens when the process is killed.
