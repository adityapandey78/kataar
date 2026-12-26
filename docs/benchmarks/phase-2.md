# Phase 2 benchmarks: checkout and payments

Run on 2026-12-17 and 2026-12-18 against the uncommitted Phase 2 work (branch `phase-1-inventory-engine` plus
changes).

## Results

| Test | Target (PLAN.md, Phase 2) | Result |
|---|---|---|
| Checkout throughput: complete checkouts on one general admission floor of one event | 1k checkouts/s sustained, every call's p99 under 100 ms | **200 checkouts/s per API process** (p99 34 ms checkout, 33 ms hold, 46 ms webhook; 0 dropped, 0 failed). **Not met at 1k/s on this laptop**: it runs out of CPU at about 250 checkouts/s, with one API process or two (see Caveats). |
| Money after all the runs | Exactly-once money effect | **Pass.** 86,958 checkouts: 86,707 completed, with 86,707 bookings and 86,707 sale entries; `gateway_clearing` equal to the money taken (₹43.35 crore in test rupees); every ledger line in the database summing to 0; no hold paid for twice. The other 251 are buyers who never paid (k6 iterations cut off at the end of a step or by a failed run), left `opening` or `awaiting_payment` until their hold expires. |

One checkout is what a real buyer costs Kataar, four HTTP calls:

1. `POST /v1/events/:id/holds`: hold 2 general admission places.
2. `POST /v1/holds/:id/checkout`: Kataar opens the order at the provider (the local fake) and answers with what the
   buyer pays with.
3. The buyer pays at the provider (k6 calls the fake's test route, which answers with the signed webhook Razorpay
   would send).
4. `POST /v1/webhooks/razorpay`: the webhook settles it: booking, sale entry in the ledger, checkout completed.

So 200 checkouts/s is 600 Kataar requests/s plus 400 provider calls/s. The 100 ms bar is Razorpay's own stated
latency (PLAN.md section 2.1): Kataar's part should not be the slow part of paying.

### One API process (final code)

| Checkouts/s | Call | p50 | p95 | p99 | Dropped | Failed |
|---|---|---|---|---|---|---|
| 100 | hold / checkout / webhook | 4.4 / 6.1 / 7.1 ms | 8.7 / 10.6 / 13.6 ms | 21.7 / 29.5 / 33.4 ms | 0 | 0 |
| 150 | hold / checkout / webhook | 4.7 / 6.1 / 7.5 ms | 20.1 / 23.5 / 28.2 ms | 48.2 / 58.1 / 65.5 ms | 0 | 0 |
| **200** | hold / checkout / webhook | 5.8 / 7.4 / 9.4 ms | 15.0 / 18.5 / 22.8 ms | **32.6 / 34.0 / 36.2 ms** | 0 | 0 |
| 250 | hold / checkout / webhook | 8.0 / 10.2 / 13.1 ms | 47.7 / 76.0 / 81.7 ms | 111.6 / 122.5 / 140.0 ms | 23 | 0 |

A second 30 s run at 200 checkouts/s repeated it: p99 33 / 34 / 46 ms, 0 dropped, 0 failed.

### Two API processes

| Checkouts/s | p99 hold / checkout / webhook | Dropped | Failed |
|---|---|---|---|
| 200 | 68 / 79 / 93 ms | 8 | 0 |
| 300 | 124 / 191 / 199 ms | 75 | 0 |
| 400 | 241 / 417 / 427 ms | 326 | 0 |

No better than one process: during the 300/s step the laptop was 1% idle (below), so a second process only adds
more work competing for the same cores.

## What the first run found, and the fixes

The first run with one process held 100 checkouts/s (p99 18 ms) and missed at 200 (checkout p99 120 ms) and beyond
(p99 0.8 s at 300, 2.5 s at 400). Two causes, both fixed:

