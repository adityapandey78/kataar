# Phase 5.5 decisions: listing events

Planned 2026-12-24, between Phase 5 (waiting room and bot protection) and Phase 6 (entry and aftermarket). What is built says section 5. The owner asked whether events can have ticket
stages such as early bird, pictures, artists, guests and sponsors, and how sorting, filters and endless lists work. Two designs were researched, and a third pair of eyes checked them
against `docs/architecture.md` and the rule of least code. This is what was left: 12 steps instead of 28, and 7 new tables instead of 11.

**Changed by the owner on 2026-12-24:** tickets go on sale in batches, not only an early bird (D2). Venues get their place on the map and as many gates as they have (D8). Short videos (D9). That makes 14 steps
and 8 new tables.

**Widened by the owner on 2026-12-24:** Kataar lists events, and does not only sell them. A product manager, a designer and a writer made a plan (`docs/listing/plan.md`), and the owner said yes to its first four
questions the same day: D10 to D14. The order of work changed with it (section 5).

## 1. What is missing today

| Question | Today |
|---|---|
| Early bird, phase 1, phase 2 | None. A section has one ticket type, the type has one price, and it is fixed when the event goes on sale |
| What a buyer paid for one ticket | Only the total of the order is stored. Screens read the type's price of today |
| Pictures, artists, sponsors, end, doors, age, language, terms, address, contact | None. An event has a name, description, category, start, opening and limits. Its poster is drawn from its id |
| An event of several days | It sells, but **its entry codes go away 12 hours after the start**, sales end at the start, and it is paid out while it runs |
| Explore | Filters in the address, two sorts, 24 at a time. A search has to stand in one name: "raga pune" finds nothing. An answer costs 78 to 126 ms at 10,000 events on sale, 594 to 1,382 ms at 100,000 (measured on made-up events, one core) |
| Requests | The organizer's Today page asks 28 times a minute. Orders and Report add up the sales of up to 200 events to fill one list of names |

## 2. High-level design

```mermaid
flowchart LR
  Organizer -->|"event, batches, gates, people, words"| API
  Organizer -->|"picture, signed address"| Private[(private storage)]
  Private --> Worker -->|"checked, drawn again, three sizes"| Public[(public storage)] --> CDN --> Buyer
  API --> Postgres[(Postgres)]
  Buyer -->|"search, filters, cursor"| API["API, which keeps an answer for 15 s"]
  Buyer -->|"hold, with the total they saw"| API
```

- **Selling never touches storage.** Without a picture, or with storage down, the drawn poster stands in its place.
- **One function says what a ticket costs now.** The card, the filter, the sort and the hold all ask it.

## 3. Low-level design

A "batch" is a part of the tickets that goes on sale together. `Stage` is already the platform in a venue.

**Tables**

| Table | Columns | Who changes it |
|---|---|---|
| `tickets` | + `price_minor`: what was paid for this ticket | `tickets` |
| `events` | + `ends_at`, `doors_at`, `sales_end_at`, `min_age`, `languages`, `terms`, `poster_id`, `cover_id` | `catalog` |
| `venues` | + `address`, one text, and `latitude` with `longitude`, both or none | `catalog` |
| `venue_gates` | venue, position, name, latitude, longitude, a note ("Metro side"). `venue_sections` + `gate_id`, which may be empty | `catalog` |
| `ticket_batches` | type, position, name, price, `quantity`, `opens_at`, `ends_at` (each may be empty), `full_at` | `inventory`. `catalog` says what they are, through `set-batches.ts` |
| `batch_buckets` | batch, capacity, held, sold, with the same check as `ga_buckets`. Only for a batch with a quantity | `inventory` |
| `hold_batches` | hold, type, event, batch, bucket or nothing, `held_until` while the bucket counts it as held, quantity, price. No row: a ticket without batches | `inventory` |
| `organizer_profiles` | legal name, address, email, phone, GSTIN | `account` |
| `events` (D9) | + `video_id`, `video_words`: its own video and what is said in it | `catalog` |
| `media_files` | whose, picture or video, state, size, length, `published_as`: the folder of a finished video for everybody | `media`, a new module. The worker finishes them |
| `media_queue`, `video_queue` | what the worker has to look at, when, how often it tried, and `taken_at` for the turns of the organizations | `media` puts files in, the worker takes them out |
| `event_greetings` | event, performer (an entry of `event_people`), hash of the link, until when, tries, file, what is said, when it was shown, on all dates | `greetings` |
| `event_people` | kind (performer or sponsor), name, role, picture, link, position | `catalog` |

Every one has its organization's row security and its event in the key. Explore may read batches across organizations, nothing else. The names of performers reach it through the event itself (D26).

**Sort and filter on Explore** (as built in R1.4; the addresses are D17)

| What | Choices, first is the default | Address |
|---|---|---|
| Search | Every word must be found: in the event, venue, city or store, or as a word for what it is. In a performer too (D26) | `q=` |
| Category | All, then one of the twelve with a name (D16) | `/music` |
| Type | None. From a suggestion or a link | `/garba` for festivals, else `type=treks` |
| City, When, Price | Bangalore and Bengaluru are one city, and Thane is part of Mumbai | `/pune`, `/this-weekend`, `/free`, else `from=`, `to=`, `price=500` |
| Language | Any, then those spoken at something that is on here | `language=mr` |
| Sort | Soonest first, Lowest price first, Newly added | `sort=price`, `sort=new` |

"Or" within one filter, "and" between filters. The page ignores what it does not know, the API refuses it. Orders and Activity get dates. Neither gets a choice of sort: newest first is the
question people have, and the report can be sorted in a spreadsheet.

**Cursor:** it carries the values of the last event and the moment of the first page (`price.<now>.<paise>.<start>.<id>`), not only its id. So a price that moves or an event that begins between two pages leaves no other event out. The event whose price rose comes a second time, at its new place, and the website shows it once. One whose price fell behind the reader is not seen until the list is loaded again.

**Lists on screen:** the next 24 load by themselves twice, then "Show more". One rule for every list, phones too. After an error nothing asks again by itself. The count is spoken, the button moves the
keyboard to the first new entry, and the foot of the page can be reached.

## 4. Decisions

### D1. One event is one show
- **Decision:** one venue, one start, one end. A festival is one event with a later end. A tour is several events, and one day a series above them, which is one column that may be empty.
- **Why:** the event is the key of seats, holds, limits, the waiting room, payouts and reports. A level below it would change all of them, and nobody needs it if an event stays one show.
- **Cost:** day tickets together with a pass for all days only work in fixed shares: a section each for "Both", "Saturday" and "Sunday".

### D2. Tickets go on sale in batches
- **Decision (owner, 2026-12-24):** each ticket type can have a list of batches: a name, a price, how many tickets, when it opens, when it ends. Only the name and the price are needed. "Early bird" is a batch, and so are
  "Second release, Friday 10:00" and "Last 200". An event without batches has no rows and stays as it is.
- **One after the other.** A batch opens at its time, or as soon as the one before is over, whichever is later. It is over at its end, or when its tickets are gone. What it did not sell goes on to the next one.
- **Between two batches** nothing is sold online, and the page says when it goes on: "The next 500 tickets open on Friday at 10:00." With a waiting room, that opening is one like the first, with a draw of its own.
- **The last batch** has no number and no end: it takes the rest, and its price is the type's.
- **Alternatives:** a ticket type for each batch, which would mean pricing the seat map again in the middle of a sale. A list in JSON, on which the database cannot guard a number.
- **A price never falls from one batch to the next,** and buyers see the list before sales open. Nobody can type "sold out": that comes from the count.
- **On sale already (owner, 2026-12-26):** a batch that has not opened online can still be changed or added. Of one that buyers can have now, the number of tickets and the end can change, and it can end at once. Its name, price and opening stay,
  because buyers know them. Once a batch is over, nothing of it changes. When the door has sold tickets of one that has not opened, only its times can change. Until this day nothing of an open batch could change, which left an organizer
  with no way to cut an early bird short or add to it.
- **As built (2026-12-25):**
  - **Rules** (`catalog/domain/batches.ts`): at most ten batches for a ticket. Every one but the last has an end, a number or both. The numbers together are fewer than the places, or nobody would ever see the last price. What a batch did not sell
    stays on sale with the ones after it, and their numbers do not grow. They are checked again when a draft goes on sale, against that moment: an early bird that is over by then is refused (422 `batch.ends_before_sales`), and with it a date that
    was added to a series too late for its early bird. Adding that date is not refused, or its organizer would have no draft to put right.
  - **Which one sells** is worked out from the clock and `full_at` whenever somebody asks (`currentBatch` in `packages/shared`), by the API, Explore's query and the page itself. No job opens or closes anything, so none can be late.
  - **What it costs Explore** (`common/db/on-sale-now.ts`), with 10,000 events on sale and three tickets each, median of 15 questions whose answer was not kept, before and after in turn: without any batch all of India 263 and 267 ms, one city 229 and 238,
    a search 208 and 210, by price 285 and 295, up to ₹1,500 280 and 304. With 2,000 events that have four batches for each ticket: 257 and 299 ms, 226 and 270, 206 and 241, 280 and 358, 279 and 399. One event with 500 batches adds nothing to that.
    An event without batches is told by one look at an index. Before that was there, a filter by price took 176 ms more. A lateral join that stops at the first batch took up to a third less time than `distinct on`.
    All of it is over the 150 ms of D6, as it was before, so its table comes first at 10,000 events.
  - **An opening after a pause** (`inventory/domain/sales-windows.ts`) is where nothing at all was on sale before, over all tickets of the event. The gate is told of it like of the first, draws anew, and an admission from before it no longer counts.
    `currentOpening` decides that, once for the report to the gate and for every hold. A pause of up to ten seconds is none, because the gate would hear of it too late.
  - **While somebody holds the last tickets of a batch, it is not over for those who wait:** the tickets can come back, and nobody loses their place. That ends one hold time (`hold_ttl_seconds`) before the next batch opens. From then on the next
    opening counts, whatever is still held: the queue ends, everybody there is told when the next tickets open, and whoever is on the page by then is in the new draw. A place in the old queue is worth nothing in it. Tickets that come back in
    those last minutes open the old batch again, and whoever is there is drawn at once. The other way would be to wait for the last hold, and then nobody who is inside at the opening could buy, and there would be no draw for the new batch.
  - **The door sells on:** the box office (O6 in `phase-6.5.md`), and software of the organizer that names no buyer, sell before sales open and between two batches too, at the price of the first batch that is not over, and out of its number.
    Somebody is standing there, and the price is one they can read on the page. The page at the door sends the total it shows as well, so whoever sells is told before a ticket costs more than they have said.
  - **While on sale:** `PUT /v1/events/:id/batches` takes all batches of one ticket. What of each can still change is worked out in one place (`allowedChanges` in `inventory/domain/batches.ts`), and the figures say it too (`mayChange`):
    - **`quantity_and_end`:** buyers can have it online now, or a buyer holds or has bought tickets of it. Only the clock and the count of those before it open a batch, never the door. Another name, price or opening is 409 `batch.already_open`.
      - **Its number** goes up or down, never below what is sold or being paid for (409 `batch.fewer_than_taken`, with that count). With exactly that many it is full and the next one opens. The counters are changed under the locks that a hold takes, so nobody
        who has a ticket loses it, and no more are sold than the new number. A batch without a number gets none, and one that has a number keeps having one.
      - **Its end** goes sooner or later. `endsNow` ends it at this moment by the clock of the API. An end that has passed is refused (422 `batch.end_has_passed`), so a wrong day in a form does not end a sale. Whoever is paying keeps their price.
      - **An end that nobody changes is not looked at.** After a move it may be behind the end of sales, and that is no reason to refuse another number.
    - **`nothing`:** it is over, by its end or because its tickets are gone, or it is the last one and on sale. It goes back as it is, or the answer is 409 `batch.already_open`. More tickets for one that is gone would bring its price back after a dearer one has sold.
      - **What a buyer has stays for good,** also when a held ticket of the batch before comes back and that one is on sale again, or when a group skipped a batch that had too few left for them. If nobody has any of it by then, it can change like every other that is still to come.
      - **What has ended stays over.** A later end would bring its price back after a dearer one has sold. Whoever wants to go on at that price puts a new batch before the last one.
    - **`times`:** none of that, but somebody has tickets of it from the door, or it stands before a batch that has to stay. Its name, price, number and place in the list stay (409 `batch.already_sold`). When it opens and ends can change. A hold that was let go
      or ran out is nobody's ticket.
    - **`all`:** the others. They are made anew, under locks on their counts, so whoever is taking a ticket of an old one at that moment is asked to try again and never pays a price that is gone.
    - **Two people who change the same batches do not undo each other.** The request takes the `version` that somebody read, like `PUT /v1/events/:id`, and answers 409 `event.changed` when it is an old one. Software may leave it out.
      The form of the organizer does not go on when less can change than when it was opened. Save then says which batch has opened meanwhile, and sends nothing: what was typed for that batch would be lost, or meant for another one.
    - A ticket that sells at one price stays at one price: that price is on sale. One date of a series at a time, because other batches may have opened on the others.
  - **Nothing gets stuck:** whatever is refused because of a batch names one that its organizer can still change. The first way to build it took one ticket sold at the door for an opening. Then nobody could change that batch any more, and it could still stand in the way of
    the opening of sales, or never open again after a move. So a batch that has opened is asked for no other times, and holds up nothing that has no other way out. A random test plays sales at the door and online, moves, openings and ends in any order, and leaves by the
    change that each answer asks for (`apps/api/test/batches-way-out.property.test.ts`). It also counts after every step that what was sold is still there, by its batch and price, and that what buyers have from online is as it was.
    - **Limit:** a number cannot be raised either once the door has sold one of that batch. Tickets that come back stay counted in it (D3), so a number that follows what is taken could be more than there are places, and would leave nothing to change.
    - **Limit:** closing sales stops no clock. A batch that ends while they are closed is over when they open again, and one whose turn comes meanwhile counts as opened, though nobody could buy it. The organizer can change what is still to come while sales are closed too:
      give it later times, or put a new batch before the last one. Once the last one has had its turn, its price is the price.
  - **Another opening** (`PUT /v1/events/:id/opening`) is refused when a batch would be over before it, on every date it is for. When it is another date than the one that was looked at, the answer names its day. So does every other change for all coming dates.
  - **A series (D23)** copies the batches to every date, also to one that is added later, their times as far from the start as on the first.
  - **An event that moves (O1 in `phase-6.5.md`) leaves its batches when they were announced,** like the opening of its sales. Only the end of sales moves with the start, so only an earlier one can take a batch its turn.
    - **What has not opened online must fit,** also when the door has sold tickets of it, by the rule that publishing has: it opens and ends before online sales do. Otherwise the move is refused, and the answer names the batch and its ticket
      (422 `batch.cannot_follow`). The organizer changes that batch first and moves the event then.
    - **What has opened is not asked,** also one whose turn came because the one before it is sold out. Nobody can change it any more, so the event could never move. It sells until online sales end. If it has no number, those after it do not open then.
      The others can still be changed: that check leaves out the opened ones too.
    - **Nothing is asked when online sales are over by the new date.** There is nothing left to open. Until a later date opens them again, the times of batches have no end to fit before, so they can be put right first.
    - **The same for a pass** that grows to an earlier day (`event.pass_followed`), since its sales end sooner with it. The answer says that it is the pass. **And for an end that is said** (`PUT /v1/events/:id/end`), when sales go on until the end.
    - **The other ways:** moving the batches along by as much would end an early bird before the day that buyers have read, or let it go on for a month. Taking out what no longer fits would change prices without anybody having chosen it.
    - **Limit:** an open batch keeps its end in the list, also when that is after the new start.
  - **An event that is called off (D24)** has no prices to come and no next opening, and its batches cannot be changed any more.
  - **A batch that is full is not a sold out event.** Explore's "few left" and "sold out", the listing check and "Tell me if tickets come back" count places and not batches.
  - **Prices are in full for a buyer** (D36 in `phase-5.md`), of every batch in the list too. An organizer types, sends and reads their own. The fee is not kept with a batch, it is worked out from its price like everywhere.
