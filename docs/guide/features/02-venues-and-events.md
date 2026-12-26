# Venues and events

A **venue** is a place with sections, rows and seats. An **event** is one show in that place, on one date, with prices. This chapter shows how an organizer gets from an empty hall to an event that Asha
can buy, and why some things can never change after that moment.

## What people see

The theatre Rang Bhavan wants to sell one evening of Qawwali.

1. **The hall, once.** The organizer types the sections: "Stalls centre, 12 rows, the first with 12 seats", "Circle left, 7 rows". A section without seats is a standing section with a number of places.
2. **The map, if they want one.** They drag each section to its place around the stage, turn it and bend it. They can also leave the map out. Buyers then choose from a list of sections.
3. **The place.** An address, a point on the map of the city, and the gates: "Gate 2 is for the Circle".
4. **The event.** What it is ("Ghazal and Sufi"), the date, the price of each section, a poster. All of that is a **draft**: only the organization sees it.
5. **"Put on sale".** From that second Asha can open the page, see about 1,000 seats, and take seat B12 for ₹500.
6. **Afterwards** they can still change the description, the poster or a gate. They cannot change the price of B12 or the name of the event.

## The idea in one picture

An event has very few states. Everything else ("cancelled", "stopped by Kataar", "over") is a second column beside the state, or is worked out from the clock.

```mermaid
stateDiagram-v2
  [*] --> draft: create
  draft --> draft: change anything
  draft --> [*]: delete
  draft --> on_sale: publish, which stocks the seats
  on_sale --> closed: close sales
  closed --> on_sale: reopen sales
  on_sale --> closed: cancel, for good
  closed --> closed: cancel, for good
```

The arrow in the middle is the important one. Before it, nobody depends on the event. After it, somebody may have paid.

## How it works, step by step

### 1. The hall

`POST /v1/venues` goes to `VenuesService.create` in `apps/api/src/modules/catalog/services/venues.service.ts`. First plain functions in `apps/api/src/modules/catalog/domain/seat-layout.ts` check the hall:

- every section has a name of its own, and every row in it a label of its own;
- a row has 1 to 200 seats, and the venue at most 200,000 places;
- the map is there for all sections or for none.

Then one **transaction** (a group of changes that happen all together or not at all) writes the venue, its sections and one row for each seat. Seats go in 5,000 at a time, because one statement in Postgres
can carry at most 65,535 values and a seat needs four.

A seat is a row label and a number: "B" and "12". It has no price and no state. The same seat is used by every event in this hall.

### 2. The seat map: what is stored, and what is worked out

This is the part that surprises people. **The place of a seat is not stored anywhere.** For each section we store one small object, its `Placement`:

| Stored for a section | Meaning |
|---|---|
| `x`, `y` | The middle of its front row. One unit is the width of one seat |
| `rotation` | How far it is turned, in degrees |
| `curveRadius` | How strongly its rows bend around the stage. Left out: straight rows |
| `width`, `depth` | Only for standing sections, which have no rows to take a size from |

For the stage we store a label, a shape and a size. That is all. Everything else is worked out in the browser from the rows: where each seat stands, the outline of the section, and which seat is under the mouse.
This is the real function, from `apps/web/src/common/helpers/seat-geometry.ts`:

```ts
export const ROW_PITCH = 1.2;
// ...
export const seatPosition = (
  placement: Placement,
  rows: SeatMapRow[],
  row: number,
  seat: number,
): Point & { rotation: number } => {
  const middleSeat = ((rows[row]?.seats ?? 1) - 1) / 2;
  return pointInSection(placement, seat - middleSeat, row * ROW_PITCH);
};
```

**Seat B12, by hand.** Row B is the second row, so it stands 1.2 seat widths behind the front row. It has 13 seats, so its middle is seat 7, and seat 12 is 5 to the side. With straight rows, B12 is at
"5 to the side, 1.2 back" from the front of its section. When the rows bend, `pointInSection` turns "5 to the side" into an angle on a circle.

