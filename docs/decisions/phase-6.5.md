# Phase 6.5 decisions: everyday tools

Built 2026-12-25, after Phase 5.5 and before Phase 8. What people need besides buying and selling: first what a buyer misses (B1 to B13), then what an organizer does on an ordinary day (O1 to O10).
Cancelling an event is the third everyday tool of organizers. It was built with series, and is D24 in `phase-5.5.md`.

## Buyers

### 1. Scope

| Part | Delivers |
|---|---|
| Calendar | A calendar file and a link to Google Calendar, on the event's page once somebody has tickets, on the ticket, and in the mail of the order |
| Share | The phone's own sheet, otherwise the link to copy |
| Save | A heart on the event's page and on Explore's cards, and "Saved" under My tickets |
| Tickets come back | One press on a sold out event, and a mail when there are places again |
| Choose first | Seats and standing places are picked before signing in, and are still picked afterwards |

**Left out, on purpose:**

| Not built | Why, and when |
|---|---|
| Lists that several people share, hearts that others see | What somebody saves is theirs. Nobody has asked for more |
| A mail before a saved event, or when its price changes | That is advertising, and needs a yes of its own (Phase 7) |
| "Tell me" by push message | Needs a service worker and a permission. The mail reaches everybody |
| A number of tickets with "Tell me" | One more question before the press. The mail says how many places there are |

### 2. High-level design

```mermaid
flowchart LR
  Person -->|saves, asks to be told| API[API, module wishes]
  API --> Saved[(saved_events)]
  API --> Waits[(ticket_waits)]
  Buyers -->|hold, pay, give back| API
  API --> Holds[(holds, bookings)]
  Worker[Worker, PlacesBack] -->|1. for which events does somebody wait| Waits
  Worker -->|2. how many places are free there| Holds
  Worker -->|3. who hears, with their mail| Queue[(mail_queue)]
  Queue --> Sender[Worker, MailSender] -->|4. still free? then send| Person
```

The idea that keeps the sale fast: **nobody reports that a place is free again.** Holding, paying, a refund and a hold that runs out write what they wrote
before. The worker counts, every ten seconds, and only those events that somebody waits for.

### 3. Low-level design

**Tables** (`apps/api/src/common/db/schema/wishes.ts`)

| Table | Key | Columns | Who sees a row |
|---|---|---|---|
| `saved_events` | person, event | `saved_at` | That person |
| `ticket_waits` | event, person | `org_id`, `asked_at`, `told_at`, `waits` (their turn is still to come), `stopped` (they want to hear no more), `stop_code` | That person, and Kataar for what they asked it for |

Neither has a policy for the organization. Its own transactions see no row, not even for its own events, and `apps/api/test/rls.test.ts` holds that.
`TenantDb.asKataar` is the way in for the worker, for the link in a mail and for the number an organizer sees.

**Routes** are in the table of `README.md`. All of them can be repeated without harm.

| Refusal | When |
|---|---|
| 409 `wish.over` | The event is over |
| 409 `wish.too_many` | 100 saved events, or 20 that are waited for. What is over does not count |
| 409 `wait.has_places` | There are places right now |
| 409 `wait.not_selling` | Sales are closed, stopped or not open yet |
| 409 `wait.has_tickets` | They have tickets for it already |
| 422 `shield.check_required` | The check for robots wants to be answered first, as for a hold |
| 429 `rate_limited` | One person asked more than 30 times in a minute |

**What one press on "Tell me" costs.** Whoever waits already gets their 204 before anything is counted. Otherwise the places are counted once for everybody who presses at the same moment, in each
API process (`common/cache/in-flight-loads.ts`), so a crowd in front of a sold out event takes one connection and not one each.

**The rule of the worker** (`apps/api/src/worker/domain/places-back.ts`)

| Question | Answer |
|---|---|
| When is a place back? | When it was free at every look for 30 seconds. With a waiting room: for 12 minutes, longer than a whole turn, so nobody in the queue wanted it |
| How many places? | The fewest that were free at any of those looks |
| How many people hear? | One for each place, less those who were told in the last 10 minutes. After that the next ones hear, while places are still free |
| Who first? | Whoever has never heard, in the order they asked. Then whoever heard longest ago |
| How often? | Once a day about one event at most, and only after it was sold out again in between |
| Who does not hear? | Whoever holds or has tickets. Whoever has some is taken off the list; whoever only holds some stays on it, because a hold may run out. Nor does whoever stopped it |
| Which events? | Those on sale. Closed or stopped, people stay on the list and hear nothing. Over, the list is deleted |