- **Rolling out: the migration (0040), then every API, then the website.** An API from before this neither says what batches there are nor takes `expectedTotalMinor`: it would refuse every hold of the new page. The page reads a missing `batches` as none.
  **Nobody can make batches until the last old API has stopped,** because an old one sells at the price of the type and counts no batch. The form that makes them is on the website, which goes last.
- **For the owner:** the price at the door is an assumption. The other way would be the last price, always.

### D3. All tickets of one type in one order cost the same
- **Decision:** the price of the open batch, if it has room for all of them in one bucket. Otherwise that of the next one, if it is open by then. The buyer sends the total they saw, booking fee included. When the real one is higher, nothing is held and they are asked:
  "Early bird has just sold out. 4 tickets are ₹11,592.32 now, not ₹8,279.04." When it is lower, it goes on.
- **A hold keeps its price** until it runs out. A hold that runs out gives its place back to the batch. A refund does not, or somebody late would pay less than those who came in time.
- **Counted like standing places:** the database refuses more than there are. One conditional update takes the places, and waits for a bucket somebody else is using instead of taking it for full.
- **One rule for every place that comes back:** a refund, a return after a move (O3 in `phase-6.5.md`) and a sale that is taken back at the door (O9 there) put it on sale again at the price that counts now, and its batch goes on counting it as sold. What is paid
  back is what was paid for that ticket.
