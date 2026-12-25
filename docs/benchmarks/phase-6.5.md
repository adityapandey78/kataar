# Phase 6.5 benchmarks: counting free places

Measured 2026-12-25 on a MacBook, Postgres 19 in Docker (`postgres:19-alpine`, its default settings), as the application's role with row-level security.

## One count of a large event

**Question:** "Tell me if tickets come back" has the worker count the free places of every sold out event that somebody waits for. How long does that take when the event is large, and how often may it look?

**Setup:** one event with 50,000 places, all sold by 25,000 orders for two, half of them seats and half standing places. Beside them 200,000 old holds that ran out or were let go. `load/count-places.sql` builds it.
12 counts in a row, twice.

| Round | Median | Slowest |
|---|---|---|
| 1 | 146 ms | 157 ms |
| 2 | 150 ms | 166 ms |

**Where the time goes:** all 225,000 holds of the event are read, and for each of the 25,000 that count, its standing places are looked up.

**Other ways to count,** on the same data:

| Way | Time |
|---|---|
| Joining the standing places instead of looking them up | 180 to 185 ms |
| Starting from the orders, and joining their holds | 65 ms |
| Counting the sold seats (19 ms), the sold standing places (0.5 ms) and the live holds (0.6 ms) | about 20 ms |

**What follows from it:**

- One such count is above the 50 ms we would like. Every 10 seconds is still right for up to seven such events: a look then takes about a second, a tenth of the time.
- With more, the worker waits nine times as long as its last look took. 60 dates of a stadium take 9 s, and are looked at every 90 s.
- Counting seats is seven times as fast here, and slower for an event that is hardly sold, because it reads every seat. Explore counts such events all day with the same query. So it stays, until many large events are waited for at once.
- Whoever presses "Tell me" causes such a count too. Everybody who presses at the same moment shares one.

**Not measured:** a computer under load, a database that is larger than its memory, several large events at once. The numbers for 60 dates are worked out from one.