It works in the other direction too. To find the seat under the mouse, the same file solves the formula backwards. It does not go through the seats, so a hall with 50,000 seats answers as fast as one with 50.

The map can change at any time, also while an event is on sale: `PUT /v1/venues/:id/map` writes new placements and nothing else. No seat becomes another seat, so no ticket changes.

### 3. Gates and the place on the map

`PUT /v1/venues/:id/place` replaces the address, the point and the list of gates as a whole. A section belongs to one gate at most (`apps/api/src/modules/catalog/domain/venue-gates.ts`). A ticket does
not store its gate. It looks it up when somebody opens the ticket. So when the organizer moves the Circle from gate 2 to gate 3 on the evening itself, every ticket that is already sold shows gate 3.

The point is two numbers, latitude and longitude. From it the page makes a plain link to a map app. No key and no map on our page is needed. If a gate is more than 5 km away from the venue, the form asks
"Is this right?", because that is almost always a wrong paste.

### 4. What kind of event it is

The organizer chooses a **type**, for example `garba` or `matches`. There are 62 of them, in `packages/shared/src/constants/event-types.ts`. The **category** ("Music", "Sports") is what visitors browse by, and
nobody has to choose it: it follows from the type (`classify` in `apps/api/src/modules/catalog/domain/event-kind.ts`). A request that sends a type and a category that contradicts it is refused.

Seven types also show in a second category: a garba night stands under festivals and under dance. That second category is not stored. It is looked up when Explore asks.

When nothing fits, the organizer writes a word of their own. Buyers never see it. We read it to learn which type is missing.

### 5. The draft

`POST /v1/events` goes to `EventsService.create` in `apps/api/src/modules/catalog/services/events.service.ts`. The important rule about prices is short: **every section has exactly one ticket type, and all are in
one currency** (`apps/api/src/modules/catalog/domain/event-sections.ts`). So there is never a seat without a price.

A draft is changed as a whole with `PUT /v1/events/:id`. The request sends the `version` that the person has seen. The version is a **hash** (a short fingerprint) of everything in the event. If somebody
else saved in the meantime, the fingerprint is another one, and the answer is 409 `event.changed`. So two people never overwrite each other without knowing.

### 6. Publishing: one transaction

`POST /v1/events/:id/publish` is the moment where a plan becomes stock. In `apps/api/src/modules/catalog/services/event-sales.service.ts`:

```ts
private async publishDraft(tx, principal, draft, status, now): Promise<void> {
  const { id, onExplore, ticketTypes } = draft;
  const { orgId } = principal;
  // A draft may have waited past its own start, or past its early bird
  assertStillToCome(draft, now);
  assertBatchesFit(ticketTypes, draft, now);
  await tx.update(events).set({ status, publishedAt: now }).where(eq(events.id, id));
  await this.inventory.stockEvent(tx, orgId, id);
  if (onExplore) {
    await this.checks.requestCheck(tx, orgId, id);
  }
  await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_PUBLISHED, id);
}
```

(The types of the parameters are left out here.) `stockEvent` is the heart. It is one statement in `apps/api/src/modules/inventory/services/inventory.service.ts` that makes one row for each seat **of this event**:

```sql
insert into event_seats (org_id, event_id, seat_id, section_id, ticket_type_id, seat_index)
select ${orgId}::uuid, ${eventId}::uuid, seat.id, seat.section_id, priced.ticket_type_id,
  row_number() over (order by seat.section_id, seat.id) - 1
from venue_seats seat
join event_sections priced on priced.section_id = seat.section_id and priced.event_id = ${eventId}::uuid
```

`venue_seats` says "this hall has a B12". `event_seats` says "B12 on this evening is available". The number `seat_index` counts the seats of the event from 0. It never changes, and it is the seat's place in the
[live seat map](07-live-seat-map.md).