**Exactly once.** Who is told is written into `ticket_waits` in the same transaction as their mail into `mail_queue`, one worker at a time for each event. A worker that stops halfway
has told nobody. A second one finds them told. The sender looks once more before it sends: when the places are gone, or the person holds some by now, nothing goes out, and they have their turn back. For a run of mails about one event it counts every five seconds.

### 4. Decisions

#### B1. The calendar file has an address, and is not attached to a mail
- **Decision:** `/<store>/events/<id>/calendar.ics`, written by us as RFC 5545 asks: times in UTC, `<event id>@kataar` as its name for ever, folded and escaped. The page, the ticket and the mail lead to the same address.
- **Why:** a phone opens its calendar for such an address. A file attached to a mail would be a copy from the day of the order, and what is added again later takes the place of the old entry.
- **Limit:** it is no subscription. When an event moves, the entry in a calendar stays until it is added again.
- **Not for a pass.** It is one event from the first date to the last, and a pass for ten weekly treks would block nine weeks. So its page, its tickets and its mail offer no calendar, and the address answers 404. One entry for each date would be right, and waits until somebody asks.

#### B2. An end that nobody has told us is not made up
- **Decision:** an event without an end has none in the file. The same when the organizer's form filled it in and nobody has said that it is right (`endIsGuess`, D22 in `phase-5.5.md`). Google Calendar asks for one, so there it ends when it starts.
- **Why:** a wrong end in somebody's calendar is worse than none: they plan the next thing by it.
- **The event's own page** still shows such an end like any other ("8 pm to 11 pm"), and so does what search engines read. That is how it was before, and this step does not change it. The buyers' API now says which ends are a guess, so the page can say "about", or leave it out, once that is decided.

#### B3. The phone's own sheet for a finger, the link for a mouse
- **Decision:** `navigator.share` only where a finger is the pointer. With a mouse "Copy link", as elsewhere. When the sheet fails, the same place offers the link.
- **Why:** whoever sits at a computer pastes the link where they already are, and the sheet of a computer is a detour.

#### B4. What a person keeps belongs to them
- **Problem:** every other table here belongs to an organization, and its rows are open to it.
- **Decision:** a policy of their own, `person_owns`, and none for the organization. The organizer reads a number and never who.
- **The number is rounded down to fives,** in the API as well: "At least 15 people wait for places", or "Fewer than 5". An exact one points at people: it goes from 14 to 13 in the moment when an order with a name on it comes in.
- **One table is outside of this:** a mail that waits in `mail_queue` names the event and the person until it is sent. That table has no policies, as before, and no request reads it. Only the worker does.
- **Alternative:** in the tenant's tables, and a rule in the code not to show it. One new report would be enough to break that.

#### B5. One date of a series is saved, and not the series
- **Decision:** the date they looked at. The same for "Tell me".
- **Why:** somebody plans an evening. It also leaves the list by itself when it is over, which a series would not.

#### B6. What was pressed signed out happens after signing in
- **Decision:** the page keeps in its tab what was pressed, for 15 minutes, and does it when somebody signed in comes back. Once.
- **Why not in the address:** addresses are shared, logged and sent on to other sites, and this is what one person wants.
- **Going back without signing in forgets it,** as soon as a page with such a button opens for somebody who is signed out.
- **Limits:** a sign-in that ends in another tab forgets it, and they press once more. Whoever leaves the sign-in page open, and somebody else signs in on that very page within 15 minutes, has pressed it for them. That person reads what was done, and can undo it.

#### B7. Limits for each person, counted without what is over
- **Decision:** 100 saved events and 20 that are waited for. At the limit, those that are over are deleted first.

#### B8. Places that came back are looked for, not reported
- **Alternatives:** an event in the outbox for every hold that is released. One that runs out has no such moment: it counts as free from its end on, whether or not somebody has tidied it up, so there would have to be a clock anyway. And every
  release in a flash sale would write one more row.
