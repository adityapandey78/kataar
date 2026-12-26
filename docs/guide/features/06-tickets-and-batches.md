# Tickets and batches

This chapter has two halves. The first is the **ticket**: what Asha shows at the door, and why a photo of it is worth nothing a minute later.
The second is the **batch**: tickets that go on sale in groups, one after the other, each at its own price. "Early bird" is the best known one.
They belong together, because what somebody paid in a batch is written on their ticket.

## What people see

**A ticket**

1. Asha has paid. Under "My tickets" she finds one ticket for each seat.
2. On the day she opens it. It shows a square code (a **QR code**), and under it "New code in 24 s". Every 30 seconds the code is another one.
3. In the queue at the door her phone loses its signal. The code goes on changing, because the phone has the next few minutes already.

**A batch**

1. Rang Bhavan plans a festival: "Early bird", ₹1,999, the first 500 tickets. After that "Regular", ₹2,799.
2. The page shows both prices from the beginning, so nobody is surprised.
3. When the 500 are gone, "Regular" opens by itself. Nobody has to press anything.
4. Asha had four early birds in mind and is a moment too late. She does not simply pay more. She is asked: "Early bird has just sold out. 4 tickets are ₹11,592.32 now, not ₹8,279.04." (Both with the booking fee.)

## The idea in one picture

```mermaid
flowchart TD
  H["Asha wants 4 tickets"] --> Q1{"Early bird: over?"}
  Q1 -->|no| B1{"4 left together?"}
  Q1 -->|"yes: time or sold out"| R[Regular]
  B1 -->|yes| T1["take them, ₹1,999 each"]
  B1 -->|no| R
  R --> S{"more than she has seen?"}
  S -->|yes| ASK["nothing is held, ask her"]
  S -->|no| T2["take them, ₹2,799 each"]
  T1 --> HOLD["the hold keeps this price"]
  T2 --> HOLD
  HOLD -->|paid| TICKET["4 tickets, with the price on each"]
  TICKET --> CODE["a new signed code every 30 seconds"]
```

## How it works, step by step

### 1. The ticket is born with the sale

A ticket is written in the **same transaction** that sells the seat. `issueTickets` in `apps/api/src/modules/tickets/services/issue-tickets.ts` gets the caller's transaction and writes one row for each seat and each standing place:

```ts
  const admissions = [...booking.seats, ...places].map((admission) => {
    const priceMinor = prices.get(admission.ticketTypeId);
    if (priceMinor === undefined) {
      throw new Error(`No price for ticket type ${admission.ticketTypeId}`);
    }
    return { orgId, eventId, bookingId, ownerId, issuedAt: soldAt, priceMinor, ...admission };
  });
  await tx.insert(tickets).values(admissions);
```

So "paid, but no ticket" cannot exist. The first plan was to make tickets a moment later, from a message in Kafka. That would have left a gap, and a repair job for the gap (`docs/decisions/phase-3.md`, D6).

The email comes later and by another way. If it is late, the ticket is already there.

### 2. The code: signed, and good for 30 seconds

What is in the QR code? From `apps/api/src/modules/tickets/domain/ticket-code.ts`, inside `signTicketCodes`:

```ts
  const firstStep = stepAt(now);
  return Array.from({ length: count }, (_, index) => {
    const step = firstStep + index;
    const payload = Buffer.alloc(PAYLOAD_BYTES);
    payload.writeUInt8(VERSION, 0);
    uuidBytes(ticket.ticketId).copy(payload, 1);
    uuidBytes(ticket.eventId).copy(payload, 17);
    payload.writeUInt32BE(step, 33);
    return {
      code: Buffer.concat([payload, sign(null, payload, privateKey)]).toString('base64url'),
      validFrom: new Date(step * TICKET_CODE_SECONDS * 1000),
      validUntil: new Date((step + 1) * TICKET_CODE_SECONDS * 1000),
    };
  });
```

| Bytes | What | Why |
|---|---|---|
| 1 | version | So that the format can change one day |
| 16 | ticket id | Which ticket |
| 16 | event id | A ticket for Friday does not open the door on Saturday |
| 4 | step: how many times 30 seconds since 1970 | This makes the code change |
| 64 | signature | This makes it impossible to invent one |

The **signature** is made with Ed25519. That is a method with two keys. The **private key** signs, and only our API has it. The **public key** checks, and it can be given to anybody, because one cannot sign with it.

That is the whole trick for the door: a scanner needs the public key and a clock, and **no internet**. Even if a scanner is stolen, nobody can make tickets with what is in it.

`verifyTicketCode` in the same file does the check. It says `forged` (the signature is wrong), `wrong_event`, or `stale` (too old or too new). One step more or less is allowed, because the clock of a phone or a scanner is never quite right.