A standing section gets no rows for places. It gets a few counters, called buckets, of about 250 places each. [Holding seats](03-holding-seats.md) explains why there are several.

If anything in this transaction fails, the event is still a draft with no seats. There is no moment in which an event is on sale and has nothing to sell.

### 7. After that: what can still change

The rule behind the list: **what a buyer decided by stays. What only helps them can change.**

| Can change on sale | Cannot change on sale |
|---|---|
| Description, poster, video, performers, sponsors | The name: it is printed on tickets that are sold |
| Type, ages, languages, terms (Activity keeps the old ones) | The venue and its seats |
| Address, gates, seat map | Which section has which ticket type |
| Whether it shows on Explore | The price of a ticket that has one price |
| The opening of sales, until they have opened | How long a hold lasts and how many tickets one hold takes |
| Batches (early bird prices) that have not opened yet | The name and price of a batch that has opened |
| The end, once, if nobody had said it or it was a guess | An end that buyers already know |
| The date, but only through "move", which tells every buyer | The date in silence |

Each change has a small route of its own, such as `PUT /v1/events/:id/description`. There is no general "change the event" for an event on sale, so nothing can slip through it. Moving and cancelling are in
[dates, passes and changes](12-dates-passes-and-changes.md).

## The data

| Table | Columns that matter | Why |
|---|---|---|
| `venues` | `capacity`, `timezone`, `latitude`, `longitude`, `stage` | The time zone belongs to the place. "8 pm" means 8 pm there |
| `venue_sections` | `kind` (`reserved` or `general_admission`), `capacity`, `placement`, `gate_id` | One `placement` for a section is the whole map |
| `venue_seats` | `section_id`, `row_label`, `seat_number` | The seats of the hall. Never changed after the hall is saved |
| `venue_gates` | `name`, the point, `note` | Replaced as a whole list |
| `events` | `status`, `starts_at`, `ends_at`, `sales_open_at`, `type`, `category`, `cancelled_at`, `stopped_because` | One row is one show on one date |
| `ticket_types` | `price_minor`, `currency` | ₹500 is stored as 50000 paise, a whole number |
| `event_sections` | key: event and section; `ticket_type_id`, `places` | Which section costs what. `places` sells fewer places of a standing section |
| `event_seats` | key: event and seat; `seat_index`, `status`, `hold_id`, `booking_id` | The stock. Made by publishing |

Three details to know:

- **The key of `event_seats` is its only index** (an index is a sorted list that the database uses to find rows). Under load, a second index made the database read all 50,000 seats of a new event for one hold,
  because it had no statistics about that event yet. It also made each update dearer. Both extra indexes were taken out (`docs/decisions/phase-1.md`, D18).
- **Foreign keys carry the organization.** A foreign key is the rule "this id must exist over there". Ours say "this venue id, in this organization". So an event can never point at the hall of another organizer,
  also when somebody forgets to check it in the code.
- **The database repeats the rules of a seat.** "Held" needs a hold, and "sold" needs a booking. A row that breaks this is refused, whatever the code does.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| Two people change the same draft | The second gets 409 `event.changed` and sees the new state first | `assertIsLatestVersion` in `apps/api/src/modules/catalog/domain/event-state.ts` |
| Somebody changes a draft while a colleague publishes it | The change waits for the lock, then finds that it is no draft any more: 409 `event.not_draft` | `apps/api/src/modules/catalog/services/setups.service.ts` |
| "Put on sale" is pressed twice | The second gets 409 `event.not_draft`. The seats are made once | `nextStatusOnPublish` |
| The process dies while it makes 50,000 seats | Postgres undoes everything. The event is a draft as before | One transaction in `EventSalesService.publish` |
| A draft waited so long that its start has passed | It is not put on sale | `apps/api/src/modules/catalog/domain/event-times.ts` |
| Two people save the map of a hall in the same moment | The second is not kept waiting: 409 `busy.retry` | `lockVenue` in `apps/api/src/modules/catalog/repositories/venues.ts` |
| Only half of the sections are on the map | Refused: `venue.map_incomplete`. Half a map would hide sections that are for sale | `apps/api/src/modules/catalog/domain/seat-layout.ts` |
| An organizer whose event Kataar has stopped publishes a copy of it | Refused as long as the other one is stopped | `assertNothingStopped` in `EventSalesService` |
| Buyers hold seats while the organizer changes the description | Neither waits for the other. The change takes a lock that leaves the key of the event free, and a hold needs only the key | `SetupsService.lock` with `FOR NO KEY UPDATE` |