- **Decision:** the worker counts every 10 seconds, only events that somebody waits for.
- **Cost, measured** (`docs/benchmarks/phase-6.5.md`): 0.15 s for one event with 50,000 places and 200,000 old holds, because it reads every hold that event ever had.
- **So a look takes a tenth of the worker's time at most.** It comes every 10 seconds as long as it takes about a second, which is seven events of that size. After that the worker waits nine times as long as the look took: 60 such dates are looked at every 90 seconds. All events of one organization are counted in one call.
- **Not taken: counting seats instead of holds.** It takes 20 ms for that event. The same count serves Explore, which mostly asks for dates that are hardly sold, and there reading every seat costs more than reading a few holds. It is the next step when many such events are waited for at once.
- Between a place that is free and the mail lies about half a minute.

#### B9. A place is back once nobody has wanted it for half a minute
- **Problem:** in a sale that is sold out, holds run out all day and are taken again within seconds. Each would call somebody who then finds nothing.
- **Decision:** the rule above. The count begins again whenever a look finds nothing free.
- **With a waiting room** the queue comes first: whoever joined it has waited longer and harder than whoever pressed a button.

#### B10. As many people as places, and the next ones ten minutes later
- **Alternatives:** everybody at once is a race that all but one lose, for a mail that promised something. One after another with a place held for them would be fairest, but takes places out of the sale for people who may be asleep.
- **Decision:** one person for each place, ten minutes of head start, then as many again.
- **Honest about it:** the place is not held, and others see it on the page. The mail says so.

#### B11. Once a day, until they stop it
- **Alternative:** one press, one mail, and they are off the list. Whoever comes too late would have to come back and press again each time.
- **Decision:** they stay on the list until they stop it, have a ticket, or the event is over. They hear again only after it was sold out again, and a day after the last mail at the earliest.
- **Stopping keeps the row** until the event is over, marked as stopped. Whoever asks again has the place in the order from before, and the day since their last mail still counts. Otherwise stopping and asking again would be a way to the front, and to a mail every few minutes.
- **Whoever has tickets** is told so when they press, and is not put on the list.

#### B12. The link that stops it needs a press, and nobody signed in
- **Decision:** `/tickets/stop#<code>`. The code is for one person and one event. It stands after the `#`, so no server writes it down, and the page sends it in the body. When the database fails, our log has the reason only: Drizzle puts the values of a query into its message, and `describeError` and `FailedQueryFilter` leave them out, for every query of ours.
- **Why a press:** mail programs open links by themselves to check them, and would stop what nobody wanted to stop.

#### B13. Pick first, sign in at "Hold tickets"
- **Problem:** whoever was signed out had to sign in to touch a seat, and people leave there.
- **Decision:** the map, the list and the steppers work for everybody. "Hold tickets" asks to sign in and brings them back to the seats, with what they had picked. Nothing changes in the API: only somebody signed in can hold.
- **What others took meanwhile** is said when they are back, by name. The seats were never held, and the bar says so before they go.
- **Not where nobody may pick:** before sales open, and outside a waiting room.
- **It stays in the tab,** like B6, and is forgotten once it has been picked again. What was picked for another date waits until that date is looked at.
- **In a waiting room** a turn goes on while they sign in again. So what they had picked stays until the room has said that their turn is over, or that it has not come yet.

### 5. How it is proven

| Promise | Test |
|---|---|
| The calendar file is read by calendars: line ends, folding of long and non-Latin names, escaping, days | `apps/web/src/common/helpers/__test__/add-to-calendar.spec.ts` |
| Nobody else sees what somebody keeps, their organizer included | `apps/api/test/rls.test.ts` |
| Limits hold when two requests come at once; repeats, strangers, drafts | `apps/api/test/wishes.e2e.test.ts` |
| A crowd that presses at once is counted for once; 30 a minute; the check for robots | `apps/api/test/wishes.e2e.test.ts`, `apps/api/test/shield.e2e.test.ts` |
| No value of a query that failed is in a log | `apps/api/src/common/errors/__test__/failed-query.spec.ts` |
| Order, number, head start, once a day, stopping and asking again, the queue first, two workers, places that go again, mails that come too late | `apps/api/test/places-back.e2e.test.ts`, `apps/api/src/worker/domain/__test__/places-back.spec.ts` |
| All five on a desktop and on a phone, and nothing of it in an address | `apps/web/e2e/everyday-tools.spec.ts` |

