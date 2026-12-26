# Dates, passes and changes

A show often runs on many evenings, and plans change after people have paid. This chapter is about both: one show on up to 60 dates, a **season pass** for all of them, and what happens when the organizer moves a
date or cancels it and everybody has to get their money back.

## What people see

**The organizer at Rang Bhavan**

1. Writes "every Saturday at 7 pm, from 2 January to 30 January" in the form. Reads one sentence, "5 dates", and takes one of them out again.
2. Puts all dates on sale with one press.
3. Finds a mistake and corrects a word in the description. After "Save" the page asks: "Change only this date, or all coming dates?"
4. Moves Saturday to Sunday. Reads first how many people will get a mail.
5. Cancels the last evening, because the singer is ill. Sees the refunds go through, one after the other.
6. Next year: opens the old show, presses "Copy", chooses new days.

**Asha**

1. Sees one card for the show, not five. On its page she chooses a date.
2. Gets a mail: "Kathak by Candlelight has a new date". Her ticket is good for the new date without doing anything.
3. Cannot come on Sunday. Opens "My tickets", presses "Give back" within 7 days, and gets everything back, the booking fee included.

## The idea in one picture

**Each date is a whole event of its own.** A series is only a word that those events share.

```mermaid
flowchart TB
  S["series_id: the same value in every row"]
  S --- A["Sat 2 Jan: own seats, own sales, own payout"]
  S --- B["Sat 9 Jan: own seats, own sales, own payout"]
  S --- C["Sat 16 Jan: own seats, own sales, own payout"]
  S --- P["Season pass: is_pass, own places"]
  B -- "move" --> M["One row in event_moves, one mail for each buyer"]
  C -- "cancel" --> R["Workflow refund_event: ten orders a second"]
```

Because of this one choice, holding seats, the waiting room, payouts and reports did not have to learn anything about series. They know events, as before.

## How it works, step by step

### 1. From one event to a series

There is no table for a series. The table `events` has a column `series_id`, and the id of a series is the id of its first date. An event with one date has nothing there.

The pattern ("every Saturday") lives only in the browser, in `apps/web/src/modules/shows/helpers/series-form.ts`. The form works out the dates and sends the dates. The API never hears of a pattern.

`POST /v1/events/:id/dates` ends in `insertDates` in `apps/api/src/modules/catalog/services/events.service.ts`:

1. Lock the event and its whole series.
2. If it has no series yet, give it one: its own id.
3. Copy its row for each new date, as a draft. What belongs to one evening alone (when it was published, cancelled or stopped) is not copied.
4. Check all coming dates together: at most 60, and no two with the same start.
5. Copy prices, batches, performers and sponsors.

A time that is left out for a new date is as far from the start as on the first one. If the doors open one hour before the first show, they open one hour before every show.

One small trick is in `apps/api/src/modules/catalog/repositories/series.ts`: every new id ends with the same twelve characters as the id of the series. The poster that we draw for an event without a picture is made from
those characters. So all dates of a show have the same drawn poster, without anybody looking anything up.

### 2. One change for all dates

Most routes that change an event also take `?dates=coming`. Then `changeEventAndSeries` in `apps/api/src/modules/catalog/services/setups.service.ts` makes the change for this event and for every other date that is still to
come, in one transaction. If one of them refuses it, none is changed, and the message names the day that is in the way.

Dates keep their day. If the first evening goes from 7 pm to 8 pm, all evenings that also began at 7 pm go to 8 pm. The matinee at 3 pm stays where it is (`shiftWithSeries` in
`apps/api/src/modules/catalog/domain/series.ts`).

### 3. The season pass

A pass is one more event in the series, with `is_pass` and **places of its own**. An example: a garba ground holds 5,000 people. Each of ten nights sells 4,500 places, and the pass sells 500. Whoever has a pass comes every
night, so every night has 4,500 + 500 people.

When something goes on sale, `assertPassFits` adds up: the places of all passes, and the places of the date that sells the most. If that is more than the section holds, publishing is refused with `series.pass_too_big`.

This has one hard consequence: **there is no pass for numbered seats.** An event sells every seat of a section or none, so nothing is left over for a pass.

### 4. Moving a date

`PUT /v1/events/:id/date` is `MovesService.move` in `apps/api/src/modules/catalog/services/moves.service.ts`. It needs a person, not an API key, and that person needs two permissions: to change events and to give money back.
After all, every buyer may ask for their money from then on. Today that is an owner or an admin.

