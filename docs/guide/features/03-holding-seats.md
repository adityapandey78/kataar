# Holding seats

A **hold** is a short promise: these seats are yours for eight minutes, while you pay. Everybody who buys needs one, and everything else in Kataar leans on it.
This chapter shows how one seat goes to exactly one person when a thousand people press at the same moment.

## What people see

1. Asha opens the page of a play at Rang Bhavan and picks seat B12 and seat B13 on the seat map. She needs no account for that.
2. She presses "Hold tickets". If she is not signed in, she signs in now.
3. She has the seats. A clock counts down from 8 minutes, and the price will not change any more.
4. She pays, and the seats are sold. Or she lets them go, or closes the page, and after 8 minutes anybody can take them.
5. Somebody else who pressed on B12 a blink later reads: "Someone just took a seat you picked. Choose another."

Nobody waits in the dark. The answer is yes or no, and it comes at once.

## The idea in one picture

Asha wants B12 and B13. Ravi wants B13 and B14. Both press at the same moment.

```mermaid
sequenceDiagram
  participant A as Asha
  participant DB as Postgres
  participant R as Ravi
  A->>DB: lock B12 and B13, skip what is locked
  DB-->>A: B12 and B13, both free
  R->>DB: lock B13 and B14, skip what is locked
  DB-->>R: only B14
  Note over R: B13 is missing, so it is taken
  R->>DB: undo everything
  DB-->>R: B14 is free again
  A->>DB: write the hold, mark both seats held, commit
  Note over A: 8 minutes to pay
```

Two rules are in this picture. A seat that somebody else is taking right now **counts as taken**, so nobody waits. And an order gets **all of its seats or none**, so Ravi does not end up with half of what he wanted.

## How it works, step by step

### 1. The request comes in

`POST /v1/store/:store/events/:eventId/holds` lands in `apps/api/src/modules/store/controllers/store.controller.ts`, which calls `HoldsService.place` in `apps/api/src/modules/inventory/services/holds.service.ts`.
It holds a list of seat ids, a list of standing sections with a number of places, or both.

First the cheap questions are asked, before Postgres is touched. Does the buyer bring a signed note from the waiting room? If not, has their browser passed the bot check?
Those have their own chapters: [the waiting room](08-waiting-room.md) and [bots and limits](09-bots-and-limits.md).

### 2. One transaction does the rest

A **transaction** is a group of changes that all happen or none. The whole hold is one transaction, and it is written in one function: `placeHold` in `apps/api/src/modules/inventory/services/place-hold.ts`.

In pseudocode:

```
begin transaction for this organization
  read the event: is it on sale?
  sort the seat ids, and check the size of the order
  may this buyer buy now?       open, let in, no other live hold, within their limits
  lock the free seats           a missing one means: taken, stop
  find the prices of standing places
  take tickets from a batch     early bird and so on, see chapter 6
  is the total what they saw?   if it is higher: stop and ask
  write the hold
  check the buyer's limits again
  mark the seats as held
  take the standing places
commit
```

If any step says no, Postgres undoes everything before it. No code has to clean up.

### 3. The query that takes the seats

This is the heart of Kataar. From `apps/api/src/modules/inventory/repositories/available-inventory.ts`:

```ts
  const lockedSeats = await tx
    .select({
      seatId: eventSeats.seatId,
      seatIndex: eventSeats.seatIndex,
      status: eventSeats.status,
      holdExpiresAt: eventSeats.holdExpiresAt,
      // ...
    })
    .from(eventSeats)
    .innerJoin(ticketTypes, eq(ticketTypes.id, eventSeats.ticketTypeId))
    .where(and(eq(eventSeats.eventId, eventId), inArray(eventSeats.seatId, seatIds)))
    .orderBy(eventSeats.seatId)
    // Lock only the seat rows: every buyer reads the same ticket type rows.
    .for('update', { of: eventSeats, skipLocked: true });
```

The same as SQL, shortened by hand for reading:

```sql
SELECT s.seat_id, s.status, s.hold_expires_at, t.price_minor
FROM event_seats s JOIN ticket_types t ON t.id = s.ticket_type_id
WHERE s.event_id = $1 AND s.seat_id IN ($2, $3)
ORDER BY s.seat_id
FOR UPDATE OF s SKIP LOCKED;
```

Word by word:

- **`FOR UPDATE`** locks each row that it returns. Until this transaction ends, nobody else can change that row or lock it.
- **`OF s`** locks the seats only. Without it the row of the ticket type would be locked too, and all buyers of that type would queue for one row.
- **`SKIP LOCKED`** leaves out rows that somebody else has locked, instead of waiting for them. This is what makes a rush fast.
- **`ORDER BY seat_id`** locks in the same order for everybody. Two transactions that lock the same rows in opposite orders can wait for each other for ever, which is called a **deadlock**.
  With `SKIP LOCKED` nobody waits for a seat, so the order is a second safety for code that may come later.

The answer has fewer rows than we asked for when somebody else is busy with one. So the code compares:

```ts
  const taken = [
    ...lockedByOthers,
    ...lockedSeats.filter((seat) => !isSeatFree(seat, now)).map((seat) => seat.seatId),
  ];
  if (taken.length > 0) {
    throw new ConflictError(
      HOLD_ERROR.SEATS_UNAVAILABLE,
      'Someone just took a seat you picked. Choose another.',
      { seatIds: taken.toSorted() },
    );
  }
```

`lockedByOthers` are the ids that did not come back. The other half looks at the seats we did lock: one may be sold or held since yesterday. The answer is `409 hold.seats_unavailable` with the ids, so the page can mark
exactly those seats. A seat id that does not exist in this event is found with one more query and answered with `422 hold.unknown_seat`, because trying again would not help.

**Why the state is read after the lock.** If we first read "B12 is free" and then lock it, somebody can take it in between. Here the reading and the locking are one step: Postgres locks the row and gives us its newest version.

### 4. Expiry without a cleaning job

Many systems have a job that looks for old holds every minute and frees them. If it is late or has crashed, seats stay blocked. Kataar does not need one. A held seat whose time is over **is** free, by definition.
From `apps/api/src/modules/inventory/domain/hold-lifecycle.ts`:

```ts
  switch (seat.status) {
    case SEAT_STATUS.AVAILABLE:
      return true;
    case SEAT_STATUS.HELD:
      return seat.holdExpiresAt !== null && seat.holdExpiresAt <= now;
    case SEAT_STATUS.SOLD:
      return false;
  }
```

The next buyer simply writes their hold over the old one. The old hold still says "active" in its own row, and that does no harm, because it no longer owns the seat.

Old holds are tidied up when it is useful, never because it must happen. `reclaimExpiredHolds` runs when a standing section looks sold out, when a batch looks full, and when a buyer's own old hold is in their way.
While somebody watches the seat map of an event, it also runs every 5 seconds (`apps/api/src/modules/realtime/services/live-availability.service.ts`).

### 5. Standing places: many small counters

A standing floor has no seats, only a number: 5,000 places. One counter in one row would be correct and slow, because every buyer would queue for that row. So the number is split into **buckets**, one row for about
250 places each, and never more than 64 rows. 5,000 places are 20 buckets.

- **Fast way:** pick one random bucket that has room for the whole order and that nobody is using at this moment (`SKIP LOCKED` again), and add to `held`.
- **Slow way,** when no such bucket is found, usually near the end: lock all buckets of the section in id order, this time waiting, and put the order together from what is left.
- **Nothing left:** take back holds that ran out, up to 100 at a time, and try again, at most twice. Then the answer is `409 hold.sold_out`.

From `apps/api/src/modules/inventory/repositories/available-inventory.ts`, the fast way:

```ts
    .where(
      and(
        eq(gaBuckets.eventId, eventId),
        eq(gaBuckets.sectionId, line.sectionId),
        sql`${gaBuckets.capacity} - ${gaBuckets.held} - ${gaBuckets.sold} >= ${line.quantity}`,
      ),
    )
    .orderBy(sql`random()`)
    .limit(1)
    .for('update', { skipLocked: true });
```

Everybody takes sections in id order. That was once a fault: until 25 December 2026 they were taken in the order the buyer named them, and in a test 72 of 80 buyers who named the same two sections in opposite order were told to try again.

### 6. One live hold for each buyer

Without a rule, one person could open twenty tabs and hold 200 seats. The rule is a **partial unique index**, an index that allows each value once and looks only at some of the rows. From `apps/api/src/common/db/schema/inventory.ts`:

```ts
    uniqueIndex('holds_buyer_active_unique')
      .on(table.eventId, table.buyerId)
      .where(sql`${table.status} = 'active' and ${table.buyerId} is not null`),
```

Two requests of the same buyer at the same moment cannot both pass it, whatever the code does. The second one gets `409 hold.already_active` with the id of the first hold, so the page can lead there.

This index has a second use. Before a hold is written, `placeHold` counts what the buyer has bought already. After it is written, it counts **again**. From that moment the index keeps the buyer's other requests out, so nothing
can slip in between the count and the hold.

### 7. The price is fixed

The hold stores `total_minor` (the organizer's prices), `booking_fee_minor` (Kataar's fee for the buyer) and the currency, all as whole paise. Later changes of a price do not touch it. The page may also send `expectedTotalMinor`,
the total Asha saw. When the real one is higher, nothing is held, and she is asked first (`409 hold.price_changed`).

### 8. From held to sold

When the payment has arrived, `confirmInTransaction` in `apps/api/src/modules/inventory/services/bookings.service.ts` turns the hold into a **booking**. It does not trust the hold. It has to **prove** that every seat still belongs to it:

```ts
  const soldSeats = await tx
    .update(eventSeats)
    .set({ status: SEAT_STATUS.SOLD, bookingId: id, holdId: null, holdExpiresAt: null })
    .where(seatsStillHeldBy(eventId, [{ id: holdId, seatIds }]))
    .returning({
      // ...
    });
  // An API instance whose clock runs ahead may already have given an expired seat of this hold to a new buyer.
  if (soldSeats.length !== seatIds.length) {
    throw new ConflictError(
      HOLD_ERROR.EXPIRED,
      'Time ran out, and these tickets went back on sale.',
    );
  }
```

`seatsStillHeldBy` asks for the seats in the hold's list that still carry this hold's id. Two servers never have exactly the same time. If one runs ahead, it can think that Asha's hold is over and give B12 to Ravi, while
another still lets Asha confirm. Then the count is one short, and Asha's sale is undone. B12 has one owner, whatever the clocks say.

## The data

```mermaid
stateDiagram-v2
  [*] --> available: event goes on sale
  available --> held: hold placed
  held --> available: let go or time ran out
  held --> held: ran out, and somebody new took it
  held --> sold: hold confirmed
  sold --> available: order refunded or cancelled
```

| Table | Columns that matter | Why |
|---|---|---|
| `event_seats` | `event_id`, `seat_id`, `status`, `hold_id`, `hold_expires_at`, `booking_id` | One row for each seat of each event. The only place that says who has a seat |
| `ga_buckets` | `capacity`, `held`, `sold` | The counters of standing places ("GA" is short for general admission) |
| `holds` | `buyer_id`, `status`, `seat_ids`, `total_minor`, `booking_fee_minor`, `checkout_id`, `expires_at` | The promise. `buyer_id` is empty for a sale at the box office |
| `hold_ga_items` | `hold_id`, `bucket_id`, `quantity` | Which bucket the places came from, so they go back to the right one |
| `bookings` | `hold_id` (unique), `total_minor`, `cancelled_at` | The sale. One hold can become one booking only |

**The second guard: check constraints.** A **check constraint** is a rule that Postgres tests on every write. If our code had a fault, the database would still refuse. All in `apps/api/src/common/db/schema/inventory.ts` and `apps/api/src/common/db/schema/tickets.ts`:

| Rule | In words |
|---|---|
| `event_seats_held_has_hold` | A seat is held exactly when it names a hold and an end |
| `event_seats_sold_has_booking` | A seat is sold exactly when it names a booking. There is one column for it, so there cannot be two |
| `ga_buckets_counts_valid` | `held` and `sold` are never below 0, and together never above `capacity` |
| `tickets_valid_seat_unique` | One valid ticket for each seat of an event |