### 6. Known limits

- **A mail can be sent twice in one case:** the mail server took it, and the worker died before it noted that. This is so for every mail of ours, and lasts milliseconds.
- **After a start, a worker watches for half a minute** before it tells anybody, and for 12 minutes when the event has a waiting room. So a release during a sale puts that off for everybody.
- **One organization after another,** in every worker. With many large events that people wait for, a look comes less often (B8). Then share them between workers, or count seats.
- **A mail that failed at the first try,** and whose places were gone at the second: that person heard nothing, and their next turn comes a day later. The other way round somebody could get two mails in one day.
- **Who asks for more tickets than there are places** hears too, and finds one place where they wanted two.

### 7. Rolling out

In this order:

1. **Migration 0035.** It adds two tables and nothing by hand, and the API before it goes on working.
2. **API.** It needs the migration: an event's page in the dashboard reads `ticket_waits`.
3. **Website.** It needs the API: Save and "Tell me" ask for the new routes.
4. **Worker,** and every old one is stopped before a new one starts. It needs the website: mails about orders link to `calendar.ics`, and "Tickets are back" to `/tickets/stop`. An old worker beside a new one does not know the mail `waiter.places_back`. It
   would take it out of the queue without sending it, and that person counts as told.

When the organizers' half (migration 0039) goes out as well, the old workers are stopped before step 2, for the reason in O2.

**Going back** is the same way round: the worker first, then the website, then the API. What still waits in `mail_queue` as `waiter.places_back` is then lost, as above.

## Organizers

| Tool | What it does | Where |
|---|---|---|
| Change the date | Moves an event that is on sale, tells every buyer once, and lets them give their tickets back | The event's page, "Date" |
| Delete a draft | Takes away what was never on sale, also the first date of a series | The page of a draft |
| Make a copy | Opens the form with everything but the day, performers and sponsors too | The event's page, and the list of events |
| Box office | Sells for cash, UPI or card, or gives tickets away. Prints them, cancels them, and counts the till | Events, "Box office" |

### O1. Changing the date of an event that is on sale
- **Decision:** `PUT /v1/events/:id/date` takes a new start, and if wanted a new end and new doors. What is left out goes along by as much, and so does the end of sales. The opening of sales stays, because it was announced as a time of its own.
  - **Who:** `catalog.write` and `order.refund` together, as for cancelling. From that moment every buyer can ask for money. So an event manager cannot do it alone (assumption, the owner may see it differently). An API key cannot, whatever its permissions (`event.move_needs_person`), as for cancelling (D24 in `phase-5.5.md`): one call writes to every buyer and opens a way for all of them to have their money back, and a key that has leaked must not be able to make it.
  - **What cannot be moved:** a draft (it is changed like any draft), an event that has started, is cancelled or was stopped by Kataar, and a pass, which has no date of its own. A date of a series cannot be moved onto another date's start (`series.same_start`). Another venue is refused, because the body has no field for it.
  - **An earlier start needs 24 hours' notice** (`event.moved_too_soon`). Whoever hears too late misses it, and the right to give the ticket back ends with the new start. A later start needs none, because an evening with rain begins two hours later.
  - **Three moves in 24 hours** and no more (`event.moved_too_often`, which says when it is possible again), because each one writes to everybody. The same move sent again does not count.
  - **Batches stay when they were announced,** and one that has not opened online must still fit before the new end of sales, also when the door has sold tickets of it. Otherwise the move is refused and says which one it is (`batch.cannot_follow`, D2 in `phase-5.5.md`). The question before a move says that batches keep their times.
  - **What follows by itself:** the store, Explore, tickets with their entry codes, a payout that waits for the end, and the waiting room, whose rules are sent to the gate again. So do the hearts of buyers, whoever waits for places (their mail names the day that counts), and the calendar file. All of them read the event when they are asked.
