# Phase 3 benchmarks: live seat availability

Run on 2026-12-22 on the laptop described in `phase-1.md`, with the uncommitted Phase 3 code. API processes ran on the
host from the production build; Postgres and Valkey ran in Docker.

## Live viewers

`load/viewers.mjs` puts a 50,000-seat stadium on sale, opens the viewers, then holds one seat at a time (6 rounds) and
records how long each viewer waits for the change, measured from sending the hold request.

| Viewers | API processes | p50 | p99 | Slowest | Missed updates | Lost connections |
|---|---|---|---|---|---|---|
| 14,000 | 1 | 489 ms | 687 ms | 701 ms | 0 | 0 |
| 14,000 | 2 | 399 ms | 600 ms | 605 ms | 0 | 0 |

- **The one-second promise holds at 14,000 viewers per process.** About half of the wait is the 500 ms tick.
- One process held 14,000 viewers in about 200 MB of memory.
- **100,000 viewers on one event is an estimate, not a measurement:** 8 processes at 14,000 each. Processes do not talk
  to each other, and each adds only two or three small reads per 500 ms for an event. macOS gives one client address
  about 16,000 connections, so this laptop cannot open 100,000. The real run belongs on staging with Phase 8's.

## Seat map: 50,544 seats

`pnpm --filter @kataar/web test:speed` puts a stadium on sale (72 sections), then drags and zooms it in Chrome with real
mouse input for 6 s each, while about 6,000 seat changes arrive over the live connection. The processor is slowed 4 times
to stand in for a mid-range laptop. Graphics card: Apple M4 Pro, at double pixel density.

| Movement | Frames per second | p95 frame | p99 frame | Longest | Late frames | Most seats in one frame |
|---|---|---|---|---|---|---|
| Zooming in and out | 59.7 | 16.7 ms | 16.8 ms | 50.1 ms | 1 | all |
| Dragging | 60 | 16.8 ms | 16.8 ms | 16.8 ms | 0 | all |

- **60 fps holds with every seat in view.** The test counts what reaches the graphics card, so a still map cannot pass.
  The map really redrew in 94% of frames while dragging and 61% while zooming; the rest had no new input to draw.
- **Not measured:** a weaker graphics card. That needs a real mid-range laptop.

## Checkout, with tickets and the outbox added to every sale

Phase 2's result was 200 checkouts/s per process. On the day of this run the laptop had about 5 of its 12 cores busy with
other work (Spotlight, photo analysis, other projects' containers), and 200/s failed with p99 near one second. So the
committed Phase 2 code and the new code were run alternately, 20 s each at 100 checkouts/s, on separate databases:

| Run | Webhook p50 | Webhook p99 | Postgres time | API CPU |
|---|---|---|---|---|
| Phase 2 code | 10.6 ms | 89 ms | 6.5 s | 13.0 s |
| Phase 3 code | 14.3 ms | 114 ms | 8.1 s | 13.9 s |
| Phase 2 code | 14.8 ms | 82 ms | 7.7 s | 13.6 s |
| Phase 3 code | 8.8 ms | 36 ms | 7.2 s | 11.2 s |

The two versions differ by less than two runs of the same version do, so the failure at 200/s is the busy machine and not
a visible cost of the new code. **200/s has not been shown again for the Phase 3 code**; repeat it on a quiet machine.

## How to run

```bash
VIEWERS=14000 API_URLS=http://127.0.0.1:4100 node load/viewers.mjs
```

Needs the dev stack and a built API started with `RATE_LIMIT_PER_MINUTE=0`. The checkout test is in `phase-2.md`.