1. **Pricing a general admission hold read the hottest rows in the database.** `gaPriceLines` looked up a
   section's price by joining `ga_buckets` to `ticket_types`. Every hold and every sale rewrites those bucket rows,
   so under load the query read pages full of fresh row versions that other buyers were busy writing: 7.5 ms a
   call and about 70% of all Postgres time at 150 checkouts/s, while every other statement took under 0.3 ms. The
   price now comes from `event_sections` (the event's static section map), which nothing writes during a sale:
   0.135 ms. Existing tests cover the behaviour, including "a reserved section asked for as standing"
   (`hold.unknown_section`).
2. **Opening a payment re-read what it already had.** `start` read the checkout again before calling the provider,
   and answered by reading it back once more in its own transaction (checkout plus refunds). It now passes on what
   the locking transaction returned and builds the answer from it: two transactions fewer per checkout (6 to 4).
   The webhook also stopped writing a route for the payment id at every sale: only refund webhooks name the payment,
   and recording a refund already writes that route.

With both fixes, Postgres went from 3.4 cores at 250 checkouts/s (with the API unable to keep up) to 1 core at
200 checkouts/s, and one process from failing at 200 checkouts/s to passing with p99 34 ms.

The first version of fix 2 had a race, and a new test caught it before any run: when several requests opened the
same hold at once, each answered with its own provider order (4 concurrent requests, up to 4 different orders).
Only the first order to be recorded can ever settle, so a buyer handed another one would have paid into an order
Kataar refunds. Now whichever request records first wins, and every other one answers with that recorded order.
Test: `gives every concurrent request for the same hold the one payment it recorded` (`test/checkout.e2e.test.ts`).

## Where the time goes now

Measured at 200 checkouts/s on one process, with `pg_stat_statements` reset before the run:

- **API: about 3.6 ms of CPU per checkout** (72% of one core at 200/s), about 1.2 ms per request. That is Phase 1's
  cost per request; the hold path's `ponytail:` note on drizzle building SQL still applies.
- **Postgres: about 5 ms of CPU per checkout** (100% of one core at 200/s), in 4 transactions and about 42
  statements, about 4 ms of statement execution in all. Every statement averages under 0.3 ms a call. The largest
  share is the two updates of a general admission bucket (one at hold, one at sale): 0.58 ms together, as buyers
  wait on each other's row locks across the floor's 64 buckets.
- **Statements per checkout:** 4 `BEGIN`/`COMMIT` pairs and 4 `set_config` calls (tenant context for row-level
  security), 5 ledger balance checks from the deferred triggers (0.12 ms in all), and the inserts and updates the
  design needs (hold, its items, checkout, route, booking, journal entry, ledger lines, audit event).

## Toward 1k checkouts/s (PLAN.md, section 2.1)

An estimate from these numbers, not a measurement:

- **API:** 1,000 × 3.6 ms is 3.6 cores: 5 processes at 200 checkouts/s each, each at the 72% CPU measured here.
- **Postgres:** about 5 cores at 5 ms per checkout, on default settings.
- **The 64 buckets of a floor:** 1,000 checkouts/s is about 31 bucket updates/s per bucket (one at hold, one at
  sale), each holding its row lock for one short transaction. `MAX_BUCKETS` can grow if that becomes a queue.

This laptop cannot show it: it runs out of cores near 250 checkouts/s. The 1k/s run moves to staging hardware with
Phase 8's load tests, as Phase 1's 5k holds/s did. The scaling path is the same as Phase 1's: more API processes,
and one Postgres primary per hot event shard.

## Caveats

- Laptop: 12 cores. The Docker Desktop VM (12 CPUs, 12 GB) runs k6, Postgres, Valkey and Mailpit, and during these
  runs also the containers of other projects on the machine. During the 300/s step with two processes the machine
  was 1% idle: the Docker VM used 5.4 cores, Docker's port forwarder 1.6, the two API processes 1.6.
- Postgres runs on default settings: `shared_buffers` 128 MB, `synchronous_commit` on.
- The API is the production build with the app's per-IP rate limit off (`RATE_LIMIT_PER_MINUTE=0`) and the platform
  fee at 2%.
- The provider is the local fake, so the numbers are Kataar's alone. Real Razorpay adds its own latency to the
  `checkout` call (the order is created inside it), and the buyer's payment takes seconds to minutes, which this
  test skips.
- API containers on the compose network did worse than host processes on this machine (p99 175 to 223 ms at 150
  checkouts/s), unlike Phase 1. With the machine CPU bound either way, that was not chased further.

## How to run

```bash
docker compose up -d --wait
pnpm --filter @kataar/api db:migrate && pnpm --filter @kataar/api build
cd apps/api && HOST=0.0.0.0 PORT=4600 node test/fakes/payment-providers.ts
```

In a second terminal, the API pointed at the fake (these are the fake's own test credentials, not real keys):

```bash
cd apps/api && RATE_LIMIT_PER_MINUTE=0 NODE_ENV=production RAZORPAY_API_URL=http://127.0.0.1:4600 RAZORPAY_KEY_ID=rzp_test_fake RAZORPAY_KEY_SECRET=rzp_secret_fake RAZORPAY_WEBHOOK_SECRET=rzp_whsec_fake node --env-file=../../.env dist/main.js
```

In production the API now refuses the keys of `.env.example` (`docs/decisions/phase-8.md`, D6): put keys of your own, a `SUPPORT_EMAIL` and `TRUSTED_PROXIES=none` into `.env` first.

In a third:

```bash
FAKE_PROVIDER_URL=http://host.docker.internal:4600 RATES=100,150,200,250 STEP_SECONDS=20 pnpm load:checkout
```

`API_URLS=url1,url2` spreads buyers over several API processes (start each with its own `PORT` and `DBOS__VMID`).
`pg_stat_statements` is loaded in the dev database for per-statement timings.