- **Every move is a row in `event_moves`:** the old start, and when it was moved. The ticket, the letter and the right to give back all come from it. So does the payout, from the old end, which the row keeps too. The other way was one column with the last old date. Then a second move would hide the first from somebody who bought between them.
- **The money waits for the latest end that was ever said,** and then for the usual two days. Otherwise somebody could sell a festival of next month, move it to this week, be paid, and never hold it. So a move to an earlier day brings no payout forward, and neither does a festival that is made shorter.
- **A pass follows its dates.** When a date moves beyond the first or the last day of a pass, the pass grows to it in the same transaction (`event.pass_followed`): until its end it shows a code and stands under what is coming, and after it the pass is paid out. It never gets shorter, since its money must not leave sooner either. Its buyers have no right to give the pass back for that. They can still come on every date, and hear of the one that moved. A move is refused when the pass cannot follow, because its sales would open after its first date or it would last more than a year (`series.pass_cannot_follow`), or because a batch of it could never open (`batch.cannot_follow`, which says that it is the pass).
- **Passes are locked before dates, everywhere:** an order of a pass locks the pass, and then a date through the row of its mail. If a move, a cancellation or a stop took the date first, the two could wait for each other until the database ends one of them. While an order of the pass is being written, a move and the cancellation of a date wait for two seconds at most, and then answer `busy.retry`. Otherwise every buyer after them would wait as well.
- **Nobody falls in between.** The move locks the event. A booking that is being written is waited for, and its buyer is told. Whoever held places before the move and pays after it is told too, since they chose the old date.
- **Twice is once.** The same date sent again changes nothing. With an old `version` it is refused (`event.changed`).
- **Limits:** a page that was opened before a move can still hold places after it. That buyer has read the old date, gets no mail about the move, and has no right to give the ticket back. The ticket and the mail about the order name the new date. A calendar entry that a buyer has saved does not move by itself. The letter says so and leads to the file, which takes the place of the old entry (B1). Whatever reminds buyers of an event has to read its date when it is due, not when it was asked for.

### O2. Every buyer is told once for each change
- **Decision:** one mail for each person and move, however many orders they have. It waits in `mail_queue`, written in the transaction of the move, and the worker sends it with the retries of every other mail. It names the old and the new date, what the ticket is still worth, and the way to the money.
  - It is written when it goes out. After two moves in a row both mails name the day that counts now. Whoever has no ticket left by then gets none, and neither does anybody when the event is back at its old time. When Kataar has stopped the event since, the letter still names the new date. But it calls no ticket good, and asks them not to travel before they hear from us.
- **Whoever has a pass for all dates hears of a date that is moved, and of one that is cancelled** (`holder.moved`, `holder.date_cancelled`). Their pass stays good for the others and nothing is paid back for one date, so both letters send them to the organizer. This closes what D24 in `phase-5.5.md` had left open.
  - Somebody with a pass and a ticket for that date reads one letter: on a move the one about the ticket, which also speaks of the pass, and on a cancellation the one about their money.
  - Whoever was still paying for a pass while one of its dates changed is told once they have it. The change waits for an order of the pass that is being written, for the moment that takes. So nobody falls between the two.
- **Limit:** a worker that dies between the mail server's yes and taking the row out sends that one mail again after 15 minutes. No mail queue can rule that out. The other order would lose mails.
- **Rolling out: every old worker is stopped before the new API starts,** and the new ones start last, after the website (section 7 above). What is to be sent waits meanwhile. A worker of the version before knows neither these mails nor addresses from the box office. It would take such a row for one that has nothing to tell, and delete it.
- **Nobody moves an event, deletes the draft of a series or sells at the box office before the last old API process is gone.** An old one writes no mail for the holders of a pass when it cancels a date, nor for a buyer whose order it finishes after a move. It does not know `paidBy`, so a sale that was free counts as paid. And it locks the first date of a series, which locks nothing once that one is deleted. "Website after API" keeps people from it, since the buttons come with the website. It does not keep API keys from it: whoever sells with a key has to be told.

### O3. A moved ticket can be given back with one press
- **Decision:** for 7 days after the move, or until the event starts if that is sooner, a buyer gives the whole order back for all that they paid, booking fee included (`POST /v1/store/:store/bookings/:id/return`). The money goes the way of every refund, with the reason `buyer_request`, Kataar gives both of its fees back, and the places are on sale again at once, at the price that counts now (D3 in `phase-5.5.md`). A free order has no money to send, and its places come back too.
- **Alternatives:** asking the organizer, which is what we had, leaves a buyer without a right on the day it matters. Until the old start was the first idea. But an event that is moved from tomorrow to next month would leave them one day, and one that is moved to an earlier day would let them return a ticket after it was used. So the new start is the limit.
- **Not what was paid to the organizer.** Somebody with an account can also pay at the box office. Kataar never had that money, so giving it back here would take the ticket and send nothing. It is refused (`return.paid_outside`), My tickets does not offer it, and the letter says whom to ask.
- **Afterwards** they ask the organizer, whose address is in the letter.
- **Limit:** the order is given back first, and its refund starts right after. If the server dies between the two, the money stays until the daily reconciliation at 3:30 in the morning finds a refund that nobody has started.
- **Whole orders only,** like every refund here.

