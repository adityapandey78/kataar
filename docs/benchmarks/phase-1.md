# Phase 1 benchmarks: inventory engine

Run on 2026-12-17 against branch `phase-1-inventory-engine`.

## Results

| Test | Target (PLAN.md, Phase 1) | Result |
|---|---|---|
| Contention: 20,000 buyers, 1,000 at a time, fight for 500 seats | Sell exactly 500, no duplicates, no 5xx | **Pass.** 500 bookings, 0 unexpected answers, every seat sold once. 20,511 requests in 8.4 s (2,431 req/s). |
| Throughput: holds on a 50,000-seat stadium, one Postgres primary | Highest holds/s with hold p99 under 50 ms | **600 holds/s per API process** (p99 16 ms). **800 holds/s with two processes** (p99 48.5 ms). |

Each throughput iteration holds two random seats and then releases them, so every hold also costs one release
request: 600 holds/s is 1,200 requests/s.

### Throughput, one API process (final run)

| Holds/s | p50 | p95 | p99 | Dropped | Failed |
|---|---|---|---|---|---|
| 250 | 3.0 ms | 4.6 ms | 11.2 ms | 0 | 0 |
| 500 | 3.0 ms | 5.5 ms | 12.9 ms | 0 | 0 |
| **600** | 3.6 ms | 7.2 ms | **16.2 ms** | 0 | 0 |
| 700 | 5.8 ms | 33.0 ms | 95.0 ms | 2 | 0 |
| 800 | 7.9 ms | 72.0 ms | 100.1 ms | 16 | 0 |

### Throughput, several API processes

Run with k6, the API containers and Postgres on one Docker network, so no request crosses Docker Desktop's port
forwarder.

| API processes | Best step under p99 50 ms | Next step |
|---|---|---|
| 1 | 600 holds/s (host process, table above) | 700 holds/s: p99 95 ms |
| 2 | 800 holds/s: p99 48.5 ms, 0 dropped | 1,000 holds/s: p99 295 ms, API processes at 100% CPU |
| 4 | none: 1,200 holds/s p99 119 ms, 1,500 holds/s p99 245 ms | the laptop runs out of cores (see Caveats) |

## What the first run found, and the fixes

The first throughput run missed every target: p99 494 ms at 250 holds/s and 3.3 s at 2,000. Contention passed,
but at only 816 req/s. Four causes, each fixed and covered by a test where a test can see it:

1. **Every API request wrote the key's row.** The auth library sets `apikey.last_request` on every verification,
   so all traffic of one organizer's key queued on one row lock. `ApiKeyVerifier` now looks the key up by hash,
   trusts it for 10 s in process, and writes `last_request` only on a refresh. Revoking a key clears the cache.
   Test: `test/api-key-verification.test.ts`.
2. **The planner scanned every seat of a new event.** Right after publish, table statistics do not know the event,
   and with a second index starting with `event_id` the planner chose it over the primary key: each hold read all
   50,000 seats of the event (1,131 buffers, 15 ms) instead of two (14 buffers, 0.2 ms). The primary key
   `(event_id, seat_id)` is now the only index on `event_seats`.
3. **Seat updates could not stay in place.** The index on `hold_id` blocked Postgres's HOT updates, so every hold
   and release also rewrote index pages. Holds now store their `seat_ids`, and `event_seats` (fillfactor 70) and
   `ga_buckets` (fillfactor 50) keep free space on each page. During the runs 100% of seat updates were HOT.
4. **Sign-in rate limits were shared by everyone** (found in the API log during the runs, a security bug). The auth
   library never saw the client address, so all clients shared one bucket; and by default it trusts
   `X-Forwarded-For`, so a client could send a new made-up address on each password guess. The Fastify bridge now
   always sets its own client address header from `request.ip`, and that is the only header the library reads.
   Tests: `src/modules/auth/helpers/__test__/fastify-bridge.spec.ts`, `test/auth-rate-limit.e2e.test.ts`.

## Where the time goes now

- **Postgres is not the limit.** At 1,000 holds/s every hot statement averaged under 1 ms, and every sampled
  backend was idle, waiting on the API. Postgres used about 2.8 ms of CPU per hold plus release (4.2 cores at
  1,500 holds/s).
- **API CPU is the limit per process**, at about 1 ms per request. A CPU profile at 500 holds/s shows the process
  62% idle, and about 40% of the busy time in drizzle building SQL. Prepared statements cannot help: drizzle binds
  them to the pool, and our queries run inside the per-tenant transaction. Marked with a `ponytail:` comment in
  `holds.service.ts`.
- **Adding API processes scales**, from 600 holds/s with one to 800 with two on this laptop, until the machine's
  cores run out.

## Toward 5,000 holds/s per hot event (PLAN.md, section 2.1)

An estimate from these numbers, not a measurement:

- About 9 API processes at 600 holds/s each.
- About 14 Postgres cores at 2.8 ms per hold plus release. Real buyers confirm or let holds expire rather than
  release at once, so this overstates the cost of a hold.

The measurement comes in Phase 8, on staging hardware. Phase 4's queue caps how many buyers reach holds at all.

## Caveats

- Laptop: 12 cores and 12 GB in the Docker Desktop VM. k6, Postgres, Valkey and the API share them.
- Postgres runs on default settings: `shared_buffers` 128 MB, `synchronous_commit` on.
- The API is the production build with tracing off and the app's per-IP rate limit off (`RATE_LIMIT_PER_MINUTE=0`).
- When k6 and the API cross Docker Desktop's port forwarder, the forwarder adds latency under load: four API
  processes on the host stalled at about 1,200 requests/s in total while each sat at 45% CPU. Run multi-process
  tests on one Docker network.

## How to run

```bash
docker compose up -d --wait
pnpm --filter @kataar/api db:migrate && pnpm --filter @kataar/api build
cd apps/api && RATE_LIMIT_PER_MINUTE=0 NODE_ENV=production node --env-file=../../.env dist/main.js
```

In production the API now refuses the keys of `.env.example` (`docs/decisions/phase-8.md`, D6): put keys of your own, a `SUPPORT_EMAIL` and `TRUSTED_PROXIES=none` into `.env` first.

In another terminal:

```bash
pnpm load:contention
RATES=250,500,600,700,800 STEP_SECONDS=20 pnpm load:throughput
```

`API_URLS=url1,url2` spreads throughput buyers over several API processes. `pg_stat_statements` is loaded in the
dev database for per-statement timings.
