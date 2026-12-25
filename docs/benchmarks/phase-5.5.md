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