### O4. A draft can be deleted, also the first date of a series
- **Decision:** `DELETE /v1/events/:id`, for `catalog.write`. Only what was never on sale: anything else is refused (`event.was_on_sale`), and is closed or cancelled instead. Its prices with their batches, performers and sponsors go with it, a video and pictures that nothing else uses are let go, performers take their greetings and links along (D9 in `phase-5.5.md`), and its name stays in the activity (`event.deleted`).
- **A series keeps the id of its first date,** also when that date is gone. So `events.series_id` has no foreign key any more. It is a name that dates share, and the drawn poster of all of them starts from it. What protects it is row security, and that it is only ever written from an event read under it. The other way, giving all dates the id of the next one, would have changed the poster of dates that are on sale, and every address of the series.
- **The lock** of a series took its first row. Now it takes all rows of the series, in the order of their ids. That also holds for changes that were there before, such as cancelling two dates at once. A pass needs at least one date that is not cancelled (`series.pass_needs_a_date`).
- **Undo** saves the same draft again from what was on the screen, with its video. Greetings do not come back, and the question before says so. It has a new id. It is offered only while the API would take it: for a single draft, since a date of a series would have to find its way back into it, and as long as its start, the end of its sales and the end of each batch are still to come.
- **While a new version rolls out,** a server of the version before still locks the first row only. Two people who change the same series in those minutes can miss each other's limit of 60 dates.

### O5. A copy is made in the form
- **Decision:** `/dashboard/shows/new?from=<id>` opens the form filled in, without a day, and saves it with `POST /v1/events` like any new event. Words, type, poster, video, performers and sponsors with their pictures, rules, prices, fewer places than the venue has, times of day and switches come along. Sales, checks, stops and Kataar's decisions do not, because the form never had them. Batches come along with their names, prices and numbers. When they open and end are days, so those are asked for like the day itself.
- **Why no route of its own:** nobody wants a copy that is already saved with the wrong day. It would also be a second place that has to know every field of an event.
- **Of a date of a series** the copy is an event of its own. A pass cannot be copied. An event with prices in another currency than INR is refused, as in the form for drafts.

### O6. The box office holds first, then takes the money
- **Decision:** choose, "Hold", take the money, "Sell". The first press makes the places safe, with the holds that buyers get online. Nobody takes money for a seat that somebody online has just bought.
  - With the keyboard alone a ticket is Enter, Enter. A number before it sells as many, and the arrow keys choose how it was paid. The way that was paid last stays chosen. Afterwards the keyboard is where the next sale begins.
  - A key that is held down holds tickets, and never sells them. The money comes between the two, so the sale takes a press of its own.
  - One ticket is chosen beforehand only when the event has one single section, and that is standing. Otherwise somebody would sell a place that nobody had asked for.