**Only one index on `event_seats`,** its primary key. A second one looked useful and made things worse in two ways: right after an event was published, Postgres chose it and read all 50,000 seats for each hold (15 ms instead of 0.2 ms).
And every change of an indexed column makes Postgres write the index too. So a hold remembers its seats in `seat_ids`, and nobody has to search for them.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| A thousand people press on B12 at once | One gets it. The others get `409 hold.seats_unavailable` at once | `apps/api/src/modules/inventory/repositories/available-inventory.ts` |
| The process dies in the middle of a hold | The transaction was never committed, so nothing happened. The seats are free | Postgres |
| The hold was written, and the answer got lost | Asha presses again and gets `409 hold.already_active` with the id of her hold. Software that sends an `Idempotency-Key` gets the first answer again | `explainRefusal` in `apps/api/src/modules/inventory/services/holds.service.ts` |
| She closes the page | After 8 minutes the seats are free. No job has to run | `isSeatFree` in `apps/api/src/modules/inventory/domain/hold-lifecycle.ts` |
| Two servers have different clocks | The confirm counts the seats it still owns. One is missing, so the sale is undone | `sellSeats` in `apps/api/src/modules/inventory/services/bookings.service.ts` |
| Two transactions block each other after all | Postgres ends one of them. The answer is `409 busy.retry`, nothing was changed, and the same request can be sent again | `apps/api/src/common/db/tenant-db.service.ts` |
| Somebody lets go while the payment is open | Refused with `409 hold.checkout_in_progress` until the time is over, because the money may be on its way | `assertNoOpenPayment` in `apps/api/src/modules/inventory/domain/hold-lifecycle.ts` |
| Valkey, which feeds the live seat map, does not answer | The hold does not wait for it. The map is rebuilt from Postgres every 5 seconds while somebody watches | `apps/api/src/modules/inventory/services/live-seats.ts` |
| Somebody holds the same seats again and again without paying | After ten unpaid holds the next one is refused (`409 hold.too_many_unpaid`) | `apps/api/src/modules/inventory/domain/buyer-limits.ts` |
| Our own code has a fault and tries to sell a seat twice | A check constraint refuses the write, and the whole transaction is undone | `apps/api/src/common/db/schema/inventory.ts` |

**How fast is it?** All measured on 17 December 2026 on one laptop with 12 cores, where the load test, the API and Postgres shared the machine ([all numbers](../../benchmarks/phase-1.md)). "p99" is the time that 99 of 100 requests stay under.

| Test | Result |
|---|---|
| 20,000 buyers, 1,000 at a time, fight for 500 seats | Exactly 500 bookings, no unexpected answer, 8.4 seconds |
| 600 holds a second, one API process, stadium with 50,000 seats | p99 16.2 ms |
| 800 holds a second, two API processes | p99 48.5 ms |
| Goal: 5,000 holds a second for one event | Not measured. Estimate: about 9 API processes and 14 cores for Postgres |

## Why this way, and not the popular other way

The first four are weighed in `docs/decisions/phase-1.md` (D5 and D7). For the others **we did not write down a reason**, so the table says what the code gains.