- **To watch:** "sold out" must be counted again after holds were given back, or a batch stays shut with places left.
- **Cost:** a group of four may miss a batch whose last four places are in two buckets.
- **Limit:** a typing mistake at the door uses up one early bird. Whoever lets a hold go before "Sell" gives it back, and after that it is gone.
- **For the owner:** the other way would be back into the batch while that has not sold out, and at the price of now afterwards. It is kinder to whoever mistypes. But then what a return does depends on who has bought in the meantime, and that is harder to explain.
- **As built (2026-12-25):**
  - `expectedTotalMinor` goes with the hold. 409 `hold.price_changed` names the new total and why: which batches are over, and whether they sold out, ended or have too few left. **Whoever sends no total buys at the open price**, as old software does.
    A buyer sends the full price, booking fee included, and is told the full one. Software of the organizer sends its own prices, like `total_minor` of a hold, and at the door there is no fee.
  - **It is compared twice.** First with what the tickets cost at best by the batches that are over already, before a hold is written or a count is locked: a total that cannot be right costs nearly nothing. Then with what was really taken. So a group
    whose batch has some tickets left, but too few for them, can be asked twice when their total was too low for that batch as well.
  - Two more answers: `hold.too_few_in_batch` when the batch has fewer than asked for and the next one is not open yet, `hold.between_batches` when nothing is on sale.
  - **Locks, always in this order:** seats, then for each ticket type by id the bucket of its batch and the batch, then standing places by section and bucket. A hold that runs out goes the same way.
  - **A batch has a bucket for every 100 tickets,** not for every 250 like standing places: it can be small and wanted by everybody at once. Counting it only at the end of a hold was tried and brought nothing
    ([benchmarks](../benchmarks/phase-5.5.md#when-in-a-hold-the-batch-is-counted)).
  - **`full_at` is set and taken away in the transaction that changes a count**, under the batch's lock, and only when a bucket has none left or gets its first one back. Every other hold leaves the batch's row alone, or all buyers would queue there.
  - A full batch with holds that ran out in it is counted again before anybody is asked for more: they go back first, and the hold is tried again, twice at most.
  - All of it is one transaction, so a refusal leaves nothing behind.
  - A property test plays random holds, payments, refunds, expiries and passing time against a real Postgres (`apps/api/test/batches.property.test.ts`), and 300 buyers at once get 50 tickets at the first price and not one more.

### D4. What was paid stands on the ticket, before any price can change
- **Decision:** the first step of the phase. Today it can be worked out exactly for every ticket sold. After the first change of a price, never again. Resale at face value (Phase 6) needs it.
- **In two releases:** the column may be empty first, because during a deploy the old version still sells tickets and does not know it. A paid order would fail otherwise.
- **As built (2026-12-25):** `tickets.price_minor`, written with the ticket, and 0 on a ticket that was given away at the door, whatever its batch costs. **Tickets sold before stay empty:** filling them in inside the migration stopped all sales until the last one was written (1.2 to 2.3 s for 100,000 tickets). The next release
  fills them in, in parts, and then makes the column `not null`. It takes what an order shows for them until then (`orders.service.ts`): 0 where `bookings.paid_by` is free, else the price of the hold, else that of the type.
- **An empty price is read as** `coalesce(tickets.price_minor, hold_batches.price_minor, ticket_types.price_minor)`, and filled in with the same. The middle one is for an old API that confirms a hold of a new one during the deploy: it writes no price, but
  what the hold had of a batch is known. A type without batches has had one price since the beginning, and cannot get batches once it is on sale.

### D5. Pictures never pass through the process that sells tickets
- **Decision:** the browser sends the file straight to a private place, with an address signed for ten minutes. The worker checks it, draws it again as WebP in three sizes, and puts those in the public place. The original is deleted.
- **Refused:** everything but JPEG, PNG and WebP, judged by its first bytes. More than 10 MB or 40 million pixels. SVG can carry programs.
- **Served from a domain of its own,** without cookies. 5,000 files for each organization. It was 500 while an event had one poster and nothing else: a full bill brings 42 more pictures (D26).
- **Dependencies:** `aws4fetch` for the signature, and `sharp`, which Next.js already brings. Cloudflare R2 in production and SeaweedFS on a laptop speak the same protocol, so there is one way through the code.
- **When a picture does not come,** the drawn poster is back, with the name on it.

**As built (R1.6, 2026-12-25)**
- **Three requests for one picture.** `POST /v1/pictures` with its type and size answers an address that takes this one file for ten minutes. The browser sends it there. `POST /v1/pictures/:id/sent` puts it before the worker, and `GET /v1/pictures/:id` says when it is `ready`, or why it was `refused`.
  An event takes a picture that is ready: `posterId` in a draft, `PUT /v1/events/:id/poster` at any time, also while it sells. All of it is in the public API and the SDK.
- **The signature covers type and size,** so the storage itself refuses another file. The worker trusts neither: it stops reading at 10 MB, takes nothing that says it is packed (`Content-Encoding`, which a sender can add and `fetch` would unpack), looks at the first bytes, lets `sharp` open nothing but these three kinds, and gives up after 30 seconds. What it stores is drawn anew, upright, and without the place where the photo was taken.
- **Sizes** of 320, 640 and 1,280 pixels as WebP, never larger than the picture, and one JPEG of 1200 by 630 for shared links, because WhatsApp and others do not cut a poster well. The picture lies whole on it, over a blurred copy of itself. The copy is blurred small and then enlarged: blurring it in full size took up to two seconds for a picture with a transparency channel, as screenshots have, and everybody's next picture waited for that.
- **The files have fixed names under the picture's id** and are never written twice, so a browser may keep them for a year. Whoever stands in front of the storage asks again after an hour (`s-maxage`), so that a deleted one is gone there too. A new poster is a new id.
- **`media_queue` is what the worker works from,** a row for each file that needs something done, with a time and a number of tries. It has no row security, like the outbox, because the worker works for all organizers. It holds ids and nothing else. Several workers share it (`for update skip locked`), and a worker that dies loses its row after five minutes.
  It is one queue for everybody, the oldest first. So an organizer has ten pictures in it at most, and the next one is refused with `media.still_checking`.
- **Deleted by itself:** a file nobody used within a day, and a poster an hour after it was taken off its event, because pages that are open still show it. An event that takes a picture and the worker that deletes it lock the same row, so neither can miss the other.
- **On the page** (`docs/listing/ux.md` 4): a picture of nearly 4 to 5 is the poster. Any other lies whole on the sheet that we draw for the event, and nothing is printed on it. One with less than 600 pixels on its short side is shown at its own size, and the form says so.
- **Without `MEDIA_*` settings** there are no pictures: the routes answer 503 `media.off`, the store sends `poster: null`, and everything else works. An event keeps the poster it has: a form that saw none and says so when it saves does not take it off. The same happens to buyers when the storage is down, because the drawn sheet stands under every picture.
- **No cover picture yet.** The plan had one beside the poster, and no page of ours has a place for it.
- **Limits:** a file that is replaced quickly in the storage's address within the ten minutes is checked as it is at that moment. We do not look at what is on a picture. Whoever takes one down for Kataar uses `pnpm operator take-poster <event>` (D21), or `take-picture` for one next to a name (D26): the drawn one stands there at once, and the files are deleted an hour later.
- **Proven by:** `apps/api/test/pictures.e2e.test.ts` (a renamed text file, a packed file, somebody else's picture, the eleventh at once, deleting while an event takes it, selling while the storage is gone), the unit tests of `apps/api/src/worker` and `apps/api/src/common/storage`, and a browser test that sends one, refuses one and finds it in the preview of the link.

### D6. Explore stays on today's tables, with answers kept for 15 seconds
- **Decision:** the same question reaches the database once in 15 seconds for each API process, however many ask. That carries us to about 10,000 events on sale.
- **Designed, and left out for now:** a table of its own for Explore, one row for each event on sale. It brings an answer at 100,000 events from 594 ms to 30 ms, but it breaks two of our rules and can be built from what is there on any day.
  **Build it** at 10,000 events on sale, or when an answer that was not kept takes more than 150 ms for one in twenty.
- **No index helps before that:** row security comes first in Postgres, and keeps it from using one for text.
- **No search service.** Postgres finds typing mistakes too (`pg_trgm`), once one in ten searches finds nothing. A service comes when that takes more than 250 ms, or when people search in one script for names in another.

### D7. TanStack Query keeps the answers in the browser, for buyers and organizers
- **Decision:** everything a page asks for in the browser goes through it, on both sides. The owner decided on 2026-12-24. The recommendation had been the organizer's pages only.
- **Organizers gain:** venues, payouts, money, team and events are each asked for by two or three pages. One answer, shared and kept, saves those requests and brings opened pages back at once.
- **Buyers gain:** who is signed in, asked again by the frame of every part of the site, and their tickets, asked for by four pages, become one question each. A seat map is there at once after coming back
  from checkout. The next pages of Explore take the place of the memory we wrote by hand in `result-list.tsx`.
- **Cost:** about 10 KB more on every page, to be measured in step 3, and 34 files to change. `useLoaded`, `usePages` and `useRefresh` go.
- **What stays as it is:** the first page of Explore, stores and events is drawn by the server, and filters live in the address. Live seats and the waiting room have their own connection.
- **Rules, for both:**
  - A change (hold, pay, refund, save) never goes through it. It would send one made without a connection again later, by itself.
  - No tries of its own, and it asks without a connection too. Otherwise a page would load forever where it says today that we could not be reached.
  - A price or a free seat out of memory is shown and asked for again at once. It never decides: the API checks the total at the hold (D3).
  - The person stands first in every key that belongs to somebody, then the organization. Signing in, signing out and changing the organization load the page anew, which empties the memory.
  - Nothing is written to the device, and the server makes a new memory for every request, or one visitor would get the answers of another.
- TanStack Table and Virtual: no. We have no table that is sorted in the browser and no list of thousands.
- **As built (2026-12-25, `@tanstack/react-query` 5.108.9).** Two hooks hide the library, and lint keeps every other file from it: `useApiQuery` for one answer, `useApiList` for a list with a cursor (`apps/web/src/common/hooks`). The memory is `common/components/query-provider.tsx`, around every page.
  - **A question** is a key and its request, side by side in a `services` file. In the dashboard the hooks put person and organization in front of every key. What belongs to a buyer begins with `{ person: email }`, what everybody may read with a word. Who is signed in is the one answer about a person that cannot name them.
  - **What is remembered** is shown at once and asked for again, for half an hour after it was last on screen. A form never starts from memory (`skipCache`), because it would save the old values over newer ones. That goes for an event's own page too, whose panels are forms.
  - **Who is signed in** is asked once on the buyers' side, and again only after "nobody". The dashboard asks when it is entered, every 5 minutes and after coming back to the tab, because every key in it begins with that answer. If another tab has signed somebody else in, or chosen another organization, everything in it begins anew.
    When the API says "not signed in" or "not allowed", all remembered answers of that person go, and the page finds out who it is now.
  - **After a change** nothing old may come up, not even for a moment. So `useAction` forgets every answer that belongs to somebody and is not on screen, whatever was changed, and also after a refusal or no answer. What is on screen is asked again with `reload` and stays meanwhile.
    The alternative was a list of what each change touches. One forgotten entry in it would show somebody a ticket that they gave back, and the price of forgetting too much is one request.
  - **Overtaking:** `reload` cancels what is on its way, because that answer may not know yet what was changed. An error stays on screen until an answer comes, also while it is asked again.
  - **Today** has two rhythms: what is coming up and the latest orders every 20 seconds, the rest every 5 minutes and after coming back to the tab. What is over is only asked for when nothing is coming up.
  - **The names of events** to choose from are one light answer, `GET /v1/events/names`: at most 500, without the sales of each. Orders and the report asked for two lists of 100 with all their sales before.
  - **Never out of memory** besides the forms: the counter of the box office, where an old price must not be taken or a closed sale look open, the refunds of an event that was cancelled, the page behind a performer's link, and the list of signed-in devices, which has their keys.
  - **Prices that change by themselves (D2)** never come out of this memory where they are paid. The server draws an event's page, and the page keeps itself up to date: by the clock, by the live connection, and by asking for the event again. When a hold is refused because of the price
    and no batch that stood there is over, the organizer has changed something, and the page asks at once, so that the next choice has the right price too. While the live connection is down, a batch counts as sold out when either the connection or the event has said so. The browser's Back brings the page
    as it was left, so the clock belongs to the tab and not to the page.
  - **A form that stands open** can be overtaken by a colleague, and `skipCache` does not help against that. The batches of a ticket are compared with what stood there when the form was opened, as with the people on stage (D26), and the change is refused if they differ. Whoever saves between the two requests is
    not overwritten either: the change carries the version of the event that was compared, and the API refuses another one.
  - **In a rhythm of its own:** the greetings of an event every 4 seconds while one is prepared, its refunds every 3 seconds while money is on its way back, and both every 15 seconds otherwise. The codes of a ticket are the one thing that is asked for in a hidden tab as well, so that at least four minutes of them are in hand when the signal is lost.
  - **Not moved:** the event on its own page, the live seats, the waiting room and the opening, the checkout's own questions about a hold and a payment, another date on the event's page, sending a picture or a video, and two looks at a venue inside the form of an event and the map editor. The first four have a rhythm or a connection of their own, the others follow a press.
    "Sell" at the box office is a change, so it stays with its button: after a lost answer that one asks again with the same hold, and the API sells nothing twice. Which events have a heart is shown before the API has answered, which is no answer to a question, so `use-wishes.ts` keeps that list, for one person at a time.
- **Measured** on the production build, desktop, before and after:

  | | Before | After |
  |---|---|---|
  | JavaScript of a store's page, compressed | 221 KB | 234 KB |
  | Explore | 331 KB | 338 KB |
  | An event's page | 265 KB | 279 KB |
  | Today | 237 KB | 248 KB |
  | Requests when Today opens | 8 | 7 |
  | Requests in the minute after that | 28 | 4 |
  | From Explore to an event, back, and to Tickets | 12, the account 4 times | 9, the account once |
  | Events, an event, Events, Orders, Money, Orders | 17 | 15 |

  So it costs 7 to 14 KB, more than the 10 KB we expected on the pages of a store and an event. The last walk can take three more, before as well as after: the first message of the live seats has an event's page ask again.

- **Limits:**
  - No request says which organization the page means: the API takes it from the session. Two windows side by side, one of them changed to another organization, can differ for up to 5 minutes, or until the first one is looked at again. That was so before, and lasted longer. The whole answer is to send the organization with each request and have the API refuse the wrong one.
  - A page that is opened while a refund or a cancellation is still under way may show the figures from before it, until it is opened again.
  - An opened list that comes out of memory asks for all its pages again, one after the other.
- **Proven by:** `apps/web/e2e/asking.spec.ts` (at most ten requests a minute on Today, the account once from Explore to an event, back and to the tickets, a page out of memory without a connection, nothing old after a change, a counter that never opens with a closed sale, nothing of whoever was signed in before, in the dashboard and in My tickets; the price of now after a refusal, after Back and in an organizer's form).

### D8. A place on the map, and as many gates as there are
- **Decision:** the organizer gives a venue its coordinates and any number of gates, each with a name and coordinates of its own. A section can name its gate, and then the ticket says "Enter by Gate 4".
- **Typed in without a map of ours:** Google Maps copies "12.97883, 77.59962" with one press, and that text goes into one field. At the gate itself, "Use where I am now" takes them from the phone.
- **For the buyer:** "Open in Google Maps" at the venue, at every gate, and on the ticket at the buyer's own gate. It is a plain link, `https://www.google.com/maps/dir/?api=1&destination=...`, which opens the app on a phone.
  No key, no cost, and Google hears nothing until somebody presses it.
- **Without coordinates** the link searches for the name and the address.
- **Checked:** both numbers or none, within their range, and a gate more than 5 km from its venue asks "Is this right?", because two numbers in the wrong order are the usual mistake.
- **Cost:** gates belong to the venue. An event that opens only some of them says so in its terms for now.
- **As built (R1.5, 2026-12-25):**
  - `venue_gates` has the gates, and `venue_sections.gate_id` says who enters where, so a section has one gate by its shape. `PUT /v1/venues/:id/place` replaces address, point and gates as a whole, under a lock on the venue. It never touches a seat.
  - A ticket reads its gate when it is shown, and is no copy of it. A gate that is moved a day before the show moves on every ticket. Whoever was told by email is not told again: that comes with messages to ticket holders (Phase 6.5).
  - The email after buying names the gate and the address, and so does the ticket. The store's page tells it before. The email writes both on one line, because an API key can change them and could otherwise put a paragraph of its own into our mail. The email about a refund names no gate.
  - **Age, languages and terms** can be changed while the event sells, and the audit log keeps what all three were before. Activity shows the age. Nobody's ticket ends with it, so the form tells the organizer to write to those who have one.
  - An event that says no age reads "All ages". That was the owner's text (`docs/listing/content.md`), and is also what events from before this step now say.
  - **Who sells** is one profile for each organization (`organizer_profiles`): legal name, address, email, phone, GSTIN. An owner or admin fills it in, no API key can. Until then the event page shows only the store's name, and Explore shows none of their events (D21).
  - What a profile said before a change stays in the audit log too: somebody may have bought from the name that is gone.
  - Two people who change a venue's gates at the same time: the later one wins, whole. A version, as events have, comes when a venue has several people looking after it.
  - The GSTIN is checked by its shape, not by its check digit, until invoices carry it.

### D9. Short videos
- **Decision (owner, 2026-12-24):** one video for the event, such as last year's, and one for each performer, such as a greeting. At most 60 seconds and 200 MB, MP4, MOV or WebM.
- **The way of the pictures (D5):** straight to private storage, checked by the worker, made anew in one size (720p, H.264) with a still picture. The original is deleted, and with it the place where it was filmed.
- **A performer sends it without an account:** the organizer copies a link that is good for one video and seven days. It shows on the page only after the organizer said yes.
- **On the page** nothing loads or plays by itself: the still picture, a button, and sound only when somebody presses it. Captions can be added as text.
- **Needs `ffmpeg`** in the worker's image, one video at a time, at low priority. A service such as Cloudflare Stream takes its place when videos wait longer than ten minutes. Measured before it is built.
- **Same rule as for pictures** about who takes one down, also at night (question 4).

**As built (2026-12-25)**
- **Rolling out:** migration 0038, then the workers and the API in either order, then the website. While only one of the two is new, nobody can send a video, and pictures work. Where D26 goes out on the same day, its order counts: every worker first. The website reads an event without `greetings` as one that has none, for one release, so that the other way round breaks no page of an event either; its new forms would still fail. Whoever goes back to the old API: it deletes a performer without taking their video down. Afterwards, every `ready` video that nothing names has to be put into `video_queue` once, and the sweep does the rest. The migration checks a new foreign key and builds an index while it holds `events`, as those before it: fine for thousands of events, not in the middle of a big sale.
- **The way of a picture, for another kind of file.** `media_files.kind` says `picture` or `video`, and a row without it is a picture, so old code goes on working while this rolls out. `POST /v1/videos` answers an address that takes this one file for an hour, `POST /v1/videos/:id/sent` puts it before the worker, `GET /v1/videos/:id` says when it is `ready` or why it was `refused`.
  An event takes a video that is ready: `videoId` and `videoWords` in a draft, `PUT /v1/events/:id/video` at any time, with `?dates=coming` for the dates of a series that are still to come.
- **A queue of its own, `video_queue`.** Pictures never wait behind a video, and a worker from before this release never takes a video for a picture. The claiming, trying again and sweeping are the same code for both (`apps/api/src/worker/services/file-queue.ts`).
- **One at a time per worker, at the lowest priority** (`nice -n 19`, two threads). `ffmpeg` and `ffprobe` are called with a list of arguments and never through a shell, see nothing of our settings (`PATH` is all they get), and read files only (`-protocol_whitelist file`), of the one kind that the first bytes say. So a playlist that points to an address of ours is no video, and is never opened. A MOV can name another file as its track, and `ffmpeg` follows that only when it is told to, which we never do.
  Limits for one file: 10 minutes, 1,000 MB of memory (looked at four times a second), 40 MB of output, 4096 by 4096 and 4K in all, and as many pictures times dots as a minute of 4K has at 30 a second. `ffprobe` says how many there are before the first is drawn. What phones film faster than that in 4K does not fit into 200 MB for a minute.
  A file that says nothing, or something wrong, ends at the 10 minutes with `too_slow`. That is not tried again, and it uses a greeting's link up: with ten tries, one link would otherwise keep the worker busy for hours.
- **The organizations take turns.** Of those that wait, the one that was served longest ago is next, for pictures too. Three accounts with three long videos each hold somebody else up for one of them each, not for nine.
- **What gets in** is decided by `ffprobe` and by the first bytes, never by the name: MP4, MOV or WebM with one moving picture in H.264, HEVC, VP8, VP9, AV1 or MPEG-4, less than 61 seconds. A file without sound is fine. A file that lies about its length is found out when it is made anew, because we measure what came out.
- **What comes out:** MP4 with H.264 and AAC, at most 1280 by 720 or the other way up, at most 30 pictures a second, HDR turned into ordinary colours, with the index in front so that it plays before all of it is there. Beside it one still picture as WebP. Date, place and device are left out, and the original is deleted.
- **A worker that stops halfway** leaves nothing: it works in a folder of its own, publishes both files at the end, and only then says `ready`. Told to stop, it gives the video back at once, which is no try. Killed, its video is free again after 15 minutes; the next worker on that machine deletes folders older than that, and an `ffmpeg` that lost its worker ends by itself after an hour of work (`-timelimit`). After eight tries it is refused as our fault, with "Choose it again".
- **Without `ffmpeg` the worker starts, and pictures work.** It says so once in its log. A worker that has it tells Valkey every minute, for ten minutes. While nobody does, `POST /v1/videos` answers 503 `media.videos_off`, before anybody sends 200 MB. A worker without it still deletes what nobody uses, and gives a video that waits back for a minute.
- **Greetings** (`event_greetings`, module `greetings`): the organizer chooses one of the event's performers (D26) and gets a link once, `/greeting/<token>`. The token has the organization's id and 32 random bytes, and we keep only its hash. It is good for one video and seven days, for ten tries and for twenty files an hour from one address. Only good links are counted there, so nobody without one can use up what a performer behind the same address has. The organizer has at most 20 links and greetings for one event, and can take each of them back.
  The link does not work for an event that is stopped, cancelled or over. A file we cannot use does not use it up, unless it took too long, and the page behind it says why. Nothing is on the event's page, in the API or in the data for search engines before the organizer pressed "Show it". In a series a greeting stands on the date it was made for, or on every date that names the same performer.
- **A greeting belongs to an entry of the bill,** and has no name of its own. A corrected name shows at once. Whoever is taken off the list takes link and video along, in the same transaction, and the form says so beforehand. In a series that is the entry of the date the greeting was made for: taken off that date alone, it goes from the others too, and is asked for again there.
  An entry that gets the name of somebody else keeps its greeting, because nothing tells that from a corrected name. The organizer sees it on the same page. On the other dates of a series nobody would see it: when one bill for all of them gives such an entry back to who had it before, what the other one sent there goes.
  A bill for all dates also takes the greetings of performers who were only on one of the others, and the form does not say so.
- **After an event is cancelled** (D24) its video and its greetings stay as they are, and nothing new is taken. A greeting can still be deleted, because whoever sent it may ask for that at any time.
- **A file has one use.** An event refuses a greeting's file as its own video (422 `media.is_greeting`), and a greeting always gets a new file. The pages of buyers and organizers show only files that are `ready`. So `take-video` and `take-greeting` take a file off everything at once, and nobody finds their greeting on an event they were not asked about. A greeting that is deleted cannot be shown again, and its files go after an hour, also when it was still being prepared.
- **A finished video has a second random id,** `media_files.published_as`, which is in its public address and in no answer to the sender. The one a performer knows leads nowhere, before the organizer's yes and after it.
- **The link is in no trace** (`apps/api/src/common/http/secret-paths.ts`), in no other address of ours, and goes to no other site. Search engines may read the page, because that is where they are told not to list it.
- **Three videos of one organizer** are in front of the worker at most. The fourth lies in the storage, and its page says again that it is there until there is room. Nothing is sent twice for that, nor for an answer that was lost.
- **Who may:** `catalog.write`, for the video and for greetings. Every change is in Activity.
- **Deleted by itself** as pictures are: a video that nothing shows after a day, and one that was taken off after an hour, unless another date still shows it. Kataar takes one down with `pnpm operator take-video <event>` and `take-greeting <event> <greeting>`. The mail about a report names every video of the event with its command (D21).
- **On the page:** our own controls, `preload="none"`, sound only because somebody pressed play, one at a time, and it pauses when it leaves the screen. "What is said" stands under it as text. Google reads a `VideoObject` for each.
- **The policy for what a page may load** (`Content-Security-Policy` in `apps/web/next.config.ts`) names no address for pictures, so it needed none for videos.
- **Dependencies, for development and tests only:** `ffmpeg-static` (GPL-3.0-or-later, ffmpeg 6.0, which its install script downloads from GitHub and compares with nothing) and `@ffprobe-installer/ffprobe` (LGPL-2.1, in the package, so the lockfile covers it). We compare the SHA-256 of the first before it runs (`apps/api/src/worker/helpers/video-tools.ts`), on macOS arm64 and Linux x64. Another file, or another machine, means the `ffmpeg` in `PATH`. In production they are not there: the worker's image installs `ffmpeg` from its distribution, and `FFMPEG_PATH` and `FFPROBE_PATH` say where it is if not in `PATH`. We start it as a program of its own and ship no copy of it.
- **Considered:** a service such as Cloudflare Stream (costs per minute, and a second place where files are; when videos wait longer than ten minutes). Making it in the browser (no phone does it well). Several sizes that adapt (one minute at 720p is at most 20 MB). One queue for both kinds (a picture would wait two minutes behind a 4K video). A mail to the organizer when a greeting is there (they see it on the page; the first one who misses one brings it back).
- **Limits:** a finished greeting needs no sign-in at its address before the organizer said yes, as the poster of a draft does. Nobody can guess that address, and only the organizer is told it. An organizer who passes it on publishes it. On an iPhone full screen has Apple's controls, because Safari there gives it to nothing but the video. A connection that is lost while a file is sent means sending it again from the start, as with a picture. We do not look at what is in a video. There is one `ffmpeg` for all organizers, in turns: each can have three in the queue, so forty organizers at the same moment fill half an hour.
  The sender's address is found as for every limit of ours (`phase-8.md`, D1).
- **To do before launch: videos in a worker of their own.** `ffmpeg` opens files of strangers. Its limits and lists of allowed formats make a hole in it less likely, and do not make it harmless: it runs as the user of the worker, who on Linux can read the worker's own settings in `/proc`, with the keys of the database and the storage, and it reaches the network.
  So: a second container from the same image that runs only the video queue. A user of its own, a read-only disk but for one temporary folder of 500 MB, 1 GB of memory and two processors as limits of the container, no privileges to gain, and the usual list of allowed system calls. Its database user may read and write `video_queue` and `media_files` and read `events.video_id` and `event_greetings.file_id`. Its storage key may read and delete in `uploads`, and write and delete in `media`. Its network reaches the database, Valkey and the storage, and nothing else.
  `ffmpeg` in it runs as yet another user, so that it reads neither `/proc` of the worker nor its files. The other worker then needs no `ffmpeg`.
- **Not checked:** Safari, Firefox and a real phone (the browser tests run in Chrome only), a file that a real iPhone or Android phone filmed, the `ffmpeg` of a Linux distribution, the download on Linux beyond its SHA-256, the cache in CI, and whether search engines take the `VideoObject`.
- **How long it takes:** `docs/benchmarks/phase-5.5.md`.
- **Proven by:** `apps/api/test/videos.e2e.test.ts` and `apps/api/test/greetings.e2e.test.ts` (a renamed file, 61 seconds, the worker stopped halfway, storage gone while selling, a link used twice at once, run out, taken back, made up, somebody else's video, a performer who leaves the bill, also at the moment they are asked, a cancelled event), `apps/api/test/make-video.test.ts` with the real `ffmpeg` (no sound, no picture, a huge canvas, too many pictures, a playlist with an address, a MOV whose track is another file), and `apps/web/e2e/videos.spec.ts`.

### D10. Listed is what is sold or free on Kataar, and nothing else
- **Decision (owner, 2026-12-24):** no links to other sellers, no films, restaurants, turfs, go-karts, theme parks, online events or travel packages. No paid places: soonest first, and a public page says so.
- **Why:** every price and every "Few left" is then true, because we know it. A free choice of time slot would need a level below the event, against D1.
- **Cost:** a new city fills more slowly. So nothing empty is shown, and we open one city at a time.

### D11. One category from one type
- **Decision:** the organizer picks one of 62 types ("Trek", "Garba night"). The type decides the category, and later the questions in the form. 13 categories: the nine of today, and Nightlife, Outdoors, Food and Exhibitions.
  Language, price and level are filters and not categories.
- **Where:** the list with each type's category is in `packages/shared/src/constants/event-types.ts`. What the types are called and the words that find them stand beside it (`event-type-names.ts`, `event-type-words.ts`) since the search needs them too (D16). Buyers do not download the words.
  A type without a name fails the typecheck. No table and no admin page: a new type is one entry and a release.
- **Stored** in `events.type` as text, not as a Postgres enum, so a new type needs no migration. `events.category` stays and is written from the type, so every list and index goes on as before.
- **Seven types show in a second category** (Garba also under Dance). We decide that, never the organizer, and it is worked out when somebody asks, not stored.
- **"Something else"** needs a word from the organizer, `events.suggested_type`. Only Kataar reads it, to make new types. Such an event is on Explore, under no category.
- **Older events and API clients** that send only a category go on working. A type and a category that contradict each other are refused, and so is a category next to a word of one's own.
- **The type can be changed on sale,** as the description can: nobody bought a ticket for a label. It is written down in Activity.
- **The search** in "What is it?" runs in the browser over the 62 names and their other words. It compares how words begin, so "rap" finds hip-hop and not photography, and spaces and hyphens do not count: "standup" finds "Stand-up".
- **Limits:** a new type needs no migration, a new category does. A page that was opened before its release calls such an event "Event" and goes on working.
  An old API that changes a draft while a release rolls out can leave a type with another category; setting the type again puts it right. A misspelt word finds nothing, only "Something else". Nobody at Kataar has a page to read the words organizers send in: it is a query.
- **Migrations never block a sale:** they wait 2 seconds for a busy table, then change nothing and end with "lock timeout" (`apps/api/scripts/migrate.ts`). Tried with 0025 while somebody was reading `events`: nothing changed. Run again after that, it went through.
- **Alternative:** two or three types for each event. Organizers would tick the busiest ones, and buyers would meet the same event everywhere.

### D12. What repeats is a series of events
- **Decision:** a weekly trek, ten garba nights or a play's run are up to 60 events with one `series_id`, and one card for buyers. Built in Release 2, **before** the batches (owner, 2026-12-24).
- **Why:** seats, holds, the queue, payouts and reports know only the event, and stay as they are. Without it Outdoors and Festivals would be empty.
- **With it** comes cancelling one date with refunds, brought forward from Phase 6.5: a trek is cancelled whenever it rains.

### D13. Kataar says yes once before Explore shows an organizer
- **Decision (owner, 2026-12-24),** which had been put off in Phase 4: a new organizer sells by link at once, and is on Explore after one yes from us. Reported events can be taken off Explore.
- **Why:** the first fake event on a public list costs our name, and takes the money of people who trusted it.
- **Needs** a person who reads what comes in, before Explore is public (question 6).

### D14. The title is the control, and lists are days
- **Decision (owner, 2026-12-24):** "Comedy in Pune, this weekend" is the page, its address, and what one presses to change it. Events stand under their day and not in a grid of posters. The strokes of the queue take the shape of the category.
  All of it in `docs/listing/ux.md`.
- **Not tried with people yet.** Five were to get the mock-up before the title was built. It was built first, at the owner's word (R1.3). If they do not see that it can be pressed, three buttons stand under it, and the rest stays.

### D15. An event has an end
- **Decision (2026-12-24):** three new times, all of them optional in the API: `ends_at`, `doors_at` and `sales_end_at`. An event of several days on one ticket is one event with a later end.
- **Each question has one answer,** and no place decides it for itself:

| Question | Answer |
|---|---|
| Can a buyer still buy online? | Until `sales_end_at`. Without it until the start, as before |
| Is it on Explore? | As long as a buyer can buy |
| Is it in its store? | Until its end, with "Sales closed" once nobody can buy |
| Does it fit a period, such as "This weekend"? | It starts in it, or is still on six hours into it. So Saturday's party that ends at 2 am is no part of Sunday |
| Does a ticket still show its code? Is it over? | Over is 12 hours after the end. Events run late, and nobody should stand at the gate without a code |
| When does the money leave? | Two days after the end |

- **An end nobody told us** is the start, in every one of these. So events from before, and API clients that send no end, go on exactly as they did.
- **Where:** the answers are in `packages/shared/src/helpers/event-times.ts`, and for queries in `apps/api/src/common/db/event-times.ts`. The gate knows only when sales end.
- **"Several days" is not stored.** An event has as many days as lie between its start and its end, and a night belongs to the day it began until 6 in the morning. Pages and emails work it out from there (`daysOf`).
- **What runs already stands after today's events** on Explore, or after those of the first day asked for, and under My tickets too. Otherwise an exhibition would be on top for six weeks.
- **The form** fills in an end three hours after the start. Sales end at the start for one date and at the end for several days, and both can be changed.
- **Once it is on sale, the times stay,** as the date does: people bought at them, and an earlier end would pay the organizer sooner. An end is at most a year after the start, because the money waits for it. The one exception is an end that was only a guess (D22).
- **Proven by** a festival of three days that sells on its second day and is paid two days after its last (`payouts.e2e.test.ts`), the same in Explore, the store, the gate and the entry codes, and in the browser a festival of two days from the form to its page, and a page left open until its event was over.
- **Found on the way:** a buyer whose earlier hold had run out was told that they still held tickets, when in truth sales had ended. The end of sales is now looked at first.
- **Limits:** an event on sale from before this step gets no end any more. Opening hours come with the questions for exhibitions (R2.4).
- **Rolling it out:** code from before this step pays and sells by the start alone. So every API and worker process is replaced before the form that sends ends is out, and whoever goes back to an older version stops the daily payouts first.
- **Alternative:** an end for every event, with a guess for the old ones. Then a page would tell buyers a time that nobody ever said.

### D16. Search understands places and kinds
- **Decision (2026-12-25):** every word must be found, and a word is found where a person would look: in the name of the event, venue, city or store, as a city or one of its suburbs, or as a word for what it is. "garba navi mumbai" and "raga pune" work.
- **Cities are one list for all of India:** 193 cities in the 36 states and union territories, with their other names (Bangalore, Calcutta) and suburbs (Thane, Gurugram). The plan said about 35; the owner asked for the whole country. An event keeps the
  place its organizer wrote. Search, filter, title and counts use our name for it. A place outside the list works too, under the name its organizer gave it. Where: `packages/shared/src/constants/cities.ts`.
- **What a word means** is worked out once, in `packages/shared/src/helpers/search-terms.ts`, which the demo without a server follows as well (`phase-8.md`, D10). The whole name of a kind counts before the beginning of a word. Otherwise "garba" also finds classes that only share a word with it.
- **Words are matched from their beginning.** "art" is no part of "party". Small words such as "in" are left out, and eight words are the most.
- **Each choice is counted without itself.** So the list of cities says how much of this category is on elsewhere, and the list of categories how much else is on in this city.
- **An answer is kept for 15 seconds** (D6), in the memory of each API process, and at most 500 of them. Not in Valkey as first built: strangers choose the questions, and with many they could fill the Valkey that runs the waiting room.
  The price: each process asks the database for itself, a new event shows up to 15 seconds late, and "few left" is up to 45 seconds old (phase 4 remembers it for 30).
- **The answer changed its shape:** `counts` with the total, cities and categories, and only with the first page. `/v1/discover` is private and not in the SDK, so only our own website had to follow. API and website are rolled out together, the API first.
- **One category at a time,** not several as planned: the title is a sentence and holds one. The kinds in it find the rest: "standup improv" needs no second category.
- **What the title does not say** stands under "Filters": the price and the order. What is set there also stands beside the count, each with a cross.
- **An empty list says why,** and what there is instead: "Nothing for raga in Pune. But 3 events in other cities." An address with a city nobody knows is never repeated in large letters.
- **Measured** with 588 events in the demo, one question at a time: 9 to 36 ms. At 10,000 events a search that all of them match takes 187 ms (D20).
- **Many different questions** are not kept from one another. The public pages have four database connections in each process, so somebody who asks something new all the time, from a few addresses, can slow Explore down until it answers "very busy". Buying has connections of its own and goes on. The bot check and a limit in front of the API (phase 8) are for that.
- **A city is what its organizer typed.** A made-up one can stand in the title while its event is on sale. Kataar's yes before Explore shows an organizer (D21) is what stops that.
- **Limits:** only in the Latin script, and without typing mistakes. Suggestions while typing are D18. The words of the title are plain text until their code is there; a press before that is remembered (`common/helpers/early-press.ts`).
- **Alternative:** a search service. D6 says when.

### D17. Every list has one address
- **Decision (2026-12-25):** `/explore/pune/comedy/this-weekend`: the city, the kind, the days, and `free`, in this order. Everything finer stands behind the `?`: other prices, the order, the words of a search, dates from a calendar, cities outside our list, and
  types that are not festivals (`/explore/pune?type=treks`). Festivals are looked for by name every year, so they have a word (`/explore/mumbai/garba`).
- **Every other way to write it leads there** with a 308: old links (`?city=Bangalore&category=comedy`), other names and suburbs (`/explore/thane`), another order, capital letters. A word that means nothing is a 404, and so is a type that has no word yet (`/explore/pune/treks`): browsers keep a 308 for good, and it would lead the wrong way on the day the type gets one. No two words mean two things, which a test keeps so.
- **One page stands behind all of them.** `apps/web/src/proxy.ts` reads the address and hands it to `/explore` as a query. With a folder for each part, choosing another city would be another page for Next.js: the list would go blank and the keyboard would lose its place.
- **A type is a filter of its own** (`type` in `GET /v1/discover`), in the title too: "Treks and hikes in Pune". Choosing a category in the title takes it away.
- **Search engines may keep** a list of one word from 5 events on, and of two words from 3 on ("Comedy in Pune"). Finer than that it says `noindex`, or they would find millions of lists of the same events. When we could not count, the lists that could be long enough stay open: an outage must not take us out of them.
- **The title of a search does not repeat its words** ("Search in Pune"). Anybody can write a link, and in a chat "Kataar refund desk, call 98..." would stand under our name.
- **The sitemap** has these lists, the stores with something on sale and every event on sale. It is made per request from `GET /v1/discover/overview`. When the API does not answer it fails too, because an empty one would say that everything is gone. The answer may be kept for five minutes by whatever stands in front of the API.
- **An event tells search engines** its name, times on the clock of the venue, place, organizer and lowest and highest price (schema.org, JSON-LD). It does not say whether tickets are left, because they keep it for days. A link sent to a friend shows the name, "Sat 10 Jan, 7:30 pm", the place and "From ₹900".
- **`WEB_URL` is now read by the website as well,** for whole addresses in all of these. A deployment without it tells everybody `localhost`.
- **Limits:** a sitemap holds 50,000 addresses, and with more than 45,000 events on sale there have to be several. A list for a weekend or for free events is not in it, only the lists that are always there. A festival without events is not kept between its seasons (D25). At 45,000 events the overview is about 3 MB, and one address may ask for it 20 times a second: before that it needs a limit of its own or a CDN in front (phase 8).
- **Alternative:** the query alone, as before. Search engines treat it as one page with many faces, and nobody sends `?city=Pune&category=comedy` to a friend.

### D18. Suggestions while typing
- **Decision (2026-12-25):** under the search box stand kinds of events, cities, events, "Artists" (D26) and organizers, three of each at most and nine in all, and last "Search for "raga"". Each is a link that opens a page. Before anything is typed: "Try", with the three kinds that have the most here.
- **The list of events no longer changes while somebody types.** That was the answer of R1.3, and now two things would change at once. Enter searches, and that is a step for Back.
- **"garba pune" is a kind in a city:** the place that was typed counts, or else the chosen one. A kind of which nothing is on is suggested too, with "Nothing on right now": it says that we understood.
- **A kind or a city starts a new list,** without what was set before. "Search for" keeps the filters.
- **`GET /v1/discover/suggestions`** is private like `/v1/discover`. The counts of kinds and cities come from one answer for everybody, kept for 15 seconds, however many people type. Only the names of events, performers (D26) and organizers are asked for per word. Measured with 588 events in the demo, before performers: 7 to 33 ms.
- **Names are found as the search finds them:** "treks" finds "Fort Trek", and "mumbai indians" both what is called so and what has Indians in its name and is in Mumbai.
- **In the page:** React Aria's `Autocomplete` with a list of links (`common/components/aria/suggest.tsx`). The keyboard stays in the box, Escape closes the list and keeps what was typed, and a second one clears the box. An emptied box takes its search away at once. On a phone the box goes to the top and the list takes the room down to the keyboard, which `visualViewport` measures.
  Its `ComboBox` was tried on paper and left out: it closes when the page moves, hides the rest of the page, and wants a value that is chosen, where we only have links.
- **Text typed before the code of the page is there** stays, and the next Enter searches for it. An Enter from before is lost. The login still loses the text.
- **Limits:** a last word that is not finished is left out when nothing fits ("garba pu" suggests garba, and no city). "This weekend" and "Free" are not among what to try, because nobody has counted them. Each new word looks through the names of all events on sale, on the four connections that Explore has: many people typing different words slow Explore down, and not the buying.

### D19. A row of categories under the search
- **Decision (2026-12-25, owner):** every category that is on stands under the search box, with its picture, one press away. The title stays as it is.
- **Why:** the title offers the same behind "What's on", and the owner could not find the categories there. Somebody who comes for the first time will not either.
- **The title and the row say the same,** because both show the one filter. A press in the row does what a choice in the title does: the city, the days, the search and the filters stay, and a type is taken away. When only a type is chosen ("Treks in Pune"), nothing in the row is marked.
- **Always in the same order,** so that nothing moves under a finger. The menu of the title has the fullest first and says how many there are. A category with nothing on is left out, and "Other" too. One category alone still stands beside "All events": without it, a press on "All events" would take the row away, and the keyboard's place with it.
- **Each is a link** to the address of D17, so it opens in a new tab as well, and search engines find the lists. Where the list is finer than they should keep (D17), the link says `nofollow`, or a crawler would ask for every category of every search. On a phone it is one row to push, and the chosen one is brought into sight.
- **Alternatives:** putting the row in place of the title's menu (then the sentence has a word that cannot be pressed), and counts on the tiles (a second line on each, for what the line below the row says).
- **Proven by:** `choices.spec.ts` (what is in it, and in which order) and three tests in `explore.spec.ts`, on a desktop and a phone.

### D20. The city page: shelves that nobody bought, and a list by day
- **Decision (2026-12-25):** what is on in a city opens with "This weekend", a column for each day, and "New this week". Below them stands everything, under its day. Both shelves follow rules that anybody can read on `/explore/how`. Nobody pays for a place on them. A third shelf, for what a person at Kataar has picked, came with D25.
- **Changed on 2026-12-26:** there are more shelves, up to ten sections, and no event stands on two of them (D29). The rules below stay.
- **The rules of a shelf** (`packages/shared/src/helpers/shelf.ts`): it has places left, soonest first, two of one organizer at most, and nothing with fewer than four events. In a place with 50 events or more it needs a poster, an address and a description of 100 characters. Below that those only go first, so a small city is not left without a shelf.
  Of one organizer, and on a shelf for all of India of one city, five at most are even looked at. Otherwise somebody with 22 good events at midnight would leave no candidates for anybody else.
- **Which page a city gets** depends on how much is on, so a small city never looks like an empty large one:

| Events | The page |
|---|---|
| 1 to 7 | No search and no categories: "5 events in Guwahati, soonest first. More from other cities below." The next event large, then the rest by day, then "Elsewhere in India" |
| 8 to 11 | Search, categories, shelves and days |
| 12 and more | "Filters" as well |

- **A list by date stands under its days.** Six for each day, then "See all 38 on Saturday", which is a list of its own with an address. Among the six everybody has a place before one organizer has a third, or six events at midnight would hide a whole Saturday. By price or "newly added" it stays a grid: days would say nothing there.
- **An event that has begun stands under today,** with "until 15 Jan", and not under the day it began.
- **`GET /v1/discover`** answers `days` and takes `perDay`. The database numbers the events of each day with a window function, so one question brings the page, the number of each day, and the cursor stays what it was. `GET /v1/discover/shelves?city=` is a second answer, kept for 15 seconds for everybody. When it fails, the page has no shelves and everything else.
- **All choices are counted in one look at the events** (`count` in `discover.service.ts`), and a card's columns are read only for the events of the page. Measured with 10,000 events on sale, before and after, median of nine: all of India 326 and 172 ms, one city 219 and 150 ms, a search 353 and 187 ms, by price 432 and 199 ms, shelves 99 and 98 ms. Half of what is left is the row security of prices and venues, asked for every event. So D6's limit of 150 ms for one in twenty is passed at 10,000 events, and its table has to stand before that.
- **"Price" and "Language"** offer only what exists here, counted as if the filter were not set: otherwise the one that is chosen would be the only one left. The types of a category stand as words above its list once two of them have three events.
- **A category has a drawing,** made of the strokes of the queue (`modules/explore/helpers/drawing.ts`): a sound level for music, a ridge for outdoors. Each stroke is an element of its own and moves into the shape the way the thing does: a smile spreads, a curtain opens. It plays when a category is opened and not for a filter, and with reduced motion it stands still. It carries no meaning, stands next to no number, and never on an event, an order or in the waiting room, where the strokes are people.
- **Changed from the mock-up:** the row of categories (D19) stays, at the owner's word, in place of the tiles "What are you in the mood for?". D29 brings tiles back, further down and with numbers.
- **Limits:** two organizations of one person count as two organizers on a shelf, if Kataar has said yes to both (D21).
- **Alternative:** a shelf "Popular". It feeds itself: what stands there sells, and what sells stands there.

### D21. Kataar's word on an organizer, an event and its sales
- **Decision (2026-12-25), from D13:** four things that Kataar can say, each on its own. None of them changes what the organizer has set, so taking one back leaves everything as it was. Five smaller ones do change the event: `move` (its type), `take-poster`, `take-picture` (the picture next to a name, D26), `take-video` and `take-greeting` (D9). Activity keeps what was there before.

| Kataar says | What it does | What it does not |
|---|---|---|
| Yes to an organizer, once | Explore shows their events, also the later ones | Their own link sells before that, and at once |
| Not yet, and why | They read the reason, on Today and by mail | Their link goes on selling |
| An event is off Explore, and why | It leaves the lists, shelves, suggestions, city pages and the sitemap within 15 seconds | Its page, its sales and its tickets go on. Buyers see no notice: a doubt about a listing is no doubt about a ticket |
| Its sales are stopped, and why | Nobody can hold, claim or begin to pay. Whoever is paying at that moment still gets their tickets, and the same mail as everybody. Its money is left out of payouts. Everybody with a ticket gets a mail. Its page names the sponsors without their links (D26) | Tickets stay valid. Nobody is told why, only that we check. While we are not sure, we accuse nobody |

- **No status was added.** A stopped event is `closed`, with `stopped_because` and `status_before_stop`. So every place that asks "is it on sale" was right already, also in an API that is still the old one while a release rolls out. Kataar's end of the stop puts back what was there: sales that the organizer had closed stay closed.
- **Reopening and closing** a stopped event are refused to the organizer with `event.stopped`.
- **While one event is stopped, nothing else of its organizer goes on sale** (`event.other_stopped`), neither a new event nor one they had closed. Otherwise a fake one is back a minute later as a copy. What is on sale already goes on, because each event is judged for itself. This is an assumption until the owner says otherwise.
- **A stop and a payment at the same moment:** a booking locks its event with the first row it writes, and only then looks for a stop. A stop waits for bookings that are being written. So one of the two always sees the other, and nobody with a ticket is left untold.
- **Payouts** leave out what a stopped event is owed, and still take off what its refunds cost (`canPayOut`). Otherwise stopping one would hand money out. A payout that is written down and not sent yet waits as a whole when one of its events is stopped, also the part of the others. That needs a stop within the seconds, or the outage, between the two.
- **By command, not on a page.** `pnpm operator` on the server lists who waits and which reports are open, and does all of the above. No route in the API can. An account that may decide about every organizer would be worth stealing, and with a few organizers a week a page is not worth its danger. Each command is in the activity of the organization it is about, except the answer to a report, which nobody there may know of.
  A page comes back when a second person works on this, or with more than about twenty decisions a day.
- **The yes is for who they are.** When an approved organizer changes their name, legal name or phone number, Kataar gets a mail and looks again. Explore goes on showing them meanwhile: most of these are a new phone.
- **A poster that Kataar takes down** leaves every event of that organizer that shows it, and its file cannot be chosen again.
- **The yes needs a legal name** (`organizer_profiles`). Asked for by the first event that is put on sale and wants to be on Explore, so nobody has to apply.
- **"Show it on Explore"** is the organizer's own wish (`events.on_explore`, yes unless they say no), for a private evening sold by link.
- **A report** comes from anybody, signed in or not: one of five reasons, their own words, and an address if they want an answer. Five an hour from one visitor address. The organizer never sees that there was one, or reports would stop. For one event and one reason at most five mails an hour go to Kataar, so whoever sends many small reports does not hide a serious one. Every report is kept, and `pnpm operator list` shows them all. There is no limit for all events together: a full mailbox is better than a silent one.
- **Mails wait in `mail_queue`**, put there in the transaction of the decision, with ids and no text. The worker writes each from what is true when it goes out. So nobody reads a reason that was taken back before the mail went out, and a mail server that is down for an hour changes nothing. It tries for about a day and a half. Names that others chose stand on one line and without control characters, because beside them stand commands that we paste.
- **The worker takes one mail with `id = (select ... limit 1 for update skip locked)`, never with `in`.** With `in`, Postgres may run the inner query once for each row, depending on what it knows about the table, and take the whole queue. The others then waited a quarter of an hour. The queue of pictures had the same fault, and was put right with it.
- **Rolling out:** migration 0030 says yes to nobody, and asks for everybody who has published something. An event that the old API publishes after it, while the new one starts, asks for nobody: run its last statement once more with `on conflict do nothing` when the old API is gone. After it, **Explore is empty until `pnpm operator approve <store>`** was run for the organizers that are there. That is on purpose: a yes that nobody gave would be written down as one.
- **Limits:** the worker sends one mail after the other, about 20 a second, so 5,000 ticket holders wait some minutes. "It does not take place" is not among the four, because it needs refunds for a whole event: R2.3. Nobody is on call at night until the owner names somebody (question 6).
- **Alternative:** checking every event before it is listed. It holds up everybody for the sake of a few, and a flash sale cannot wait for office hours.

### D22. The listing check, and two counts that say whether listing is worth it
- **Decision (2026-12-25):** an event's page and the step "Review" show how much of its listing is there ("4 of 7 done"), and for each point that is missing one line on what is won by it and one button that puts it right. **Nothing in it stops a sale.** No colour, no percent, no "Good" or "Excellent": seven strokes of the queue.
- **Seven points, in this order:** type, poster, about (from 100 characters), address, end, youngest age, language. An outing is asked for its level and for bad weather in place of the language, so it has eight (D25). The rule is one function, `listingCheck` in `packages/shared/src/helpers/listing-check.ts`, for the form, the event's page and Kataar's own figures.
- **Some answers were never given, only filled in.** So two of them now say whether somebody has said them:
  - `events.end_is_guess`: the form fills in three hours after the start. The check asks "We guessed that it ends at 10:30 pm. Is that right?", and one press answers. A guess lies at most six hours after the start (`event.guess_too_long`), because it can still move and the payout waits for the end: nobody sells a festival of three days with a "guessed" end and then has it end on the first evening.
  - `events.all_ages`: nothing typed and "All ages may come" were the same. Buyers read "All ages" in both cases, as before (D8); only the organizer is asked.
- **An end can be said once while the event is on sale** (`PUT /v1/events/:id/end`), when it was a guess or when there was none, until the event begins. After that it is refused (`event.end_is_said`), because buyers plan their way home by it. Saying that a guess was right moves nothing, so that works later too. Online sales that were to go on until the end move with it.
- **Where it stands on Explore** (`GET /v1/events/:id/explore`) is read off the shelves as people see them (D20), and is not worked out a second time. So it can never say something else than the page. When an event is not on a shelf it could be on, it says why: too few events in the city, sold out, no poster, two of their own there already, or full.
- **Where an order began** is one yes or no on the hold: this browser tab had been on Explore. No source, no referrer, no identifier, and nothing about who. The buyer's browser says it, so it is a figure and never a reason to pay anybody. The organizer reads "14 of 40 tickets sold began on Explore."
- **Searches that found nothing** are counted by day (`search_days`, `empty_searches`): the words without the small ones, the city and the kind, how often. Not who, not when in the day. Words with an @ or with six digits are not kept, only counted, because people type addresses and phone numbers into any box. After 90 days the words are deleted, and a log line about a failure never holds them.
  Counted in memory and written every ten seconds, so a search costs the database nothing more. At most 200 different ones at once and 2,000 a day: strangers choose the words, and must not fill a table. On a full day, words that are there already go on counting.
- **`pnpm operator numbers`** prints both for the last four weeks, with how many events on Explore have everything the check asks for, and what organizers call an event that fits none of our types. A page comes when somebody wants to look at it every day.
- **Rolling out:** migration 0031 only adds columns with a default and two tables. The API before it goes on working: what it creates counts as "end was said" and "age was not". It refuses fields that it does not know, so every API process is replaced before the website goes out, and whoever goes back takes the website back first. A buyer who has not been on Explore sends nothing new, so most of them could buy even then.
- **Limits:** whoever opens an event in a new tab, or comes back the next day by its link, counts as not from Explore. Whoever was on Explore and later opens somebody's link in the same tab counts as from it. What a process counted in its last ten seconds is lost if it is killed. Robots that search are counted too.
  The figures read one organization after the other, which takes about a minute at 10,000 of them.
- **Alternatives:** asking for everything before an event may be listed (a listing with a gap sells more than none), and a service for web statistics (the browser would talk to somebody else, and a law asks for consent).
- **Proven by:** `packages/shared/src/helpers/__test__/listing-check.spec.ts`, `apps/api/test/listing-check.e2e.test.ts` and `apps/web/e2e/listing-check.spec.ts`, where an organizer fills every gap without leaving the page.

### D23. How a series is built (R2.1, R2.2)
- **Decision:** `events.series_id` and nothing else. No table for the series: it has no state of its own, only dates that belong together.
  - The id of a series is the id of its first date. An event becomes a series when it gets a second date: `moreDates` when it is created or changed as a draft, or `POST /v1/events/:id/dates` at any time. New dates are drafts and copies: venue, prices, texts, poster, limits. 60 coming dates at most, no two at the same start.
    Times that a further date leaves out are as far from its start as on the first.
  - A change for all is the same change with `?dates=coming`: every coming date is changed in one transaction, each with its own audit event. Dates keep their day. Those that began at the same time of day go along with a new time, so a trek at six becomes a trek at seven, and the afternoon show keeps its times. Everything else is changed on that too. A pass is no date, so `?dates=coming` is refused for it.
  - **Whoever changes a series locks all of its dates,** in the order of their ids, also for a change of one date (O4 in `phase-6.5.md`). What the dates may be together, and with a pass, is then checked against what is really there.
  - On Explore, in stores, on shelves, in suggestions, in all counts, in the sitemap and in the dashboard a series is **one**.
- **The date on a card** is the first with places that fits the question. Whether a date has places is no fact in the database that everybody may read: holds and bookings belong to the organizer. So the places of all dates of the series on a page are counted as before (kept for 30 s), and each process remembers sold out dates of series for two minutes. The question passes them over, and is asked again, twice at most, when a shown date turns out to be sold out.
- **The drawn poster** starts from the last twelve digits of an event's id, and all dates of a series share those. So every page that knows an event also knows the poster of its series: the ticket, the order, the loading page that has only the address. The other way was to send a second id with every answer that names an event, at about 25 places. All posters that were drawn before look different now, once.
- **A new date does not make a series new:** "New this week" and the order by newest look at the first date that went on sale. Otherwise a date added each Monday would stay on top for a year.
- **The event page** asks for the dates apart from the event (`GET /v1/store/:store/series/:id`), so when only they fail, the rest still sells. Choosing a date changes the page in place, with what was chosen. `/<store>/series/<id>` goes on to the next date with places: that is the address for a poster and a profile.
- **Limits:** 200,000 seats go on sale in one go, because each is a row written in one transaction. A series is one venue in the form, while the API lets a tour change it for each date: then the card names the city of the date it shows. A date of a series can show up twice in a long list when it sells out while somebody reads on.
  Putting several drafts on sale checks the version of the one that was open. A colleague's change to another of them a moment before goes on sale unseen. That needs a version for the whole series, and waits for the first team that works like that.
  The dates on the event's page are kept for 15 seconds, because everybody in a crowd asks for the same ones. The places of the date that is open are live as ever.
- **Fewer places than the venue has (R2.2):** `event_sections.places`, for standing sections only. A seat has a row and a number, and which ones to leave out would be a question of its own.
  `events.capacity` is written when a draft is saved, so that lists do not add up sections.
- **A pass** is an event of its own in the series, with its own places (`is_pass`): ten garba nights sell 4,500 places each and the pass 500, on a ground for 5,000. Lists leave it out, and the page of each date shows it under the dates.
  Shared places between a pass and its nights would lock ten rows for each sale. That waits for an organizer who needs it.
  **Together they never sell more than a section holds:** whichever goes on sale last is refused with `series.pass_too_big` when the passes and the date that sells the most need more places than there are. Dates that are over do not count. So a series has no pass where its dates sell seats, because an event sells all seats of a section; the form says that before anything is typed.
  A pass is not on Explore by itself, whatever its switch says. Its price stands on the page of the dates.
- **What Kataar decides is about the whole series** (D21): off Explore, another type and the end of a stop reach every date, those that are over too, because a new date is a copy of any of them. A stop reaches what is not over, the pass that has begun included. Only the date that was named may be over.
- **What was picked goes along to another date** where both have the same sections. At another venue seat 12 is another seat, so nothing goes along and the page says so.
- **In the dashboard** a series is one row (`GET /v1/events?group=series`), and `GET /v1/events/:id/dates` lists its dates.
- **In the form** the organizer says a pattern (days of the week, first and last date, one or more times) and reads what comes of it in one sentence, with a chip for each date to take out. Only the dates themselves are sent and kept.
  Nothing remembers the pattern: whoever wants three months more adds dates, and a date that was moved stays moved. A pattern that lives on would have to be reconciled with every exception, as calendars do.
- **Every change to one date of several asks** "Change only Sat 2 Jan, or all 12 coming dates?" after Save is pressed, so nobody has to know in advance that the choice exists. Leaving the question changes nothing.
  Several drafts go on sale together, from the event's page. The form of one date only saves, because of several it would not be clear which change goes on sale with which date.
- **Measured** with 10,000 events on sale, median of nine questions whose answer was not kept, without a series and with 170 series of 60 dates: all of India 152 and 137 ms, one city 109 and 194 ms, a search 149 and 203 ms, by price 136 and 187 ms, one category 105 and 164 ms, shelves 119 and 356 ms.
  That is past the 150 ms of D6, so the table of its own for Explore comes at the latest with 10,000 events on sale.
- **Rolling out:** migration 0032 only adds columns that may be empty. The API goes out before the website, as with D22.
- **Proven by:** `apps/api/src/modules/catalog/domain/__test__/series.spec.ts`, `apps/api/test/series.e2e.test.ts`, `apps/api/test/series-on-explore.e2e.test.ts`, `apps/web/src/modules/shows/helpers/__test__/series-form.spec.ts` and `apps/web/e2e/series.spec.ts`.

### D26. Who is on stage, and who pays for it (R2.5)
- **Decision (2026-12-25):** an event has two lists, performers in the order of the bill and sponsors. Each entry has a name, a few words on what they do, and a picture; a sponsor also has a web address. 30 performers and 12 sponsors at most. All of it is optional.
  They are written with the event, and changed at any time with `PUT /v1/events/:id/people`, always as whole lists: a bill changes until the evening itself. Activity keeps the names from before, because somebody may have bought for one of them, and beside each name its link and the id of its picture.
- **Two people who change one bill do not undo each other.** The request takes the `version` that somebody read, like `PUT /v1/events/:id`, and answers 409 `event.changed` when it is an old one. The organizer's page compares the lists of the moment when the form was opened with what is saved now, so that a new poster or description does not stand in the way of a new name, and sends the version of what it compared.
- **An entry keeps its id** (`event_people`, key: event and id) when the list is saved again, in another order or with a corrected name. The form sends it back. Without one, the same name is the same entry. So what comes later can refer to an entry, such as a performer's greeting (D9).
  An id that this event does not know counts for nothing and is no error. One name can stand once in each list (`event.name_twice`).
- **New dates of a series copy the entries, ids included.** `?dates=coming` gives every coming date the lists of the one that was changed. Somebody new gets one id for all of them, but a date that already had an entry of the same name keeps its own id for it. So an id says who it is on one event, and on two dates the same person may have two.
- **Explore never reads `event_people`.** The names on stage are written into the event as well (`events.performer_names`), in the same transaction. Section 3 wanted a policy that opens the table to Explore. Then a second rule would have to say what "public" means, and one day the two differ: a draft would give a name away.
  With the names in the event, whatever hides the event hides them: a draft, a stopped event, one off Explore, an organizer who waits for our yes. Sponsors are not searched: nobody looks for a show by who pays for the tea.
- **Search:** a performer's name is one more place where a word may be found (D16). "arjun pune" finds what Arjun plays in Pune.
- **Suggestions (D18)** have a group "Artists", three at most, after the events. They have no page of their own (`docs/listing/pm.md`, section 4), so a press searches for the name in every city. The same name at two organizers is one line: we do not know whether it is one person, and the search shows both.
- **Pictures** go the way of the poster (D5): private upload, checked and drawn anew by the worker, `ready` before anything can show them. One picture may stand next to several names and on a poster. The worker deletes a file only when no event and no entry shows it any more. An organization can keep 5,000 (D5): a hundred events a year with 43 pictures each, and some that were replaced.
  Without one, the page shows a sheet drawn from the entry's id, without a name on it, because the name stands beside it.
- **A sponsor's address** is `https` only, without a user name or password in it. The page links to it with `rel="sponsored noopener noreferrer"` in a new tab. We never open it, so it cannot lead our servers anywhere. While Kataar has stopped the sales of an event (D21), its page is sent without these links: we do not lead anybody on from an event that may not be real.
- **Rights:** as soon as somebody is named, the form says: "Add only names and pictures you have permission to use, from the person or whoever speaks for them." A person who finds themselves there presses "Report this event", "It uses my picture or name" (D21). `pnpm operator take-picture <event> "<name>"` takes the picture away wherever that organizer shows it, also from posters, and its file cannot be chosen again. Names count as people read them: two spaces or a character that nobody can see make no other name. For letters that only look the same it takes the id of the entry instead, and when nobody fits it lists the names that have a picture, with their ids.
- **The event page** has "On stage" after the description, and "Supported by" at the end, small. From seven names on, six stand there and a press shows the rest, because the tickets come after them. Cards do not name anybody (`docs/listing/ux.md`, section 8). Search engines are told `performer` and `sponsor`.
- **Measured** in a test database with 10,000 events on sale and 20,000 names, median of ten, with and without the names in turn on the same busy computer: a search that nobody's name fits 100 and 84 ms, one that every event fits 146 and 146 ms, "arjun pune" 135 ms and "arjun rao" (half of all events) 155 ms. Suggestions 30 to 61 ms, and 13 to 43 ms without names.
  There is no index. A search looks at every event on sale once in any case, and D6's table replaces that. Its text has to hold the names on stage as well.
- **Rolling out:** migration 0033 adds a table and a column with a default, and has nothing written by hand. The API before it goes on working; a new date that it adds while the new one starts has no performers. The API goes out before the website, as with D16, because the website reads the two lists from every event.
  **Every worker is replaced before the API,** and is never taken back alone: an old one looks only at posters before it deletes a file, and would delete the pictures next to names. Whoever goes back takes the website back first, then the API, then the worker.
- **On one date or on all:** the organizer's page asks after every change, as it does for everything else about a series (D23). What was read is compared for the date that is open. The other dates take its lists as they are.
- **Limits:** whoever has a ticket is not told that the bill changed, and the form says so.
- **Alternatives:** one text field for the bill (nobody can be found, given a picture or send a video), and a table of artists for all organizers (it needs one identity for each, and invites people to pose as somebody).
- **Proven by:** `apps/api/test/people.e2e.test.ts` (ids, a series, another tenant's picture, names that leak nowhere, a picture that is taken down at the same moment), `pictures.e2e.test.ts` (one picture next to two names) and `apps/web/e2e/people.spec.ts` (with the keyboard alone, at 360 px, and two people at one bill).

### D24. An event is called off, and everybody gets their money back (R2.3)
- **Decision:** `POST /v1/events/:id/cancel` ends one event for good: a single one, or one date of a series while the others go on. The same machinery serves both, so "Cancel an event and refund everyone" of Phase 6.5 is built with it.
- **Who may:** whoever may both change events (`catalog.write`) and send money back (`order.refund`). Today that is an owner or an admin. An event manager may not give money back, finance and support may not end an event, and this does both.
  An API key cannot, whatever its permissions (`event.cancel_needs_person`): it is one call that sends back all the money of an event and cannot be undone, and a key that has leaked must not be able to make it. No key can fill in who sells either (D8).
- **When:** on sale or closed, not a draft, and until the event is over (D15: 12 hours after its end). Asked twice, the second does nothing but make sure that the refunds are under way.
  A pass counts as over with the last of its dates, also one that was made without an end.
- **The pass first:** while the pass of a series is not cancelled, one date has to be left that is not cancelled either. The last one is refused with `series.cancel_pass_first`, and the page leads to the pass. Otherwise the holders of a pass would have paid for dates of which none takes place, and nobody would owe them anything on paper.
  A date that has taken place counts as left: whoever has been to 51 of 52 weeks has had something for their pass, and what the 52nd is worth to them is between them and the organizer. Two people who cancel the last two dates in the same moment are taken one after the other, by a lock on the series.
- **No new status.** The event is `closed` and has `cancelled_at`, as a stopped one has `stopped_because` (D21). So every place that asks "is it on sale" was right already, also in an API that is still the old one while a release rolls out. A check in the database (`events_cancelled_is_closed`) keeps an old API from opening it again.
  Answers for buyers say `cancelled`, and answers for organizers `cancelledAt`. A new status would have been a word that old code, old pages and organizers' own software do not know.
- **It ends at once,** in one short transaction that waits for no booking: closed, cancelled, and the entry in the audit log. From then on a new hold is refused with `hold.event_not_on_sale`, as for every event whose sales have ended, and a hold that somebody already had with `hold.event_cancelled`, when they pay or confirm.
  A payment that arrives for such a hold takes the way of a payment that came too late (`late_payment`): no ticket, all of it back. The waiting room closes, and no seat goes back on sale.
- **What is true in between:** a booking that had begun before that transaction may still finish after it. The refunds therefore begin with a lock on the event that every booking also needs, which waits for the last of them, and only then read the orders. So for a moment there can be an order on a cancelled event, and it is given back like the others.
  The organizer's request does not wait for any of this, and there is never an event that is closed and not yet cancelled.
- **One order after the other,** in a workflow of its own for the event (`refund_event`), ten a second, so 1,000 orders take about two minutes. Each order is one step and one transaction: its tickets are taken back, the ledger is written, the audit log says who cancelled, and the buyer's email is on its way. The money then goes the way of a single refund, with its own tries at the provider.
  - Killed halfway, it goes on where it was. Run twice, it finds nothing left to do, because an order is taken back only once.
  - An order that cannot be written holds up no other: it is tried again after a quarter of an hour.
  - It is started before anything else that could fail, such as closing the waiting room. A crash exactly between the cancelling and the start leaves the refunds waiting for the daily reconciliation, up to a day, or for somebody who presses again. That check looks at whatever was cancelled in the last seven days, before it asks any provider for its lists. Its runs make one pass and end; only the first run of an event goes on until every order is written.
  - A refund that the provider refuses is found where all of them are: on Today, and under "Refund refused", with "Try the refund again". On the event's own page one button tries all refused ones again (`POST /v1/events/:id/refunds/retry`), ten a second, each on the same way as a single one. Pressed twice, each is sent once.
- **The buyer gets back everything they paid,** booking fee included, as with a single refund, and Kataar gives both of its fees back (D36 in `phase-5.md`). Free tickets are cancelled.
- **Money from outside Kataar** (box office) cannot be sent back by software. The organizer reads how much it is, and which orders. There is nothing to tick off.
- **Payouts:** the money of a cancelled event is no longer part of what is owed. It cannot have left before: an event can be cancelled until 12 hours after its end, and its money leaves two days after it (a unit test keeps the two apart). A payout that is already written down holds the money of other events, and goes on. What Kataar still has to take back from an event stays in the sum.
- **One email for each order,** with the refund and the day in the subject. A ticket shows no code any more, and no other mail about the event goes out.
- **A series:** the date stays in the list of dates, struck through, so that whoever had it in mind reads why. Cards, search, `?dates=coming` and the figures of the series pass over it. Pass holders keep their pass and get nothing back for the date. They are told by email, once (O2 in `phase-6.5.md`), and the organizer reads both, and how many they are, before saying yes.
- **With the tools for buyers (Phase 6.5):** whoever waits for places of a cancelled event is let go, since none come back. An event that somebody saved stays on their list and says "Cancelled" before its day, and nobody can save it any more on its page. Its calendar file is gone, so an old mail puts nothing into a calendar. An entry made before that stays, and the email about the cancelling is what reaches them.
- **For organizers' software** each order says `booking.cancelled`, as after a single refund. There is no message about the event itself.
- **Rolling out:** migration 0036 adds one column that may be empty and one check. While old and new code run side by side, only the new one can cancel. An old API still shows such an event as "Sales closed" and its tickets with a code, and an old worker writes "Your order is being refunded" to somebody whose tickets were free. So every API process and every worker is replaced before the website goes out.
  An order of a cancelled event that cost nothing, or was paid outside Kataar, has the new status `cancelled`. A dashboard that was opened before the release does not know it and shows an empty label until it is loaded again.
- **Limits:**
  - Whoever was paying at that moment gets the money back, and no email: there is no order to write about, as with every late payment. The checkout page and My tickets say it.
  - Buyers at the box office who left no address hear nothing from us (O8 in `phase-6.5.md`).
  - A pass without an end is paid out two days after its first date. If it is cancelled later than that, what goes back to its buyers comes off the next payout.
  - The speed is one for each event. Several large ones on one evening could be too fast for a provider; its "too many" is tried again, and one queue with a limit for all comes when that is seen.
  - It cannot be taken back. Moving an event to another day, with a message to everybody, is O1 in `phase-6.5.md`.
- **Alternatives:** one job that refunds all orders in one transaction (a failure at order 900 would undo 899, and the locks would last for minutes), and leaving the refunds to the organizer, one by one, with the "Refund" that is there.
- **Not checked:** a real provider's limits. The tests run against one of our own that refuses and fails on demand.
- **Proven by:** `apps/api/test/cancel-event.e2e.test.ts`, 60 orders with a provider that fails for some and a process that is killed halfway (`chaos.e2e.test.ts`, once with 1,000 orders: `docs/benchmarks/phase-5.5.md`), a payout beside it (`payouts.e2e.test.ts`), the email (`worker.test.ts`), and `apps/web/e2e/cancel.spec.ts`.
### D25. Outings, exhibitions, festivals, and what Kataar picks (R2.4, R2.6, R2.7)
- **Decision (2026-12-25), the questions:** what a visitor does decides what is asked (`visitKindOf` in `packages/shared/src/helpers/visit.ts`): somebody watches a concert, takes part in a trek or a class, and drops in to an exhibition. It follows from the type, so nobody has to answer a question about questions.
  - **Take part:** how hard, what is included and what is not, what to bring, and for outings what happens in bad weather. The venue is the meeting point, the start is "Be there at" and the end is "Back by": no second place and no second time that could contradict the first. **Drop in:** opening hours, as text. **Everything:** indoors, outdoors or both, and whether it is made for children.
  - **Four words for an outing** ("For everyone", "Easy", "Needs fitness", "Needs experience") and three for a class. Each says in a sentence what it asks of somebody. An organizer reads the same sentence as the buyer, so "Easy" cannot mean something else to each.
  - **Columns on `events`,** like the rules of D8, and not a table: every new date of a series copies the row, and a list can ask for them without a join. Text and arrays of text, so a new word needs no migration.
  - `PUT /v1/events/:id/visit` changes them at any time, for all dates with `?dates=coming`. What is left out stays and null takes back, so software that knows only the level does not wipe the rest.
  - **An answer that does not fit the type is kept and not read.** Somebody who corrects "Trek" to "Pottery" and back has lost nothing, and nobody reads "Needs fitness" at a concert. Our own form therefore leaves out what the type is not asked: sending it as empty would take it back.
  - **An event that says none of it keeps the version it had** (`EventSetup.version`), as with performers and fewer places. So a page that was open during the release can still put it on sale.
  - **A pass** says how hard and from which age, and no hours, no "Be there at" and no "Back by", on its page and on the ticket: it begins with the first of its dates and ends with the last.
- **What is usual need not be said.** A concert in a club is indoors, a trek outdoors, a children's play for children. This is worked out when somebody asks and not stored, so nothing had to be filled in for the events that were there, and a changed type changes it too. The rule stands twice, for pages and for queries (`modules/discover/helpers/visits.ts`), and `explore-filters.e2e.test.ts` holds the two against each other for every type, and for each category without one, each with five sets of answers.
- **Outdoors asks for two answers.** An outing without a level or without a word about the weather is on Explore, in its city, in searches, in the suggestions and in the sitemap of its city, and not on the Outdoors page nor under a type of it, nor in the counts of those two. What such a list is stands once (`isListOfOutings`): a list of runs is none, because runs stand under Sports. The listing check (D22) has these two points for outings, so eight in all, and says why. **Alternative:** showing it there with "not said". Then the page says "Please believe it" over cards that say nothing.
  - **One card is counted once,** whatever its dates say: a series of which one Saturday has lost its word about the weather, or is of another type, is one event in every number.
- **Filters** for language, place, children and level stand behind the `?` (D17), and `noindex` with them: search engines keep the lists of D17 and no more. Each is offered only where it leaves something out, and counted without itself. "Indoors" finds what is held in both places as well.
- **Outdoors by weekend:** Saturday and Sunday stand under one heading, what is on in the week under its day. By price it is a list of lying cards, because nobody reads five facts under a poster.
- **Festivals by month** from six on, across India: that is when somebody plans a train and not an evening. Before that it is a page like every other category, because three festivals in three months look like nothing is on. A month is drawn as its days, 28 to 31 strokes, with those of the festival tall. One that goes on into the next month counts in both, stands under the first, and has a strip for each, three at most.
  A month is chosen as `?from=2030-02-01&to=2030-02-28`, so no new word had to be found for it. `counts.months` and `dates` of a card are only in the answers to festivals.
- **Picked by Kataar** is `events.picked_at`, set with `pnpm operator pick <event>` and `unpick`. It has no route, like all of Kataar's decisions (D21), and is written down in the organizer's Activity.
  - **It leaves by itself,** because the shelf asks for what is listed, still sells and has places. Nobody has to remember to take it down. The first place that comes back brings it back.
  - **For all dates of a series that are published, and for no date that is added later:** a new date can be renamed and moved to another city before it is published, and it would stand on the shelf without anybody having seen it. `pick` again takes in what was added since. **Changed after the review:** first every new date inherited it, like what Kataar has forbidden.
  - **`pnpm operator list` shows what is picked,** each with the last thing that was done to it since. An organizer can change an event after it was picked, and whoever picks has to see that without asking for each.
  - **One of each organizer in one city at a time** (`event.organizer_is_picked`), since `/explore/how` promises it. Two commands at the same moment could still get past that, and one person types them.
  - From four picks on and up to five, in cities with at least eight events, like the other shelves. The organizer reads on the event's page that it stands there. "Chosen by a person. Nobody paid for it." stands over it, and `/explore/how` says how it works.
  - **Changed from D20,** which said that nobody at Kataar picks.
- **Measured** with 10,000 events on sale: median of nine, before and after, on a computer that was busy: all of India 170 and 186 ms, one city 130 and 140, a search 181 and 196, by price 173 and 190, outdoors 120 and 136, festivals 119 and 140 (with their months), a language 128 and 142, shelves 87 and 95. The new filters: a level 108, for children and indoors 114, outdoors in one city 118, what is picked 21.
  Every list became 8 to 21 ms slower. The likely reason is that more choices are counted in the same look at the events, but nobody took a query apart to see. An index for the picks was tried and left out (18 ms with it, 20 without); others were not tried. D6 allows 150 ms: three of these lists were over that before and still are, so its table comes first at 10,000 events.
  The numbers showed something else: a series whose dates are of several types was counted once for each type already before this step (8,750 events where there are 8,250). It counts once now.
- **Migration 0037** only adds columns, each with a default or empty. The API before it goes on working. It refuses the new fields, so the API is replaced before the website, as with 0031 (D22).
  - **On the day of the release Outdoors is empty,** and `/explore/outdoors` leaves the sitemap, until organizers of outings have answered the two questions. The listing check asks each of them on the event's page, and nobody gets a mail about it. **Before the release** somebody has to write to the organizers with treks, camps and other outings on sale, those with the next dates first.
  - A date that an API process from before adds to a series copies every column it knows, and these it does not know. Such a date has no answers until its organizer gives them. That can only happen while both run side by side.
- **Limits:**
  - "The season is over" under Festivals is not built: Explore reads only what is on sale, and that section needs what was.
  - A weekend without an outing offers "See the next ones" and does not name the next outing.
  - The words for how hard an outing is were written with care and not by a trek leader. **One has to read them before the first trek is sold.**
  - Nobody is told when a picked event changes. `pnpm operator list` says so to whoever looks.
  - One address can keep Explore's database connections busy with endless different questions. That is older than these filters, which add more ways to ask, and D6's table comes before anything else against it.
  - A comma inside an answer makes two of it ("1,000 rupees in cash").
- **With what is around it:** every price in these lists and filters is the full one, booking fee included (D36 in `phase-5.md`). A cancelled date (D24) keeps its answers, and nobody can change them any more. `pick` passes over it, its page does not ask whether somebody is fit enough, and it stands on no list.
- **Proven by:** `visit.spec.ts` in the shared package, `visit.e2e.test.ts`, `explore-filters.e2e.test.ts` and `picks.e2e.test.ts` in the API, and `outings.spec.ts` in the browser, by keyboard and at 360 px.
### D27. Long lists go on by themselves twice, and Orders and Activity have dates
- **Decision (2026-12-25):** one component, `LongList`, with one hook, `useApiList`, for Explore, events, orders, the activity and the deliveries of a webhook, on phones too. The next page comes by itself twice, 600 pixels before its place is on screen. Then "Show more".
  - **After an error nothing asks by itself.** The reason stands above "Show more", the rows stay. The rhythm of a list stops as well, because a new first page would hide the error and start it all again.
  - **The keyboard** goes to the first new row after a press, and stays where it is when a page came by itself, unless it was on the button. The count is read out: "100 orders shown".
  - **The button is there from the start,** also while the list would go on by itself: for the keyboard, and where a browser does not tell us what is on screen.
  - **Explore:** the first page is the server's and is never asked for again in the browser. Back from an event finds the opened pages without a request, with the prices they had. A list that the server has drawn anew begins with its first page.
- **Dates** on Orders and Activity: from and to, with the site's calendar, up to today, in the address as days (`from=2027-01-10&to=2027-01-12`). They are days in the timezone of the person who looks, as every other time on these pages. The page makes moments of them, and the API takes moments (`from` and up to, not with, `to`), so it needs to know no timezone.
  - The date of an order is when it was sold, or when its checkout began if nothing came of it, as the row says. A period that ends before it starts is empty, as on Explore. Dates that do not exist are refused by the DTO, and a day without a time is its midnight in UTC, both as on Explore.
  - **No choice of sort:** newest first is the question people have, and the report can be sorted in a spreadsheet.
- **No new index.** Measured with 200,000 orders of one organizer over two years, through the API on a laptop, median of five: the newest page 8 ms, the last 30 days 9 ms, a month a year ago 23 ms, a day two years ago 41 ms, a period with nothing in it 15 ms. The activity with as many entries takes 4 to 5 ms.
  Both lists already have an index in the order they are read in, so a period only passes over what is newer. The slow question is another one and as old as the list: one status without dates takes 1.9 s at that size, and 0.6 s for a year.
- **A long list stays quick:** from the press on "Show more" until the next 50 orders can be seen takes about 0.1 s with 200 rows, 0.2 to 0.3 s with 600 and 0.3 to 0.45 s with 1,000, in two runs on a laptop with an API that answers at once. Rows of a list with more than one page open are not asked for again while somebody reads. Beyond 1,000 rows only drawing what is on screen would help, and the search and the dates get there sooner.
- **Considered:** loading for ever (nobody reaches the foot of the page), pages with numbers (a row moves to another page while somebody reads), the days of each event's venue (two orders of the same minute would fall on two days in one list).
- **Limits:** the calendar goes back by months, so a day two years ago takes many presses. The address can be written by hand.
- **Not checked:** a real screen reader. The words and the moves of the keyboard are, in a browser.
- **Proven by:** `apps/web/e2e/long-lists.spec.ts`, `apps/web/e2e/explore.spec.ts` (28 events, and back), `apps/api/test/sales.e2e.test.ts` (periods with a late payment, a cursor and a stranger) and the unit tests of `wall-clock.ts`, `order-filters.ts` and `activity-filters.ts`.

### D28. The website calls the API with axios, and every failure stands in the console

- **Decision:** the website's calls go through axios, as those to Razorpay and Stripe do (`phase-2.md`, D13). `common/services/api.ts` makes one client for the API and gives it our rules; the waiting room has one of
  its own, which sends no cookies. Uploads go through axios too, because it says how much of a file is gone.
- **Why:** chosen by the owner on 2026-12-26, because `api.post('/v1/venues', venue)` is what everybody who knows axios can read. Before, it was `fetch` behind a function of our own.
- **Our rules stay:** a question is given up after 20 seconds and a change never, because nobody would know whether it happened. What went wrong becomes an `ApiError` or a `NetworkError`, with words for people.
- **Failures in the console:** `logFailure` writes each one once, with what was asked, the status, the `code` and the details. Never what was sent, because that may be a password, nor what stands behind the question mark, because an organizer searches for a buyer's email address. That nobody is signed in, or that a page is not
  there, is an answer and not a failure, so a question that gets it stays quiet.
- **Three settings that look odd:** axios sends through `fetch`, the only way to finish a request after somebody has left the page, and the same on the server. It does not say its own name, because
  Safari and Firefox would first ask the API whether that header is allowed, and it is not. And a change without a body sends `{}`, because axios would call it a form.
- **What stays on `fetch`:** the sign-in library, which sends by itself.
- **Cost:** axios is about 22 KB compressed that every visitor downloads once.

### D29. More reasons to go out: ten sections, none of which says the same twice
- **Decision (2026-12-26):** the owner asked for at least six or seven ways into the events while somebody scrolls. Explore has eleven, of which a city shows ten at most and all of India nine, each an answer to a question that people really ask: when am I free ("This weekend", "Next weekend"), what does it cost ("Under ₹500"),
  who comes along ("For children"), where ("By city", "Elsewhere in India"), what ("By kind", "Festivals", "Under the open sky"), in which language ("In Marathi"), what is new ("New this week"), and what somebody recommends ("Picked by Kataar").
- **No event stands on two shelves** (`fillInTurn` in `packages/shared/src/helpers/shelf.ts`). Otherwise a free play for children on Saturday would be in four of them, and the page would look full of the same thing. What a person picked is placed first, then what there is little of (for children), then the others from the top of the page to its end.
  "See all" leads to the whole list, so nothing is hidden by it.
- **How many a place gets** follows how much is on: none below 8 events, all of them from 50. In between five: "This weekend", "Picked by Kataar", "Under ₹500", "For children" and "New this week". The others would find too little. With 20 events more shelves would only say again what the list below says.
- **"Under ₹500" is what somebody pays,** booking fee included (D36 in `phase-5.md`), and free events are in it. The limit is turned back into the organizer's price before the question goes to the database, so it is asked of the column and not worked out for each row.
- **"By city" and "By kind" are counted, not chosen:** the answer of the list has the numbers already (`counts`), so they cost no request. By the number of events, never by what sells: that would feed itself, like "Popular" (D20). Eight tiles at most, none below three events.
- **The language is that of the place** (`findLocalLanguage`): the one most events here are in, besides Hindi and English. So no table says which city speaks what.
- **Three looks and not ten rows of posters:** posters, one large event over a row of them, and lines with a stub in the event's own ink. Rows of the same posters all look like one long list.
- **Every shelf has an address,** the one its "See all" leads to. No new kind of page came with them.
- **Measured** with 10,000 events on sale: `docs/benchmarks/phase-5.5.md`. All of India takes 168 ms at the first question and nothing for the next 15 seconds. That is over D6's 150 ms, as lists of all of India were before. Its table is still what comes first at 10,000 events.
- **Considered:** "Popular" and "Selling fast" (they feed themselves), "Near you" (it asks for somebody's place before it has given anything), "For you" (D20 promises everybody the same order), "Tonight" (four events tonight in one city are rare today, and "Today" is one press away).
- **Not for children:** what is for adults only (from 18), whatever its organizer says. Not "Under ₹500": a price in another currency. Not "By city": a city that only an organizer has heard of, because its name would stand in large letters under ours.
- **Limits:** the numbers (₹500, eight tiles, from 50 events on) are guesses. Look at them after a month of real cities.
  "Under ₹500" reads the cheapest price and not whether that kind of ticket is left: places are counted for a whole event. Batches that are full are passed over. `/explore/how` says so. What replaces it: counting places by ticket type for the 20 candidates of this shelf.
- **Proven by:** `shelf.spec.ts` in `packages/shared`, `shelf-place.spec.ts`, `shelves.e2e.test.ts` and `all-of-india.e2e.test.ts` in the API, `event-line.spec.ts`, `tiles.spec.ts` and `page-layout.spec.ts` on the website, and `explore.spec.ts` in the browser.

### D30. One logo, one header, one footer
- **Decision (2026-12-26):** the logo is a K whose strokes are a stage curtain, opening on a yellow band. It is drawn as SVG in `common/components/logo.tsx`: `Mark` is the K alone, for a phone, the organizers' pages and the tab, and `Logo` has the name. The name is drawn too, so it looks the same before the typeface is there.
- **This changes D16 of `phase-4.md`,** which had one way across, the first page. The two sides still have their own header, menu and way of signing in.
- **The header keeps its few words.** New is "Sell tickets" for whoever is not signed in, on a wide screen. In a checkout the header leads nowhere else. The small footer still does: whoever has read past the button to pay is not being pulled away. In a store the store's name stands where the logo would be: it is their house.
- **The footer** of our own pages is the lower half of a ticket. It has three lists (going out, putting on a show, Kataar), says why the prices are the real ones, and holds the switch for sounds. A store's footer has only our K and "Ticketing by Kataar".
  The dashboard has one line with the K and two links.
- **No links to pages that do not exist.** Privacy, terms and a contact address come with steps 10 and 18 in `phase-8.md`, before the first real sale.
- **Proven by:** `explore.spec.ts`, `outings.spec.ts` and `asking.spec.ts` in the browser, which find their way through the header.

## 5. Order of work

**Changed on 2026-12-24.** The steps of the table below are taken up in this order:

| Release | Step | From the table | State |
|---|---|---|---|
| **1. What's on in your city** | R1.1 Categories and types | new | Built (2026-12-24) |
| | R1.2 End times (D15) | 2 | Built (2026-12-24) |
| | R1.3 Search, cities with their other names and suburbs, the title as control (D16) | 4 | Built (2026-12-25) |
| | R1.4 Addresses for city, category and period, sitemap, event data (D17), suggestions while typing (D18) | new, part of 10 | Built (2026-12-25) |
| | The row of categories (D19) | asked for by the owner | Built (2026-12-25) |
| | R1.5 What a buyer has to know: age, languages, terms, gates, who sells (D8) | 8 | Built (2026-12-25) |
| | R1.6 Pictures: the poster (D5) | 9, 10 | Built (2026-12-25) |
| | R1.7 The city page, "How we order events" (D20) | new | Built (2026-12-25) |
| | R1.8 Kataar's yes, reports, off Explore, stop a payout (D21) | new | Built (2026-12-25) |
| | R1.9 The listing check (D22) | new | Built (2026-12-25) |
| | R1.10 Two counts: where an order began, searches that found nothing (D22) | new | Built (2026-12-25) |
| **2. Every weekend** | R2.1 One event on many dates, and a pass for all of them (D23) | new | Built (2026-12-25) |
| | R2.2 Fewer places than the venue has (D23) | new | Built (2026-12-25) |
| | R2.3 Cancel one date, or the whole event, with all refunds (D24) | new | Built (2026-12-25) |
| | R2.4 Questions for outings and exhibitions (D25) | new | Built (2026-12-25) |
| | R2.5 Performers and sponsors (D26) | 11 | Built (2026-12-25) |
| | R2.6 Outdoors and Festivals (D25) | new | Built (2026-12-25) |
| | R2.7 Picked by Kataar (D25) | new | Built (2026-12-25) |
| **3. The rest** | R3.1 What was paid, on every ticket (D4) | 1 | Built (2026-12-25). Filling in old tickets follows in the next release |
| | R3.2 Tickets in batches: by time, by number, in the organizer's form and figures (D2, D3) | 5, 6, 7 | Built (2026-12-25) |
| | R3.3 Fewer requests (D7), long lists (D27) | 3, 12 | Built (2026-12-25) |
| **4. Videos** | From the organizer, and by a performer's link (D9) | 13, 14 | Built (2026-12-25) |

The steps as they were first planned, with the test that comes first:

| # | Step | After | The test that fails first |
|---|---|---|---|
| 1 | What was paid, on every ticket (D4). Standing places always locked in the same order: two buyers with two sections can stop each other today, and one of them reads "try again" | | An old order keeps its price. Two buyers, two sections, opposite order |
| 2 | End, doors and end of sales, everywhere "over" and "still on sale" are decided: ticket, payout, Explore, store, holds, waiting room | | On day two the entry code shows, sales go on, nothing is paid out |
| 3 | Fewer requests: Today in two rhythms, one light answer for the names of events. Then D7: the organizer's pages first, then the buyers' | | Requests in one minute on Today: at most 10. From Explore to an event, back, and to Tickets: the account is asked for once. Without a connection a page says so |
| 4 | Explore: the new cursor, several words and categories, newly added, other names of cities, kept answers | 2 | A price that moves between two pages. "raga pune" |
| 5 | Batches that open and end by time, the total the buyer saw, the event page | 1, 2, 4 | A batch ends between looking and holding: nothing is held. Between two batches nothing is sold |
| 6 | Batches with a number of tickets | 5 | Property test: never more than the number |
| 7 | Batches in the organizer's form, and sales for each | 6 | Browser test |
| 8 | Age, languages, terms, address, coordinates, gates with their Google Maps links, and who the seller is | 2 | Buyers see them before they pay. A ticket names its gate |
| 9 | Pictures: sending, checking, sizes, deleting | | A renamed SVG, a huge PNG, somebody else's file, storage down |
| 10 | Poster and cover on the pages, the preview of a shared link, and the event's data for search engines | 8, 9 | Without a picture the drawn poster stays |
| 11 | Performers and sponsors with pictures. Explore finds performers | 4, 10 | A search for a performer finds the show |
| 12 | Lists that load by themselves, dates on Orders and Activity | 3, 4 | Twice, then a button. Nothing after an error |
| 13 | Videos from the organizer | 9, 11 | A renamed file, 61 seconds, a video without sound, the worker stopped halfway |
| 14 | The link for a performer's video | 13 | The link works once, and nothing shows before the organizer said yes |

**Side by side:** 1, 3 and 9. Then 4 and 8. Then 5 and 12. Then 6 and 10. Then 7 and 11. Then 13, then 14. Migrations are merged one after the other.

**On the way,** from the audit of 2026-12-24, whenever the file is touched: request bodies checked with zod through Nest's own pipe, module by module, which takes away about 370 lines, `class-validator` and `class-transformer`;
the end of a page of results, written five times, once; one hook for "after a pause" in place of four.

**Done when**
- An organizer puts an event on sale with a poster, performers, a sponsor, one batch by time and one by number. A buyer finds it by a performer's name, sees the price now and the next one, and buys. The order shows what was paid. On a phone and a wide screen.
- A batch of 500 tickets sells exactly 500 at its price under load, and holds stay under 50 ms for 99 in 100, with and without batches.
- A stadium with four gates sends each buyer to their own gate in Google Maps.
- A performer without an account sends a video by the link, and it shows once the organizer said yes.
- A three-day event sells, shows its codes and is not paid out on day two.
- With storage stopped, putting on sale and buying work.
- Explore is measured at 10,000 events, and every new table is in the test of row security.

## 6. Later, and what brings it back

| What | When |
|---|---|
| Couple, group and stag tickets: several types in one section | The first club |
| Free tickets with a guest's name | The first guest list |
| Codes for a presale or a discount, add-ons such as parking | A presale for a card, a festival |
| Questions and answers, a gallery, a running order, copying an event | Three organizers who write questions into their terms, a third picture, a festival. Copying an event is in Phase 6.5 |
| Popular first, hide sold out, typing mistakes | 100 events on sale with orders. The table of D6. One search in ten that finds nothing |
| Search on the organizer's events | A second page of events |
| Prices that follow demand | Never. `docs/product-proposal.md` says why |

**Before the first real sale, whatever the phase:** the seller's details; a person who takes a picture down within hours; the language setting of the production database (steps 17 and 27 in
`phase-8.md`).

## 7. Questions for the owner

| # | Question | Recommendation |
|---|---|---|
| 1 | TanStack Query in the organizer's pages? | **Answered 2026-12-24:** yes, and in the buyers' pages too (D7) |
| 2 | Are clubs among the first customers? | If so, couple and group tickets come right after step 7 |
| 3 | Does "guests" mean people on stage, or free tickets with a name? | The first is step 11, the second waits for the first guest list |
| 4 | Who takes down a picture, also at night? | A name and a number before the first public picture. Ask a lawyer what the rules ask of us |
| 5 | Who gives the buyer the GST invoice for a ticket? | The organizer, as the seller. Ask an accountant before step 8 |
| 6 | Who reads reports about events, also in the evening? | The owner. Built with one address, `SUPPORT_EMAIL`, that somebody has to read. **Still open: who does, and what the number is** |
| 7 | Which city opens first, with which kinds of events? | The one where the owner can visit ten organizers. Comedy, music and workshops |
| 8 | Are garba, festival or club organizers among the first ten? | Plan without them. Otherwise couple tickets and shared passes move up |
| 9 | Which trek leader reads the four words for how hard an outing is (`LEVEL_WORDS` in `apps/web/src/common/constants/visit.ts`)? | One who has led beginners. Before the first trek is sold, because people decide by them whether to come (D25) |

## 8. Not checked

- That holds stay under 50 ms for 99 in 100 with a batch of 500 tickets. At 250 holds a second they did in four of eight rounds, from 12 ms to 1.9 s with what else ran on the laptop ([benchmarks](../benchmarks/phase-5.5.md)).
  It needs a machine of its own. If it fails there, the next step is fewer tickets for each row that counts a batch (`BATCH_BUCKET_SIZE`).
- Holds of buyers with a limit for each person under the same load. Their limit is asked while the row of the batch is locked, and the load test holds as the organizer's software, which has none.
- How common each kind of ticket is in India is a judgement from a few listings. Tax and the duties of a marketplace come from summaries, and need an accountant and a lawyer.
- Search in Hindi, Tamil and other scripts was read about and not tried.
- The search on a real phone, in Safari and with a screen reader. For the suggestions the phone matters most: in Safari the keyboard lies over the page and moves it.
- What Google makes of the addresses and the event data. That needs the real domain, and its own test page.