### 3. The phone has five minutes in hand

`GET /v1/store/:store/tickets/:id/codes` gives ten codes at once: five minutes. The page asks again every minute, so there are always about four minutes left when the signal goes (`apps/web/src/modules/tickets/hooks/use-current-code.ts`).
It goes by the server's clock and not by the phone's: the answer brings `now`, and the page counts from that.

Only the owner of a ticket gets codes. For anybody else it is "not found". A cancelled ticket, or a ticket of a cancelled event, gets no codes any more.

### 4. Which batch sells now? Nobody has to switch it

No job opens or closes a batch. Whoever wants to know works it out from the clock and one column. From `packages/shared/src/helpers/batches.ts`:

```ts
export const isBatchOver = (batch: BatchTimes, now: Date): boolean =>
  batch.soldOut || isPast(batch.endsAt, now);

/** The batch of a ticket type that is on sale, or opens next: the first that is not over. ... */
export const currentBatch = <Batch extends BatchTimes>(
  batches: readonly Batch[],
  now: Date,
): Batch | undefined => batches.find((batch) => !isBatchOver(batch, now));
```

The API and the open page in the browser use this same function, and the search on Explore has the same rule in SQL. So they agree, and nothing can be late, not even by a second.

The rules, all in `apps/api/src/modules/catalog/domain/batches.ts`:

- A batch is over at its end, or when its tickets are gone. What it did not sell goes on to the next one.
- The next one opens at its own time, or as soon as the one before is over, whichever is later.
- The **last** batch has no number and no end. It sells the rest, at the price of the ticket type.
- A price never falls from one batch to the next. Whoever comes early never pays more than somebody who waits.
- There can be a pause between two batches. Then the page says when it goes on. With a waiting room there is a new draw for that opening.

### 5. Taking tickets from a batch

500 early birds are counted like standing places ([chapter 3](03-holding-seats.md)): in **buckets**, one row for 100 tickets, so that not all buyers queue for one row. From `apps/api/src/modules/inventory/repositories/batch-buckets.ts`:

```ts
    const { rows } = await tx.execute<{ id: string; free: number }>(sql`
      update batch_buckets set held = held + ${quantity}
      where id = (
        select id from batch_buckets where batch_id = ${batchId} and ${FREE} >= ${quantity}
        order by ${choice === BUCKET_CHOICE.UNUSED ? sql`random()` : sql`id`} limit 1 for update ${choice === BUCKET_CHOICE.UNUSED ? sql`skip locked` : sql``}
      )
      returning id, ${FREE} as free`);
```

It first tries a bucket that nobody is using. If there is none, it **waits** for one. That is different from seats, and there is a reason: a seat that somebody is taking is gone, but a bucket that somebody is using may well have tickets left.

All tickets of one kind in one order come from **one** batch at **one** price. If Asha wants four and no bucket has four left, all four come from the next batch, if that is open. `takeFromBatches` in
`apps/api/src/modules/inventory/services/take-from-batches.ts` goes through the batches in order and remembers why it passed one over: ended, sold out, or too few left.

### 6. "It costs more than you have seen"

The page sends the total that Asha saw as `expectedTotalMinor`. From `apps/api/src/modules/inventory/domain/batches.ts`:

```ts
  if (expectedTotalMinor === undefined || change.totalMinor <= expectedTotalMinor) {
    return;
  }
  throw new ConflictError(
    HOLD_ERROR.PRICE_CHANGED,
    'These tickets cost more now than when you looked. Nothing is held yet. See the new total, then choose again.',
    { ...change },
  );
```

It is compared **twice**. First with what the tickets cost at best, before anything is locked: an order that cannot be right costs nearly nothing. Then with what was really taken. When it is cheaper than she saw, it simply goes on.

### 7. The price stays, and then stands on the ticket

The hold writes down which batch each kind of ticket came from and what it costs (`hold_batches`). From then on nothing can change it, even if the batch ends while she is paying.

When she pays, that price goes onto the ticket (`tickets.price_minor`). Why, if one could look it up? Because after the first change of a price nobody can say any more what a certain ticket cost. This had to be there **before** the first
price could change (`docs/decisions/phase-5.5.md`, D4).

What if tickets come back?

| | Goes back to its batch? |
|---|---|
| A hold ran out or was let go | **Yes.** Those early birds were never sold |
| An order was refunded | **No.** The seat goes on sale at today's price. Otherwise somebody late would pay less than those who came in time |

### 8. How many may one person have?

Three limits, all in `apps/api/src/modules/inventory/domain/buyer-limits.ts` and the settings of the event:

- **In one order:** 10, unless the organizer chooses another number from 1 to 50.
- **For one person and event:** the organizer's form suggests 10. The API has no such limit unless it is asked for.
- **Ten holds without paying,** and the next one is refused for a while.

The second one is **counted and not stored**. Each hold adds up what this buyer has bought and not given back. So a refund gives the allowance back by itself, and there is no counter that could be wrong. It is counted twice in the same
transaction: before a seat is locked, and again after the hold is written, when the buyer's other requests are kept out. With only the first one, two requests at once would both pass.

## The data

| Table | Columns that matter | Why |
|---|---|---|
| `tickets` | `booking_id`, `owner_id`, `seat_id`, `price_minor`, `cancelled_at` | One for each person who may come in. No owner for a sale at the box office |
| `ticket_batches` | `position`, `name`, `price_minor`, `opens_at`, `ends_at`, `quantity`, `full_at` | The list of batches of one ticket type. `full_at` is set when the last ticket is taken, and empty again when a hold gives one back |
| `batch_buckets` | `batch_id`, `capacity`, `held`, `sold` | Counts the tickets of a batch that has a number |
| `hold_batches` | `hold_id`, `batch_id`, `bucket_id`, `held_until`, `quantity`, `price_minor` | What one hold took from which batch, at which price |

The code itself is **not** in any table. It is worked out when somebody asks. An event without batches has no rows in the last three.

The database refuses by itself: more held and sold than a bucket has, two valid tickets for one seat, a price below zero.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| Asha sends a friend a photo of her code | It is `stale` after a minute at most: its own 30 seconds, and the 30 that a scanner allows on top | `apps/api/src/modules/tickets/domain/ticket-code.ts` |
| Somebody makes a code of their own | The signature is wrong: `forged` | same file |
| No signal at the door | The phone has up to five minutes of codes. A scanner would need no internet | `apps/web/src/modules/tickets/hooks/use-current-code.ts` |
| The phone's clock is wrong | The page counts from the server's time | same file |
| The order was refunded | Its tickets are cancelled in that transaction, and no codes are made any more. Up to five minutes of old codes may still be on the phone, so a scanner needs a list of cancelled tickets | `cancelTickets` in `apps/api/src/modules/tickets/services/issue-tickets.ts` |
| 300 people want 50 early birds at once | Exactly 50 get that price, which is one of our tests | `apps/api/test/batches.e2e.test.ts` |
| All early birds are in holds, and some of those ran out | They are taken back first, and the hold is tried again, at most twice. Only then does it cost more | `canRetryAfterReclaiming` in `apps/api/src/modules/inventory/services/holds.service.ts` |
| Too few are left in this batch, and the next one is not open yet | `409 hold.too_few_in_batch` with the number that is left | `apps/api/src/modules/inventory/domain/batches.ts` |
| The organizer changes a batch while people buy | What buyers know stays: name, price and opening of an open batch. Its number and its end can change, never below what is taken | `findChangeableParts` in the same file |
| A person has reached their limit | `409 hold.person_limit`, with how many are left for them | `apps/api/src/modules/inventory/domain/buyer-limits.ts` |