| Other way | What is good about it | Why not here | When we would |
|---|---|---|---|
| **`FOR UPDATE` that waits** | Simple. Nobody hears "taken" about a seat that comes free a moment later | In a rush a thousand transactions queue for one row, and each keeps a database connection, only to hear "taken" | For things few people want at once. We do it for the last standing places |
| **`NOWAIT`** | Does not wait either | It fails with an error in the middle of the statement, and does not say which seats were the problem | Hardly ever: `SKIP LOCKED` tells us more |
| **One `UPDATE ... WHERE status = 'available'`** | One statement, no lock to think about | Right for one seat. Several seats, all or nothing, need the same locks in the end | If an order could only have one seat |
| **Counters in Valkey** for standing places | Very fast | Then Postgres is no longer the truth, and its check constraint protects nothing | If Postgres could not keep up. It is not the limit today: the API's CPU is |
| **A lock in Redis (Redlock)** | Known by many, and works over several databases | The lock and the seat would live in two systems. A lock can run out while its owner still works, so the database needs its own check anyway. Here the lock is on the row itself and ends with the transaction | If the seats were in a system that has no locks |
| **Optimistic locking:** a version number on each row, `UPDATE ... WHERE version = 7` | No locks. Very good when people rarely meet | At a sale they always meet. Almost everybody would do all of the work and lose at the end | For two people who edit one form. We do that for an event's settings, with a version sent by the form |
| **Serializable transactions** (Postgres finds every conflict itself) | Nobody has to think about locks | Under a rush many transactions fail at the end and must run again, which adds work at the worst moment | For rules over many rows that no lock or constraint can express |
| **One queue with a single writer** (each event's orders are handled one by one) | No conflict can happen, and it is easy to reason about | Every buyer waits for everybody before them, also those who want other seats. The queue is one more thing that can fail, and the answer comes later | If one event were so hot that even different seats blocked each other |
| **`SELECT`, then `UPDATE`** without a lock | It is what one writes first | It is wrong. Two people both read "free", and both write. It passes every test with one user | Never |

## Limits today

- **5,000 holds a second for one event is an estimate.** It will be measured on real servers in Phase 8.
- **The API builds its SQL anew for each request,** which is about 40% of its busy time. A comment in `holds.service.ts` says what comes next: write those few statements by hand when the API's CPU is the limit.
- **"Taken" can be a little wrong.** Ravi hears "taken" for B13 even if Asha's hold fails a moment later. That is rare, and he can press again.
- **Old holds stay "active" in their table** until something takes them back. They block nothing.
- **A group's order for one section can get a slightly shorter hold** when it had to wait for the last buckets, because the clock is read before the wait. It is never longer.
- **One database for one event.** Every table carries `event_id`, so a very large event could move to a database of its own later. That is not built.

## Questions you may be asked

**1. How do you make sure that a seat is not sold twice?**
Each seat of an event is one row. To take it, a transaction locks that row, checks that it is free, and writes the hold, all in one step. Nobody else can change the row meanwhile. And if my code were wrong, the database has check
constraints and only one column for the booking, so a second sale cannot even be written down.

**2. What does `SKIP LOCKED` do, and why did you choose it?**
It leaves out rows that another transaction has locked, instead of waiting. At a big sale a thousand people want the same row. If they waited, each would keep a database connection for nothing, and the site would run out of them.
So we say "taken" at once. The price is that this answer is sometimes a moment too early.

**3. What happens to a hold when the buyer goes away?**
Nothing has to happen. The seat has an end time, and every question "is it free?" compares it with the clock. The next buyer writes over it. So a cleaning job can be late or dead, and no seat is blocked.

**4. Why do you lock in the order of the ids?**
If I lock seat 1 and then 2, and you lock 2 and then 1, we can wait for each other for ever. When everybody uses the same order, that cannot happen. We learned it again with standing sections: in a test, 72 of 80 buyers had to try again
until we sorted those too.

**5. A standing floor has 5,000 places and one counter. What is the problem?**
Each buyer has to lock that one row, so they all go one after the other. We split the number into rows of about 250 places and pick one at random. Then buyers spread out. Only at the very end, when no row has enough left, we lock all of them.

**6. Two servers have clocks that differ by a few seconds. Can both sell the seat?**
One can think that a hold is over and give the seat away, while the other still lets the first buyer confirm. So the confirm never trusts the time alone. It updates only seats that still carry its own hold id and counts them. If one is missing,
the whole sale is undone. There is a test that moves the clock to show it.

**7. Why not use Redis for the locks? Everybody does.**
Because then two systems have to agree. A Redis lock can end while its owner is still working, for example during a long pause, and then two people believe they have it. The database would need its own check in any case, so the Redis lock
would only save work. Our numbers say that Postgres is not the limit yet.

**8. How would you go from 600 to 5,000 holds a second?**
First more API processes, because the CPU of the API is the limit and the processes share nothing. Then statements written by hand for the hold, since building SQL is about 40% of the busy time. After that Postgres needs about 14 cores, by our estimate.
And the waiting room in front lets in only as many people as holds can be answered quickly.

## Read the code in this order

1. `apps/api/src/common/db/schema/inventory.ts`: the tables and their constraints. Everything else serves these.
2. `apps/api/src/modules/inventory/services/place-hold.ts`: the one transaction, from top to bottom.
3. `apps/api/src/modules/inventory/repositories/available-inventory.ts`: the locks, for seats and for standing places.
4. `apps/api/src/modules/inventory/domain/hold-lifecycle.ts`: what is allowed in which state, as plain functions.
5. `apps/api/src/modules/inventory/services/holds.service.ts`: trying again, letting go, and taking back what ran out.
6. `apps/api/src/modules/inventory/services/bookings.service.ts`: from held to sold, and back.
7. `apps/api/test/inventory-concurrency.test.ts`: 60 buyers for one pair of seats, 400 for 300 places, 20 confirms at once.
8. `docs/decisions/phase-1.md`: the reasons, with every alternative.