In one transaction:

1. **Lock.** First the series, then the passes, then the event itself with the strong lock `FOR UPDATE`. That one waits for bookings that are being written at this moment, two seconds at most.
2. **Work out the new times.** What hangs on the start moves by the same amount. This is the real function, in `apps/api/src/modules/catalog/domain/move.ts`:

```ts
export const timesAfterMove = (event: EventTimes, newDate: NewDate, now: Date): EventTimes => {
  const { startsAt } = newDate;
  const movedByMs = differenceInMilliseconds(startsAt, event.startsAt);
  const endsAt = newDate.endsAt ?? shiftDate(event.endsAt, movedByMs);
  const doorsAt =
    newDate.doorsAt === undefined ? shiftDate(event.doorsAt, movedByMs) : newDate.doorsAt;
  const salesEndAt = salesEndAfterMove(event, { startsAt, endsAt }, now);
  return { startsAt, endsAt, doorsAt, salesOpenAt: event.salesOpenAt, salesEndAt };
};
```

3. **The same date as now? Then stop here.** A request that is sent twice changes nothing and sends no second mail.
4. **Check.** Not started, not cancelled, not stopped. An earlier start needs 24 hours' notice, or people would miss it. At most three moves in 24 hours, because each one writes to everybody. Batches that have not opened yet must
   still fit.
5. **Write** the new times, and one row in `event_moves` with the old start and the old end.
6. **Tell everybody.** One waiting mail for each buyer, however many orders they have. The mails are rows in a queue table, written in this same transaction. So there is no move without mails, and no mail for a move that failed.
7. **Take the pass along.** If the new date is after the last day of the pass, the pass now ends later. It only grows and never gets shorter.

**Who bought for which date?** Asha held her seat at 6:59 for Saturday, the move came at 7:00, and she paid at 7:01. Must she be told? Yes, because she chose Saturday. The database can answer that without a clock: our
ids grow with time (UUID version 7), so a move with a larger id than her hold came after it (`apps/api/src/common/db/event-moves.ts`).

**The money waits longer.** Organizers are paid two days after the end. After a move, "the end" is the latest end that was ever said. Otherwise somebody could sell a festival for next month, move it to this week, get
paid, and disappear.

### 5. Giving a moved ticket back

For 7 days after the move, or until the new start if that is sooner, Asha can return her whole order without asking anybody (`apps/api/src/modules/checkout/services/returns.service.ts`). She gets everything, the booking fee
included. The seat is on sale again at once. What she paid at the box office in cash cannot come back this way, because Kataar never had that money.

### 6. Cancelling and refunding everybody

`POST /v1/events/:id/cancel` does two things that are kept apart on purpose.

**First, a short transaction** in `apps/api/src/modules/catalog/services/cancellations.service.ts`: status `closed`, `cancelled_at` set, an entry in the activity. It waits for no buyer. From this moment nobody can hold or pay.

**Then a workflow.** A workflow is a job whose steps are written down in the database, so that another process can go on where the first one died. We use DBOS for that. In pseudocode, from
`apps/api/src/modules/checkout/services/event-refunds.service.ts`:

```
pseudocode
start workflow "refund_event:<event id>"        the name is the lock: a second start does nothing
  wait for bookings that had already begun
  repeat:
    take the next 10 orders that are not cancelled
    for each order, as one step with a transaction of its own:
      take the tickets back, write the ledger, write the audit entry, plan the mail
      start the refund at the payment provider
    sleep 1 second
  until no order is left
  if some orders failed: wait 15 minutes, begin again with those
```

The answer to the organizer is 202, "accepted", after the short part. The page then shows how many refunds are done.

**The pass comes first.** The last date of a series cannot be cancelled while there is still a pass. Otherwise people would have paid for dates of which none takes place, and nothing in our books would say that we owe them
something.

### 7. Deleting and copying

**Delete** is only for what was never on sale (`DELETE /v1/events/:id`). Its prices go with it, its pictures are let go, and its name stays in the activity. For a single draft, the page offers "Undo". That saves the same
draft again, with a new id.

**Copy** has no route at all. The page `/dashboard/shows/new?from=<id>` opens the form filled in, but without days. When the organizer has chosen new days, it is saved like any new event.

## The data