## Why this way, and not the popular other way

### A seat map as one JSON or SVG file

Many seat maps are one drawing: an SVG file, in which every seat is a small circle with an id.

- **What is good about it:** a designer can draw any shape, and the browser shows it without any code of ours.
- **Why not a file with positions:** 50,000 stored positions are a large download that repeats one formula, and the same formula run backwards finds the seat under a finger without a search
  (`docs/decisions/phase-3.md`, D24).
- **Why not an SVG for buyers:** that would be 50,000 elements on the page. Buyers get a map drawn by the graphics card (PixiJS, D25 there). The editor of the organizer is SVG, because a person there moves 72 sections and
  not 50,000 seats (`docs/decisions/phase-4.md`, D38).
- **What the code gains besides:** a drawing and a list of seats are two truths, and somebody can change one of them alone. Here the rows are the only truth, and the drawing follows from them. We did not write that down as a reason.
- **What it costs:** a row with a gap in it, or one that bends unevenly, cannot be described.
- **When we would:** nothing is written down. When many halls have walls, stairs and rows with gaps that people must see to find their way, a drawing behind the seats would be the next step.

Measured: 50,544 seats in 72 sections, zoomed at 59.7 pictures a second and dragged at 60. That was in Chrome on an Apple M4 Pro laptop with the processor slowed down four times (`docs/benchmarks/phase-3.md`).

### Making a seat's row at its first sale

Why write 50,000 rows for an event that may sell 300?

- **What is good about it:** publishing is instant, and the table stays small.
- **Why not:** two people who touch B12 for the first time in the same moment would both try to make its row, in the very second when everybody comes. And nobody could count what is free by looking at one table.
  With the rows there from the beginning, taking a seat is always the same thing: change a row that exists.
- **The other idea, a job after publishing,** has a gap in it: an event that is on sale and has no seats. Then we would need a fourth state, "getting ready", and a page for it.
- **When we would:** with more than a few hundred thousand seats in one event (`docs/decisions/phase-1.md`, D3).

### Letting organizers change everything at any time

- **What is good about it:** no organizer ever reads "this cannot be changed".
- **Why not:** people bought at that date and price (`docs/decisions/phase-4.md`, D19). Asha paid ₹500 for a show on Saturday at 8 pm. If a form can quietly turn that into Sunday, she has bought something else, and she finds out at the door. So the date has a door of its own: "move" tells
  every buyer and lets them give their tickets back.
- **When we would:** one thing at a time, with a small route of its own, as soon as it is clear who has to be told. The end, the batches and the date were opened that way, one after the other.

### A price for each seat

- **What is good about it:** row A can cost more than row B without being a section of its own.
- **Why not:** then somebody has to send and store 50,000 prices, and most halls sell by section. Whoever wants a dear front row makes it a section.
- **When we would:** when organizers ask for price zones inside a section (`docs/decisions/phase-1.md`, D1).

## Limits today

