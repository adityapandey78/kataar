# Phase 5.5 benchmarks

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
