# Everyday tools

This chapter collects the smaller tools that people use between the big moments. Buyers save an event, ask to hear when tickets come back, and put the date in their calendar.
Organizers copy an event, look up an order, download a list, read a report, and sell at the door.

A few words first:

- **Hold:** places that are kept for one person for some minutes, before they are paid. See [Holding seats](03-holding-seats.md).
- **Order:** a hold that was sold, or that took money. Its id is the id of the hold.
- **Till:** the drawer with the money at the door, and the sum that should be in it.
- **Worker:** our second process. It does the work that nobody waits for in the browser.

## What people see

**Asha wants to go, but not now.**
1. She presses the heart on an event. It stands under "My tickets", on every device where she is signed in.
2. Another event is sold out. She presses "Tell me if tickets come back". Later a mail comes: "Tickets are back". It says honestly that nothing is held for her.
3. After buying, she presses "Add to calendar". Her phone opens its calendar with the name, the time and the address filled in.

**Ravi sells at the door of Rang Bhavan.**
1. He chooses the event and "1 ticket", and presses "Hold". The place is safe now.
2. Asha's neighbour gives him ₹500 in cash. He presses "Sell", and prints a ticket if they want one.
3. If he made a mistake, "Cancel order" puts the place on sale again.

**Meera does the accounts.**
1. Under Orders she finds a buyer by address or by the order number.
2. She downloads all orders of a month for her spreadsheet.
3. She reads what was sold per day, and what has to be in the till tonight: cash, UPI and card.

## The idea in one picture

```mermaid
flowchart LR
  asha["Asha"] --> wishes["wishes: save, tell me"]
  wishes --> mine[("saved_events, ticket_waits")]
  ravi["Ravi at the door"] --> inventory["inventory: hold, then sell"]
  inventory --> bookings[("holds, bookings")]
  meera["Meera"] --> sales["sales: orders, reports, till"]
  sales --> bookings
  sales --> ledger[("ledger")]
  worker["Worker: PlacesBack"] --> mine
  worker --> bookings
  worker --> mail[("mail_queue")]
```

The rule behind the picture: a new tool gets as little machinery of its own as possible. The box office uses the same holds as the store. Reports read the tables of others and write nothing. "Tell me" counts what is there, and nobody has to report to it.

## How it works, step by step

### 1. Saving an event

`PUT /v1/account/saved/:eventId` saves, `DELETE` takes it off. Both can be sent twice and change nothing the second time. The code is `apps/api/src/modules/wishes/services/saved-events.service.ts`.

Almost every other table in Kataar belongs to an organization. These rows belong to a **person**. So they have a policy of their own (`person_owns`), and none for the organization. If somebody at Rang Bhavan writes a new report tomorrow and forgets a filter, it still cannot show who saved what.

One person can save 100 events and wait for 20. Two presses at once could both see 99. So `apps/api/src/modules/wishes/repositories/make-room.ts` lets one wait for the other:

```ts
await lockUntilCommit(tx, userId);
if (overEventIds.length > 0) {
  await tx
    .delete(table)
    .where(and(eq(table.userId, userId), inArray(table.eventId, overEventIds)));
}
// ...
if (others >= maxEvents) {
  throw new ConflictError(WISH_ERROR.TOO_MANY, fullMessage);
}
```

