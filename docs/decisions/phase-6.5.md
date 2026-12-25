# Phase 6.5 decisions: everyday tools

Started 2026-12-25. What people need besides buying and selling. The buyers' half is built.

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
API process (`common/cache/shared-answers.ts`), so a crowd in front of a sold out event takes one connection and not one each.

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

**Going back** is the same way round: the worker first, then the website, then the API. What still waits in `mail_queue` as `waiter.places_back` is then lost, as above.