**Measured** on a busy laptop on 25 December 2026 ([numbers](../../benchmarks/phase-5.5.md#tickets-in-batches)): 20,000 buyers fight for 1,000 seats, the first 500 of them cheaper. Exactly 500 were sold at the low price and exactly 1,000 in all.
A hold in a batch makes 19 statements in the database instead of 15 (with its release). Whether a small batch stays under 50 ms at 250 holds a second was **not** shown on that laptop.

## Why this way, and not the popular other way

Reasons: `docs/decisions/phase-3.md` (D6, D7) for tickets, `docs/decisions/phase-5.5.md` (D2 to D4) for batches, `docs/decisions/phase-5.md` (D26) for limits. Where nothing is written down, the table says so.

| Other way | What is good about it | Why not here | When we would |
|---|---|---|---|
| **A fixed QR code** | Works on paper and in an email. Every old scanner can read it | One screenshot can be sold ten times, and nobody knows which one is real | For small events where nobody resells, or tickets on paper |
| **A random code that the scanner looks up in the database** | Very simple, and "already used" is known at once | The door depends on the internet, just where thousands of phones fill the network. (We wrote down that scanners must work offline. We did not write down this alternative) | Together with ours: a scanner that is online can also ask whether a ticket was used |
| **A changing code from a shared secret** (TOTP, as in apps for signing in) | Changes too, and is short | Every scanner would hold the secret, and with that secret one can make tickets | If we trusted every scanner like our own server |
| **Tickets made later from Kafka** | The sale is a little faster | A time in which somebody has paid and has no ticket | Never |
| **One price column that a timer changes** | One column, easy to understand | A timer can be late or run twice, and then somebody pays the wrong price. Nobody can see what comes next, and it cannot count "the first 500". (We did not write down a reason about this one. For batches we wrote: "No job opens or closes anything, so none can be late") | Never |
| **A ticket type of its own for each batch** | No new idea needed | Each seat has one ticket type. The whole seat map would need new prices in the middle of a sale | When the tickets really differ, such as seated and standing |
| **The list of batches as JSON in one column** | No new tables | The database cannot guard a number inside it | For data that nobody counts |
| **A table that counts tickets for each person** | Quick to read | One more row to lock on each hold, and one more thing to put right after a refund | If counting ever got slow |

## Limits today

- **There is no scanner.** The check is written and tested, but no part of Kataar uses it at a door, and the public key is not published. One of the two has to exist before the first real event (step 26 of `docs/decisions/phase-8.md`).
- **A code says "real and fresh", and not "unused".** For that a scanner must remember who has come in.
- **Somebody can still share their screen live,** or, with some skill, pass on the five minutes of codes that their browser has. A changing code stops a picture that is sold days before.
- **A ticket cannot be given to a friend or sold again on Kataar.** That was planned, and the owner has put it aside.
- **A new signing key** needs care: scanners must have the new public key first.
- **The price on a ticket may still be empty** for tickets made before the column existed (25 December 2026). A comment in `apps/api/src/common/db/schema/tickets.ts` says that the next release fills it in and then forbids empty ones.
- **A limit counts accounts, not people.** Whoever makes a second account has a second allowance. The bot check makes that cost something.
- **A group can miss a batch** whose last four tickets are in two buckets.
- **"My tickets" shows the latest 200** of one store.

## Questions you may be asked

**1. How do you stop people from sharing a screenshot of a ticket?**
The code changes every 30 seconds, and the time is part of what is signed. A screenshot is too old after a minute at most. It does not stop somebody who shows their screen in a video call, but it stops selling one picture ten times.

**2. How can a scanner check a ticket without internet?**
Each code carries a signature. The scanner has the public key, which can check signatures and cannot make them. So it needs the key, the event and a clock. What it cannot know without a network is whether another scanner has let the same ticket in.
We have the code for this check, but no scanner yet.

**3. Why Ed25519 and not a shared secret?**
With a shared secret, whoever can check can also make tickets. Then every scanner at every door is a danger. With two keys the private one stays on our server. The signature is also small, 64 bytes, so the QR code stays easy to read.

**4. What is an early bird, technically?**
A row with a name, a price, an optional time and an optional number, in a list with an order. There is no job that switches it. Everybody who asks works out the first one that is not over. The number is counted in small rows, so that many can buy
at the same time.

**5. The last early bird is sold while I look at the page. What do I pay?**
Never more than you have seen without being asked. The page sends the total that you saw. If the real one is higher, nothing is held, and you get the new total and the reason. Then you decide.

**6. Why does a refunded early bird not go back to the early birds?**
Because then somebody who comes late could buy at the early price, after others have already paid more. The seat goes back on sale at the price of now. A hold that ran out is different: that ticket was never sold, so it goes back.

**7. Why is the price on the ticket? You could join the tables.**
As long as a type has one price for ever, yes. With batches the same type has several prices. The ticket is the proof of what somebody paid, so the fact is written down when it happens. That is also the cheapest moment to do it.

**8. How do you limit tickets per person when somebody sends many requests at once?**
I count inside the transaction, twice. The second time is after the hold is written. A unique index allows one live hold for each buyer and event, so from then on their other requests have to fail. A test sends many at once and checks that the
limit holds.

## Read the code in this order

1. `apps/api/src/modules/tickets/domain/ticket-code.ts`: the format of a code, signing and checking, in 90 lines.
2. `apps/api/src/modules/tickets/services/issue-tickets.ts`: how tickets are written and cancelled inside the caller's transaction.
3. `apps/api/src/modules/tickets/services/tickets.service.ts`: "My tickets", and who gets codes.
4. `packages/shared/src/helpers/batches.ts`: which batch sells now. Under 30 lines that the API and the page share.
5. `apps/api/src/modules/catalog/domain/batches.ts`: which lists of batches are allowed.
6. `apps/api/src/modules/inventory/services/take-from-batches.ts`: taking tickets from the right one.
7. `apps/api/src/modules/inventory/repositories/batch-buckets.ts`: counting, and the order of the locks.
8. `apps/api/src/modules/inventory/domain/buyer-limits.ts`: what one person may do.
9. `apps/api/test/batches.property.test.ts`: random holds, payments and refunds against a real Postgres.