`lockUntilCommit` takes an **advisory lock**: a lock on a name that we choose (here the person's id) and not on a row. It ends with the transaction. At the limit, events that are over are thrown out first.

**Pressed while signed out?** The page keeps what was pressed in its own tab for 15 minutes and does it once after signing in (`apps/web/src/common/hooks/use-wishes.ts`). It does not stand in the address, because addresses are shared and logged.

### 2. "Tell me if tickets come back"

A press on the button asks some questions first (`apps/api/src/modules/wishes/services/ticket-waits.service.ts`): Is this person a robot? Is the event really sold out, counted now? Do they have tickets already? Then a row goes into `ticket_waits`.

The worker does the rest in `apps/api/src/worker/services/places-back.ts`:

```mermaid
sequenceDiagram
  participant W as Worker
  participant P as Postgres
  participant M as Mail sender
  loop every 10 seconds
    W->>P: count free places of events that somebody waits for
  end
  Note over W: free at every look for 30 s?
  W->>P: mark 3 people as told, queue 3 mails (one transaction)
  M->>P: still free? holding nothing yet?
  M-->>M: send, or give the turn back
```

**Why 30 seconds?** In a sale that is sold out, holds run out all day, and somebody else takes the place within seconds. If each of them caused a mail, people would come and find nothing. So the worker watches (`apps/api/src/worker/domain/places-back.ts`):

```ts
/** Null when none are free, and the wait begins anew. */
export const keepWatch = (before: Watch | null, free: number, now: Date): Watch | null => {
  if (free <= 0) {
    return null;
  }
  return before
    ? { ...before, fewestFree: Math.min(before.fewestFree, free) }
    : { since: now, fewestFree: free };
};
```

It remembers since when places are free, and the **fewest** it has seen since then. If 5 were free, then 2, then 4, only 2 have rested the whole time. With a waiting room the rest is 12 minutes, because people in the queue come first.

**Who hears?** One person for each free place, in the order they asked. Say 3 places are free and 40 people wait. The first 3 get a mail and a head start of 10 minutes. If the 3 places are still free after that, the next 3 hear.

- Nobody hears twice in a day, and only again after the event was sold out in between.
- Whoever has tickets by now is taken off the list. Whoever is holding some right now is passed over.
- "Told" is written in the same transaction as the mail. A worker that dies halfway has told nobody, and a second worker finds it done.
- The mail sender looks once more before sending. If the places are gone, no mail goes out, and the person has their turn back.

**The link that stops it** is `/tickets/stop#<code>`. What stands after the `#` is never sent to a server, so it is in no log. The page sends the code in the body, after a press. Without the press, mail programs that open links to check them would stop it by accident.

**What the organizer sees** is a number, rounded down to fives: "At least 15 people". An exact number would fall from 15 to 14 in the moment when an order with a name comes in, and that says who waited.

### 3. The calendar file

Each event has an address `/<store>/events/<id>/calendar.ics`, drawn by `apps/web/src/app/[store]/events/[eventId]/calendar.ics/route.ts`. The text comes from `calendarFile` in `apps/web/src/common/helpers/add-to-calendar.ts`:

```ts
const lines = [
  'BEGIN:VCALENDAR',
  // ...
  `UID:${entry.id}@kataar`,
  `DTSTART:${inUtc(entry.startsAt)}`,
  ...(end ? [`DTEND:${inUtc(end)}`] : []),
  `SUMMARY:${escapeText(entry.name)}`,
  // ...
];
return lines.map(foldLine).join('\r\n');
```

- **The UID never changes.** Whoever adds the event again gets the old entry corrected, not a second one.
- **An end that nobody told us is left out.** The organizer's form guesses one. A wrong end in a calendar is worse than none, because people plan the next thing by it.
- **`escapeText`** keeps what an organizer typed from ending its line and beginning a new entry. **`foldLine`** breaks a line after 75 bytes, as the standard (RFC 5545) asks, and never inside a letter.

### 4. Copying an event

A play comes back in spring. "Make a copy" opens the form for a new event with everything filled in, but without the day. Nothing is saved until the organizer presses save, and then it is saved like any new event. The API has no route for it.
`copyEventForm` in `apps/web/src/modules/shows/helpers/event-copies.ts` empties each day, also the days of the batches. The reasons are in [Dates, passes and changes](12-dates-passes-and-changes.md).

### 5. Orders

The module `sales` answers how shows sell, what became of an order, and what the money adds up to. It reads the tables of other modules and writes nothing except one entry when somebody downloads orders. The modules that change things can stay about changing them safely (`docs/decisions/phase-4.md`, D14).

`GET /v1/orders` is made of two lists: bookings, and payments that came too late to become a booking. The second kind has no ticket, but somebody will call about the money. `selectOrderIds` in `apps/api/src/modules/sales/repositories/orders.ts` puts them together:

```ts
const sold = selectSold(tx, search);
const paidForNothing = selectPaidForNothing(tx, search);
if (search.where === undefined) {
  // Each list is in order by an index, so with nothing else to match a page needs only the first of each
  void sold.orderBy(desc(bookings.holdId)).limit(search.limit);
  void paidForNothing.orderBy(desc(checkouts.holdId)).limit(search.limit);
}
return unionAll(sold, paidForNothing).as('orders');
```

The ids of holds grow with time (uuidv7), so "newest first" is the order of an index, and the last id of a page is the cursor. With 200,000 orders the newest page took 8 ms on a laptop (`docs/decisions/phase-5.5.md`, D27).

The search uses `position()` and not `like`. In `like`, the signs `%` and `_` mean "anything", so `a_b@example.com` would find other people too. The order number is the last 8 characters of the id, in capitals (`packages/shared/src/helpers/reference.ts`).

Every role can see how a show sells. Only roles with `order.read` see money and buyers, because each service asks for it.

### 6. The download

`GET /v1/reports/orders.csv` sends a file that grows while it is read (a **stream**). `OrdersFileService` reads 1,000 orders, sends them, and reads the next 1,000. So a large file never lies in memory as a whole.

The first page is read **before** the file begins. Once the first byte is out, the answer is "200 OK" for good, and an error could only cut the file. Until then it can still be an error with a reason.

A buyer can type anything as their name, also `=HYPERLINK(...)`. A spreadsheet would run that. `apps/api/src/modules/sales/domain/csv.ts` takes the danger out:

```ts
export const escapeFormula = (text: string): string => {
  const oneCell = text.replaceAll(/[;\t\r\n]+/g, ' ');
  return /^\s*[=+\-@]/.test(oneCell) ? `'${oneCell}` : oneCell;
};
```

The file holds names and addresses, so each download is written in the activity: who, when, and for which days.

### 7. Reports

| Report | Question | Where |
|---|---|---|
| Sales | How much was sold and refunded, per day and per show? At most 366 days | `reports.service.ts` |
| Money | What is mine, what went to fees, what do I owe buyers? | `money.service.ts` |
| Till | What must be in the drawer tonight, by cash, UPI and card? | `till.service.ts` |
| Fairness | How many buyers got how many tickets, and how long did the queue wait? Counts only, never names | `fairness.service.ts` |
| Refunds of a cancelled event | How many are done, on their way, or refused? | `refund-progress.service.ts` |

They all stand in `apps/api/src/modules/sales/services/`.

- **A day is a day in India,** for every store. A sale counts on the day it was made, a refund on the day it was given. So a finished day never changes.
- **Money comes from the ledger** (see [Money](05-money.md)). Sales minus refunds, fee and GST is always the organizer's share. What was sold at the door is not in the ledger, so it stands beside it as "outside".
- **Reports have connections of their own.** `TenantDb.forReport` has 4, read only, with 20 seconds for a query. Twenty people who download a year of orders wait for each other, and never keep a sale waiting (`docs/decisions/phase-4.md`, D35).

### 8. Selling at the box office

```mermaid
sequenceDiagram
  participant R as Ravi
  participant A as API
  R->>A: POST /v1/events/:id/holds (Idempotency-Key)
  A-->>R: held, ₹500
  Note over R: takes the money
  R->>A: POST /v1/holds/:id/confirm (cash)
  A--xR: the answer gets lost
  R->>A: the same again
  A-->>R: the same order as before
