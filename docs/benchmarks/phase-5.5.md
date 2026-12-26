# Phase 5.5 benchmarks

## The sections of Explore

Run on 2026-12-26 on the laptop described in `phase-1.md`, which had other work to do as well, with 10,000 made-up events on sale. Time of `GET /v1/discover/shelves` when its answer was not kept, before the sections of D29 there were three shelves:

| Place | Median | First question after a start |
|---|---|---|
| All of India | 168 ms | 413 ms |
| Mumbai | 123 ms | 364 ms |
| Pune | 98 ms | 188 ms |
| Kochi | 94 ms | 172 ms |
| Lucknow | 90 ms | 152 ms |

- **All of India is over the 150 ms of D6.** The answer is kept for 15 seconds, for everybody, so one visitor in 15 seconds waits for it and the page shows its list without it.
- With the 600 events of the demo it is a question of a few milliseconds. The table of D6 comes before 10,000.

## An event with 1,000 orders is cancelled

Run on 2026-12-25 on the laptop described in `phase-1.md`, which had other work to do as well, against the fake payment provider. The test is
the one of every day (`apps/api/test/chaos.e2e.test.ts`, 60 orders), with more of them:

`cd apps/api && CHAOS_ORDERS=1000 npx vitest run --project integration test/chaos -t "orders of a cancelled event"`

What happens in it: the event is cancelled twice at the same moment. The provider refuses the first 4 refunds for good and fails the 10 requests
after that. With 750 orders left the process is killed, and another one takes over. With 500 left the provider answers the next 250 requests with
503. At the end the organizer presses "Try the 4 refused ones again".

| Orders | From the first press to the last refund | Refunds for each payment, at the provider | Refused, and sent on the second try | Ledger of each order |
|---|---|---|---|---|
| 1,000 | 118 s | 1 | 4 of 4 | 0 on every account |
| 60 | 10 s | 1 | 4 of 4 | 0 on every account |

- **Ten orders a second hold up.** 1,000 orders take at least 100 s at that speed (D24). The restart, the outage and the second try together cost 18 s more.
- An outage costs the other orders nothing: each refund is tried again by itself while the next orders are taken back.
- **Not measured:** a real provider and its limits, and several large events that are cancelled at once.

## Short videos

Run on 2026-12-25 on the laptop described in `phase-1.md` (Apple M4 Pro, 12 cores, 24 GB), with the uncommitted code of step 13. `ffmpeg` 6.0 ran as the worker runs it: `nice -n 19`, two threads. The laptop was busy
with other work the whole time (a load of about 19 on 12 cores), so these are times for a bad day and not the best ones.

Each file is 60 seconds long, made by `ffmpeg` itself: a moving test picture with noise over it, which is harder to press together than a real evening, and a tone.

| What came in | Size | Time | Most memory | What came out | Still |
|---|---|---|---|---|---|
| 1080p, 30 a second, H.264 (most phones) | 132 MB | 14.9 s | 179 MB | 17.2 MB | 27 kB |
| 1080p, 60 a second, HEVC with HDR (a newer iPhone) | 152 MB | 41.3 s | 210 MB | 20.0 MB | 33 kB |
| 4K, 30 a second, HEVC | 200 MB | 125.1 s | 270 MB | 8.0 MB | 26 kB |

- **A minute of 1080p takes a quarter of a minute,** and the worst file that is let in takes two: more pictures than a minute of 4K has at 30 a second are refused before the first is drawn. So the limit of 10 minutes for one file is almost five times the worst here.
- **One worker makes about 240 videos of 1080p in an hour.** Videos wait longer than ten minutes, where D9 looks at a service again, once about 40 of them arrive together.
- **Memory** stays far below the limit of 1,000 MB.
- **Not measured:** the server that will run it, whose cores are slower than these. Measure it there again before the first organizer sends one. Nor the time of the upload, which depends on the phone's connection.

## Tickets in batches

Run on 2026-12-25 with [Phase 1's load tests](phase-1.md) and a batch in front of them. Postgres, Valkey, k6 and the API share the laptop, one API process, the production build, `fsync` on.

**Read these numbers with care.** Other builds and tests ran on the same laptop. Phase 1 had it to itself and held 600 holds/s at p99 16 ms. So this page compares runs that stood next to each other, and does not replace Phase 1's numbers.

| Test | Target | Result |
|---|---|---|
| Contention: 20,000 buyers, 1,000 at a time, 1,000 seats, the first 500 cheaper | Exactly 500 at the low price, exactly 1,000 in all | **Pass.** 500 and 1,000, no unexpected answer, in 12.9 s: 1,570 requests/s |
| The same without batches, 500 seats | Exactly 500 | **Pass.** 500, no unexpected answer, in 8.5 s: 2,304 requests/s |
| 250 holds/s with a batch of 25,000 tickets | p99 under 50 ms, as without | **Pass** once the laptop had calmed down: 13 and 14 ms |
| 250 holds/s with a batch of 500 tickets | p99 under 50 ms, as without | **Not shown.** Under 50 ms in four of eight rounds, from 12 ms to 1.9 s with what else ran on the laptop (both tables below) |
| 600 holds/s, the load of Phase 1 | p99 under 50 ms | **Not measured.** With other work on the machine it fails without batches too |

p99 of a hold at 250 holds/s, each given back at once. Three rounds of ten seconds each, one after the other, while the load average of the laptop went from 26 to 10:

| Batch | Round 1 | Round 2 | Round 3 | In Postgres, for one hold and its release (round 3) |
|---|---|---|---|---|
| None | 201 ms | 58 ms | 8 ms | 15 statements, 2.7 ms |
| 500 tickets | 1,890 ms | 87 ms | 26 ms | 19 statements, 4.1 ms |
| 25,000 tickets | 777 ms | 13 ms | 14 ms | 19 statements, 3.9 ms |

### When in a hold the batch is counted

500 tickets are counted in five rows. At 250 holds/s, each given back at once, each row is locked 100 times a second, and whoever comes second waits until the first has committed. So it was tried whether a hold should lock that
row first, or last, after everything else is written. Both versions ran by turns on one database, 250 holds/s for 10 seconds, 500 tickets, rows of 100 tickets in both, after one run each that does not count:

| p99 of a hold | Round 1 | 2 | 3 | 4 | 5 | Median |
|---|---|---|---|---|---|---|
| Counted first | 446 ms | 40 ms | 109 ms | 12 ms | 14 ms | **40 ms** |
| Counted last | 132 ms | 34 ms | 80 ms | 59 ms | 15 ms | 59 ms |
| Load average of the laptop | 38 and 30 | 28 and 25 | 21 and 19 | 16 and 13 | 12 and 10 | |

**There is no difference that stands out of the noise, so the batch is counted first,** which is simpler: the price is known before the hold is written, and nothing is written twice.
What this test does not have is a limit for each buyer, which is asked while the row is locked.

The test is harsher than a sale: it gives every ticket back at once, so the same 500 are fought over for the whole run. In a sale at 250 holds/s they are gone in two seconds.

**The next step, if a quiet machine of its own misses 50 ms:** fewer tickets for each row (`BATCH_BUCKET_SIZE`, 100 today). It costs groups, because all tickets of an order come out of one row.

### How to run

The API as in [Phase 1](phase-1.md#how-to-run), then:

```bash
BATCH=500 pnpm load:contention
BATCH=500 RATES=100,250,600 STEP_SECONDS=20 pnpm load:throughput
```

Without `BATCH` both are Phase 1's tests.