| Where | What | Why |
|---|---|---|
| `events.series_id` | The id of the first date, the same in all dates and the pass | It is a shared name and no foreign key: the first date may be deleted while the others go on |
| `events.is_pass` | This event is the pass | Lists leave it out, and it has no date of its own |
| `events.cancelled_at` | When it was called off | There is no status "cancelled": the event is `closed` as well, and a rule in the database keeps the two together |
| `event_sections.places` | How many standing places this event sells | Leaves places for a pass |
| `event_moves` | `starts_at_before`, `ends_at_before`, `moved_at` | One row for each move, never changed. Tickets, mails, returns and payouts read it |
| `mail_queue` | Who has to hear of what | Written in the same transaction as the change, sent by the worker |
| Tables of DBOS | Which step of which refund is done | A new process reads them after a crash |

**Why no status "cancelled"?** Every place in the code that asks "is it on sale?" was right already, because `closed` is not `on_sale`. A new word would have been unknown to old pages, to an old process that is still running during a
release, and to the software of organizers.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| The server dies after 250 of 1,000 refunds | Another process goes on with number 251. No payment is refunded twice | `EventRefundsService`, tested in `apps/api/test/chaos.e2e.test.ts` |
| The server dies between "cancelled" and the start of the workflow | The daily check at 3:30 in the morning starts it for everything that was cancelled in the last 7 days. Pressing "Cancel" again does the same at once | `startOnePass` |
| The provider refuses one refund | The others go on. The organizer sees it and presses "Try again" | `retryRefused` |
| Two people press "Move" with the same date | One move, one mail | `isSameDate` in `apps/api/src/modules/catalog/domain/move.ts` |
| A colleague changed the event meanwhile | A move with an old version gets 409 `event.changed` | `assertIsLatestVersion` |
| Somebody books in the same second as the move | The move waits for the booking, and that buyer gets the mail too | `FOR UPDATE` in `MovesService` |
| Many people are buying the pass while one of its dates moves | The organizer waits two seconds at most, then reads "try again" (409 `busy.retry`) | `apps/api/src/common/db/lock-timeout.ts` |
| Two people cancel the last two dates in the same moment | One after the other. The second is told to cancel the pass first | `lockSeries` locks all rows of the series |
| An API key was stolen | It can neither move nor cancel. Only a person who has signed in can | `apps/api/src/modules/catalog/helpers/person-only.ts` |
| A payment arrives after the event was cancelled | No ticket, and all of the money goes back | The way of every late payment, see [checkout and payments](04-checkout-and-payments.md) |

## Why this way, and not the popular other way

### One event with a list of dates

This is what most people draw first: a table `events`, and below it a table `event_dates`.

- **What is good about it:** the text and the poster exist once. Correcting a word is one update.
- **Why not:** seats, holds, the waiting room, payouts and reports all hang on the event. With a list below it, every one of them would need a second key, "which date?", and every query a new condition. A forgotten one could sell
  the wrong evening. With whole events, nothing of that changed.
- **The price we pay:** a correction for all dates is up to 60 updates, and lists must fold a series into one card.
- **Written down in** `docs/decisions/phase-5.5.md`, D12.

### A recurrence rule, as calendars have

Calendars keep "every Saturday until June" (the format is called RRULE) and work the dates out when somebody looks.

- **What is good about it:** one short text for a hundred dates, and it can go on for ever.
- **Why not:** a date that is sold needs seats in the database, so it has to be a row anyway. And rules have exceptions: this Saturday is off, that one begins at 8. The rule and the exceptions then have to be brought together
  again and again. For us a date that was moved is simply another date. Whoever wants three months more adds dates.
- **When we would:** nothing is written down. A venue with an open end, such as a museum that sells every day for years, would be the case to look at.

### Refunding everybody in one big transaction

- **What is good about it:** it is short to write, and it seems safe: all or nothing.
- **Why not:** order number 900 fails, and the database undoes the 899 before it. The locks on all orders stay for minutes. And the money itself is not in our database: a request to the payment provider cannot be undone
  by a rollback, so "all or nothing" would not even be true.
- **What we do:** all orders have to be done **in the end**, each one completely. That is the right promise when there is somebody else's system in the middle.

Measured with the fake provider on a laptop (Apple M4 Pro): 1,000 orders in 118 seconds, with the process killed once, 250 failing answers in a row and 4 refused refunds in between. Each payment was refunded once
(`docs/benchmarks/phase-5.5.md`). A real provider has not been measured.

### Asking the organizer, instead of a button for the buyer