```

**Hold first, then take the money.** Nobody takes ₹500 for a seat that Asha has bought online a second ago.

**A lost answer never sells twice.** `BookingsService.confirm` in `apps/api/src/modules/inventory/services/bookings.service.ts` looks for an earlier sale of the same hold and answers with that. The first answer counts: when it was cash, it stays cash, whatever is said the second time. The page helps: after a lost answer, only "Ask again" can be pressed.

**What was free is never counted as cash.** `boxOfficePayment` in `apps/api/src/modules/inventory/domain/box-office.ts` sets the price of a present to 0. Otherwise the till would ask for money that nobody took.

**The price at the door is the organizer's own,** without the booking fee. Kataar never sees this money, takes nothing from it, and does not put it in the ledger. There is no limit per person, and the door sells before online sales open and after the event has begun.

**Taking back** (`POST /v1/orders/:id/cancel`) works only for what was not paid through Kataar. Such an order is refused with `order.paid_through_kataar`, because its money must go back the way it came. Whoever may sell may take a sale of the door back. The activity keeps the amount and who did it.

## The data

| Table or column | What it holds |
|---|---|
| `saved_events` | Person, event and when. Only that person can read it |
| `ticket_waits` | Person and event, `asked_at` (their place in the order), `told_at`, `waits` (their turn is still to come), `stopped`, `stop_code` |
| `mail_queue` | Mails that wait to be sent, among them `waiter.places_back`. See [Events, mails and webhooks](10-events-mails-webhooks.md) |
| `bookings.paid_by` | `cash`, `upi`, `card` or `free`. Empty when a program did not say, and for sales in the store |
| `bookings.buyer_name`, `bookings.buyer_email` | What somebody at the door left. Both can be empty. No account is made |

Stopping keeps the row in `ticket_waits`, marked as stopped. If the row were deleted, stopping and asking again would be a way to a mail every few minutes. When the event is over, the worker deletes the rows.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| Thousands press "Tell me" in the minute when an event sells out | They share one count of the places | `apps/api/src/modules/wishes/services/ticket-waits.service.ts` |
| A program presses it all day | 30 times a minute for one person, and the check for robots | The same file |
| Two workers look at the same time | They wait for each other at a lock on the event, and the second finds it done | `apps/api/src/worker/services/places-back.ts` |
| A worker starts again | It has forgotten what it watched, and begins to watch anew: 30 seconds, or 12 minutes with a waiting room | The same file |
| Many large events are waited for | The worker waits nine times as long as its last look took, so it looks at most a tenth of the time | `lookAgainIn` in `apps/api/src/worker/domain/places-back.ts` |
| The places are gone before the mail goes out | No mail, and the turn comes back | `apps/api/src/worker/services/mail-context-loader.ts` |
| A sale at the door is sent twice | The second answer is the first order | `findEarlierSale` in `apps/api/src/modules/inventory/services/bookings.service.ts` |
| Too many reports at once | After 10 seconds without a free connection: 503 `busy.reports` | `apps/api/src/common/db/tenant-db.service.ts` |
| Somebody without the right opens the orders | 403. The screens hide it, and the API refuses it | `assertCan` in each service |

## Why this way, and not the popular other way

The letters B and O are the decisions in `docs/decisions/phase-6.5.md`.

**Report every place that comes back, as an event.** Each release of a hold could write a row, and a consumer could send the mails.
- *What is good about it:* no counting, and the news is there at once.
- *Why not:* a hold that runs out has no such moment. It counts as free from its end on, whether or not somebody has tidied it up. So we would need a clock anyway. And in a flash sale every release would write one row more (B8).
- *What counting costs:* 146 to 150 ms for one event with 50,000 places and 200,000 old holds, on a laptop (`docs/benchmarks/phase-6.5.md`).

**Mail everybody who waits at once.** Simple, and nobody is late. But it is a race that all but one lose, for a mail that promised something (B10).

**Hold the place for the first person who waits.** That would be the fairest way. But it takes places out of the sale for people who may be asleep (B10). So the place is not held, and the mail says so.

**A calendar file attached to the mail.** People know it. But it is a copy from the day of the order. An address always gives the times of today (B1). *Its limit:* it is no subscription. A moved event moves in the calendar only when it is added again.

**Counters for each show,** kept up to date with every sale, instead of adding up when somebody looks.
- *What is good about it:* reports are ready at once.
- *What today's way gains:* there is no second number that could be wrong. Places are counted from holds and bookings in one question, so a hold that is just becoming a booking is never counted twice.
- *When we would:* when adding up slows a sale down (`docs/decisions/phase-4.md`, D14).

**A code on the printed ticket.** People expect one. But our codes change every 30 seconds, so that a photo is worth nothing. A code that stands still on paper opens the door for each copy of it (O10). So paper carries the order number. This is decided again when there is a scanner.

## Limits today

- **No scanner.** At the door, somebody looks the number up under Orders. Whoever reads it on another person's ticket can say it first.
- **The box office needs a connection,** and it has no opening balance, no till per person and no closing of a till.
- **Mails to addresses typed at the door have no daily cap.** Whoever has a key for selling could misuse them to send mails to strangers. The question is open (O6).
- **Names typed at the door are never deleted** yet.
- **One status over all orders is slow:** 1.9 seconds with 200,000 orders when no dates are set (`docs/decisions/phase-5.5.md`, D27).
- **The download adds up the ledger for every 1,000 orders,** so 20,000 orders take some seconds.
- **Who wants two tickets hears of one place too.** "Tell me" does not ask how many.
- **A mail can come twice** if the worker dies in the milliseconds between sending it and noting that.

## Questions you may be asked

**1. A buyer asks to be told when tickets come back. How do you do that?**
A row says who waits for which event. A worker counts the free places every 10 seconds, only for events that somebody waits for. When a place has stayed free for 30 seconds, one person per place gets a mail, in the order they asked. After 10 minutes the next ones hear.

**2. Why do you count again and again, instead of reacting to an event?**
Because the most common way a place comes back is that a hold runs out, and nothing happens at that moment. It is only a time that has passed. So there has to be a clock in any case, and with the clock alone we need nothing else.

**3. Two workers run. Who sends the mail?**
Both may see the free place. Then each takes a lock on that event inside its transaction. The first one marks the people as told and puts their mails in the queue, in one commit. The second one gets the lock after that, counts who was just told, and finds nobody left to tell.

**4. The cashier's network fails after "Sell". Was it sold?**
Only the server knows, so the page does not guess. It offers one button, "Ask again", which sends the same sale for the same hold. If it was sold, the answer is that order. If not, it is sold now. In no case are there two orders.

**5. How do you export 200,000 orders without running out of memory?**
As a stream. The server reads 1,000 orders, writes them out and forgets them. It goes on after the last id, not with a page number, so orders that arrive meanwhile move nothing. It uses database connections that sales never use.

**6. What is dangerous about a CSV file?**
A cell that begins with `=` is a formula, and the text comes from strangers. Opened in a spreadsheet, it could send data away. We put an apostrophe in front, so it stays text. We also write down each download, because the file is full of names and addresses.

**7. How do you keep what a buyer saves away from the organizer?**
With a rule in the database, not in the code. The two tables have a policy for the person and none for the organization. The organizer gets a count, rounded down to fives, because an exact one goes down at the very moment when a name appears in the orders.

## Read the code in this order

1. `apps/api/src/modules/wishes/services/ticket-waits.service.ts`: what is asked before somebody may wait.
2. `apps/api/src/worker/domain/places-back.ts`: the times and the rules, without a database.
3. `apps/api/src/worker/services/places-back.ts`: the look, and who is told.
4. `apps/web/src/common/helpers/add-to-calendar.ts`: a small standard, done by hand.
5. `apps/api/src/modules/sales/repositories/orders.ts`: what an order is, in one query.
6. `apps/api/src/modules/sales/services/orders-file.service.ts`: a file that is sent while it is made.
7. `apps/api/src/modules/sales/repositories/receipts.ts`: from ledger lines to a receipt.
8. `apps/api/src/modules/inventory/services/bookings.service.ts`: `confirm` and `cancelPaidOutside`.
9. `apps/web/src/modules/event/pages/sell-page.tsx`: the page at the door.

Every file of `wishes` and `sales` is in the [file map](../files/api-finding.md).