- The name, the city, the time zone and the seats of a hall cannot change after it is saved, and a hall cannot be deleted. Whoever built it differently makes a new one.
- There are no price zones inside a section, and only a standing section can sell fewer places than it has.
- Of two people who change the map or the gates of a hall one after the other, the later one wins, and nobody is told. Events have a version for this, halls do not.
- "Put on sale" on the page of a draft sends no version. Whoever presses it accepts what is saved at that moment.
- A buyer can see an old map for up to 5 minutes after a change, because the answer may be kept that long. The list of seats is kept for an hour, and it never changes.
- A row with a gap or an uneven bend cannot be drawn.
- Overlapping sections on a map are a warning in the editor. The API takes them.
- A hall with 200,000 seats is written in one go, which takes a few seconds. Larger ones would need a job in the background.
- The list of halls shows the newest 100.

## Questions you may be asked

**1. What is the difference between `venue_seats` and `event_seats`?**
`venue_seats` is the furniture: this hall has a seat B12. `event_seats` is the stock: seat B12 on Saturday is available, held or sold. One hall has one row for B12, and each published event there adds its own. That way
two shows in the same hall never touch the same row.

**2. Why does publishing write a row for every seat? Isn't that wasteful?**
It is one insert from a select, done once, before the crowd comes. In return the sale only ever changes rows that exist. If the row was made at the first touch, two buyers could both try to make it in the busiest second.
We pay in a quiet minute to be simple in the loud one.

**3. How do you store a seat map for 50,000 seats?**
We store up to six numbers for each section: where its front row is, how it is turned and how it bends, and a size if people stand there. The browser works out every seat from the rows. So the map can never disagree with the seats, and a hall with 72 sections
is 72 small objects.

**4. How do you stop two organizers from overwriting each other?**
Every event has a version, which is a hash of its content. Whoever saves sends the version they have seen. If it is not the current one, they get a 409 and look again. We need no version column and no counter that somebody
could forget to raise, because the hash comes from the content itself.

**5. Can an organizer change the price after the sale has begun?**
Not of a ticket with one price. If prices should rise, they plan batches before: early bird, then regular. A batch that has not opened can still change. A batch that people can buy now keeps its name and price, because buyers have
seen them.

**6. What happens if the server crashes in the middle of publishing?**
The status, the seats, the counters and the entry in the activity are in one transaction. So either all of it is there or nothing is. The organizer sees a draft and presses the button again.

**7. Which lock does a change take, and why not the strongest one?**
A change of an event takes `FOR NO KEY UPDATE`. Two organizers wait for each other. A buyer who takes a seat only needs to know that the event exists, through the foreign key, and that is still allowed. With `FOR UPDATE`, a new
description would stop all sales for a moment. Moving the date does take the strong one, because there we want to wait for bookings that are being written.

**8. How do you make sure that one tenant never uses another tenant's venue?**
Twice. Row-level security means that the database shows a query only the rows of its own organization. But checks of foreign keys do not go through that. So the foreign keys from an event to its venue hold the organization
too. A wrong id is refused by the database, even with a fault in our code.

## Read the code in this order

1. `apps/api/src/common/db/schema/catalog.ts`: the tables. Everything else is about filling them.
2. `apps/api/src/modules/catalog/domain/seat-layout.ts`: the rules of a hall, as plain functions.
3. `apps/api/src/modules/catalog/services/venues.service.ts`: create, change the map, change the place.
4. `packages/shared/src/contracts/seat-map.ts`: the few numbers that are a map.
5. `apps/web/src/common/helpers/seat-geometry.ts`: from those numbers to 50,000 seats, and back from a point to a seat.
6. `apps/api/src/modules/catalog/services/events.service.ts`: how a draft is made and changed.
7. `apps/api/src/modules/catalog/services/event-sales.service.ts`: publishing, in one transaction.
8. `apps/api/src/modules/inventory/services/inventory.service.ts`: `stockEvent`, which makes the seats.
9. `apps/api/src/modules/catalog/services/setups.service.ts`: the locks, and one change for many dates.
10. `apps/api/test/catalog.e2e.test.ts`: every rule of this chapter as a test.