- **What is good about it:** no code, and the organizer decides about each case.
- **Why not:** it leaves the buyer without a right on the day it matters. The organizer has changed what was sold (`docs/decisions/phase-6.5.md`, O3).

### A route that copies an event

- **What is good about it:** other software could use it.
- **Why not:** nobody wants a saved copy with the wrong day. It would also be a second place that has to know every field of an event, and the next new field would be forgotten there (O5).

## Limits today

- There is no season pass for numbered seats.
- A pass and its nights cannot share places. Each night leaves a fixed number for it.
- Whoever opened the event's page before a move and holds a seat after it has read the old date. They get no mail about the move and no right to give the ticket back. The ticket and the mail about the order name the new date.
- Holders of a pass get nothing back when one date is cancelled or moved. The mail sends them to the organizer.
- Cancelling cannot be undone.
- The speed of refunds, ten a second, is for each event. Ten large events cancelled on one evening could be too fast for a provider. Then all refunds need one common queue.
- Batches are changed one date at a time, because on another date other batches may have opened.
- Putting several drafts on sale checks the version of the one that is open. If a colleague changed another date a minute before, that goes on sale unseen.
- An event cannot move to another venue: a seat B12 over there is another seat.
- At most 200,000 seats go on sale in one press, over all dates together.
- Moving an event does not change an entry that a buyer has saved in their calendar. The mail says so.

## Questions you may be asked

**1. How do you model a show that runs on ten evenings?**
As ten events with one shared `series_id`. Each evening has its own seats, its own sales and its own payout, so for almost all code it is just an event. Only lists and the organizer's forms know that they belong together.

**2. Why is there no table for the series?**
Because it would have nothing to say. The name, the poster and the prices are in the events, and a series has no state of its own. A table with only an id is a row that somebody has to keep correct for no gain.

**3. The organizer cancels an event with 1,000 orders. What happens?**
One short transaction closes it, so nobody can buy from then on. Then a durable workflow gives the orders back, ten a second, each in a transaction of its own. The organizer can close the browser. If the server crashes, another
one goes on where it stopped.

**4. How do you make sure that nobody is refunded twice?**
Three layers. The workflow has a fixed id for each event, so a second start does nothing. An order is taken back only once, because the step first checks whether it is cancelled already. And at the provider every refund has our own
reference. Stripe takes it as an idempotency key, so it acts once however often we ask. Razorpay has no such key for refunds, so we first look whether a refund with our reference is there already.

**5. Why do you wait for bookings before you refund?**
Somebody may have been in the middle of a booking when the event was cancelled. Each booking holds a small lock on its event until it is written. The workflow asks for a strong lock on the same row, gets it when the last booking is done, and
only then reads the orders. After that, new bookings see that the event is off.

**6. What if someone buys while the organizer moves the date?**
Either the booking is written first, and then the move waits for it and that buyer is in the list of people who get a mail. Or the move is first, and the buyer had chosen the old date: then we compare the id of their hold with the id of the
move, and tell them too. The one case we do not catch is a page that was opened before the move and used after it.

**7. Why must a move lock the passes before the dates?**
Because an order of a pass locks the pass first and then one of its dates. If a move took the date first and then the pass, the two could wait for each other for ever. That is a deadlock. The simple cure is that everybody takes locks in the same
order.

**8. Could an organizer use "move" to get money early?**
That was a real worry. They could sell a festival for next month and move it to this week. So the payout waits for the latest end that was ever announced, which is in `event_moves`, and then two more days.

## Read the code in this order

1. `apps/api/src/modules/catalog/domain/series.ts`: the rules of a series and a pass, as plain functions.
2. `apps/api/src/modules/catalog/repositories/series.ts`: the lock on a series, and how a date is copied.
3. `apps/api/src/modules/catalog/services/setups.service.ts`: one change for many dates.
4. `apps/api/src/modules/catalog/domain/move.ts`: what moves along, and when a move is refused.
5. `apps/api/src/modules/catalog/services/moves.service.ts`: the order of locks, and the one transaction.
6. `apps/api/src/common/db/event-moves.ts`: who bought for which date, and the latest end.
7. `apps/api/src/modules/catalog/services/cancellations.service.ts`: the short half of cancelling.
8. `apps/api/src/modules/checkout/services/event-refunds.service.ts`: the long half.
9. `apps/api/test/move-event.e2e.test.ts` and `apps/api/test/cancel-event.e2e.test.ts`: every promise above, as a test.