- **It sells on after the start,** when online sales have ended (phase 4, D24), and before the opening. Closing sales closes it too.
- **No fee, nothing in the ledger, no limit per person:** Kataar never sees this money. Buyers read prices with the booking fee everywhere else. The box office shows the organizer's price, which is what has to be in the till.
- **Tickets in batches** cost what the first batch that is not over costs, also before it opens online (D2 in `phase-5.5.md`). The page follows the clock and the count, and sends the total it shows. When the tickets cost more by then, nothing is held, it says why, and the next press takes the new price. The payment, the paper, the order and the till all say what was held.
- **A lost answer never sells twice.** A hold has an `Idempotency-Key` for each try, and a try that is sent again sends the total of the first time, also when the page shows another one by now. If the answer to "Sell" is lost, the tickets may be sold, and only the API knows. So the way of payment, the name and the address can no longer be changed, nothing can be let go, and the one button left is "Ask again". The API answers a repeated sale with the order as it was made, and the page shows the way of payment from there. So page and till never disagree.
- **Limits:**
  - After a reload the page has forgotten a hold that was not sold. Those places come back by themselves when its time runs out. After one in the moment of a lost answer, the sale is under Orders.
  - The page needs a connection. Selling without one belongs to Phase 6 with the scanner.
  - **Mails to typed addresses have no daily cap.** Hold, sell as free and cancel are 3 requests, 2 mails to any address, and the place is free again. At 1,200 requests a minute one key sends about 800 mails a minute. The sender chooses the event's name (160 characters), the venue and its address, and a web address fits into them. A cap has to count mails (sale, cancellation, each move) and not sales. It is a question for the owner.
  - An address that the mail server turns away for now is tried four times, and the confirmations of every store wait for about 3.5 seconds meanwhile.
  - Names and addresses that were typed at the box office stay in `bookings`, and nothing deletes them yet. The mails do not say what to do for whoever never bought anything.

### O7. How it was paid, and the till
- **Decision:** `bookings.paid_by` is cash, UPI, card or free. It is empty for programs that do not say. The first answer counts: a sale that is sent again changes nothing about it. "Free" makes the order cost nothing, so that no report counts money that nobody took.
- **The till** (`GET /v1/reports/till`, for `order.read`) adds up one day in India by way to pay and currency. Money that is given back counts on the day it was given, not on the day of the sale: that is when it leaves the drawer. What an organizer owes for a cancelled event is not in it, since nobody stood at the till for that. What was given back before the event was cancelled stays in it. It is read over the connections for reports, so that it never keeps a sale waiting. With 200,000 bookings of one organization it takes 30 ms without an index of its own.
- **Not built:** an opening balance, one till for each person, and closing a till. The first organizer with two tills will say what is missing.

### O8. A buyer at the door has no account
- **Decision:** a name and an address can be left, and neither has to be (`bookings.buyer_name`, `bookings.buyer_email`). The address gets the ticket, and later a new date, a stop and a cancellation, once for each address and change. No account is made for it, because nobody has shown that it is theirs. So these mails have no link to My tickets, and they send people to the organizer for their money.
- **Whoever leaves no address hears nothing from us.** The question before an event is moved or cancelled counts only those we can write to, and the first one says so, whenever somebody has bought at the box office.
- **Nobody types over an account.** When an organizer confirms what a buyer holds in the store, the typed name and address are left out.
- **Limits:** whoever has an account and also left an address gets a mail for each. A wrong address gets somebody else's ticket number. Nothing caps the mails (O6).

### O9. Taking back what was not paid through Kataar
- **Decision:** `POST /v1/orders/:id/cancel` frees the places and stops the tickets. For a sale at the box office it takes `sale.operate`: whoever may sell may correct a mistake while the person still stands there. The places are on sale at the price that counts now, and a batch does not get them back (D3 in `phase-5.5.md`). A free ticket in a buyer's own account takes `order.refund`.
- **What was paid through Kataar** has to go back through it, and is refused here (`order.paid_through_kataar`). Otherwise tickets could be taken without the money going back.
- **The money** is given back by hand, and the question before it says how much.
- **In the activity** it is `booking.taken_back`, with the amount and the way it was paid: nothing else says who has to answer for that money. `booking.cancelled` stands for an order that went back because its event was cancelled (D24 in `phase-5.5.md`).

### O10. Paper carries a number and no code
- **Decision:** a printed ticket and the mail name the event, the place and the order number, and no entry code. Our codes change every 30 seconds, so that a photo of one is worth nothing. A code that stands still on paper would open the door for every copy of it. There is no scanner yet, so today the number is looked up under Orders.
- **Limit:** the number, 8 characters, is all that paper and mail carry. Whoever reads it on somebody's ticket can say it at the door first. That stays so until there is a scanner.
- **To decide in Phase 6,** together with the scanner: a code on paper that works once, or a list at the door.

### Not checked, and open
- No real printer, neither a roll nor a sheet. A test looks at the page as a browser prints it: the tickets are on it and nothing else.
- No real mail server and no real payment company, as in every phase so far.
- **For the owner:** a daily cap on mails to typed addresses (O6); whether an event manager may move a date without `order.refund`; whether 7 days are right.
