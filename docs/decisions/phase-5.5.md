# Phase 5.5 decisions: event page and search

Planned 2026-12-24, between Phase 5 (waiting room and bot protection) and Phase 6 (entry and aftermarket). Nothing here is built yet. The owner asked whether events can have ticket
stages such as early bird, pictures, artists, guests and sponsors, and how sorting, filters and endless lists work. Two designs were researched, and a third pair of eyes checked them
against `docs/architecture.md` and the rule of least code. This is what was left: 12 steps instead of 28, and 7 new tables instead of 11.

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
  Organizer -->|"event, price phases, people, words"| API
  Organizer -->|"picture, signed address"| Private[(private storage)]
  Private --> Worker -->|"checked, drawn again, three sizes"| Public[(public storage)] --> CDN --> Buyer
  API --> Postgres[(Postgres)]
  Buyer -->|"search, filters, cursor"| API
  API <-->|"an answer kept for 15 s"| Valkey[(Valkey)]
  Buyer -->|"hold, with the total they saw"| API
```

- **Selling never touches storage.** Without a picture, or with storage down, the drawn poster stands in its place.
- **One function says what a ticket costs now.** The card, the filter, the sort and the hold all ask it.

## 3. Low-level design

"Phase" below always means a phase of the price. `Stage` is already the platform in a venue.

**Tables**

| Table | Columns | Who changes it |
|---|---|---|
| `tickets` | + `price_minor`: what was paid for this ticket | `tickets` |
| `events` | + `ends_at`, `doors_at`, `sales_end_at`, `min_age`, `languages`, `terms`, `poster_id`, `cover_id` | `catalog` |
| `venues` | + `address`, one text. The map link searches by name and address | `catalog` |
| `price_phases` | type, position, name, price, `ends_at` and `quantity` (at least one of them), `full_at` | `catalog` makes them, `inventory` sets `full_at` |
| `phase_buckets` | phase, capacity, held, sold, with the same check as `ga_buckets`. Only for a phase with a quantity | `inventory` |
| `hold_phases` | hold, type, event, phase, bucket or nothing, quantity, price. No row: the full price | `inventory` |
| `organizer_profiles` | legal name, address, email, phone, GSTIN | `account` |
| `media_files`, `media_queue` | whose, state, size | `media`, a new module. The worker finishes them |
| `event_people` | kind (performer or sponsor), name, role, picture, link, position | `catalog` |

Every one has its organization's row security and its event in the key. Explore may read phases and the names of performers across organizations, nothing else.

**Sort and filter on Explore**

| What | Choices, first is the default | Address |
|---|---|---|
| Search | Every word must be found, in the event, venue, city, store or a performer | `q=` |
| Category | All, then any number of the nine | `category=music,comedy` |
| City, When, Price | As today. Bangalore and Bengaluru are one city | `city=`, `when=`, `price=` |
| Sort | Soonest first, Lowest price first, Newly added | `sort=price`, `sort=new` |

"Or" within one filter, "and" between filters. The page ignores what it does not know, the API refuses it. Orders and Activity get dates. Neither gets a choice of sort: newest first is the
question people have, and the report can be sorted in a spreadsheet.

**Cursor:** it carries the values of the last event (`p.<paise>.<start>.<id>`), not only its id. Today the place is looked up again, and once a price has moved in between, events are left out without a word.

**Lists on screen:** the next 24 load by themselves twice, then "Show more". One rule for every list, phones too. After an error nothing asks again by itself. The count is spoken, the button moves the
keyboard to the first new entry, and the foot of the page can be reached.

## 4. Decisions

### D1. One event is one show
- **Decision:** one venue, one start, one end. A festival is one event with a later end. A tour is several events, and one day a series above them, which is one column that may be empty.
- **Why:** the event is the key of seats, holds, limits, the waiting room, payouts and reports. A level below it would change all of them, and nobody needs it if an event stays one show.
- **Cost:** day tickets together with a pass for all days only work in fixed shares: a section each for "Both", "Saturday" and "Sunday".

### D2. Early bird is a cheaper price before the full one
- **Decision:** the type keeps its price, which is the full one. Phases before it end at a time, after a number of tickets, or at whichever comes first. An event without phases has no rows and stays as it is.
- **Alternatives:** a ticket type for each phase, which would mean pricing the seat map again in the middle of a sale. A list in JSON, on which the database cannot guard a number.
- **Prices only go up, on terms shown before sales open.** Nobody can end a phase by hand or type "sold out": both come from the count.

### D3. All tickets of one type in one order cost the same
- **Decision:** the price of the first open phase with room for all of them, taken from one bucket. The buyer sends the total they saw. When the real one is higher, nothing is held and they are asked:
  "Early bird has just sold out. 4 tickets are ₹11,196 now, not ₹7,996." When it is lower, it goes on.
- **A hold keeps its price** until it runs out. A hold that runs out gives its place back to the phase. A refund does not, or somebody late would pay less than those who came in time.
- **Counted like standing places:** the database refuses more than there are. One conditional update takes the places, and waits for a bucket somebody else is using instead of taking it for full.
- **To watch:** "sold out" must be counted again after holds were given back, or a phase stays shut with places left.
- **Cost:** a group of four may miss a phase whose last four places are in two buckets.

### D4. What was paid stands on the ticket, before any price can change
- **Decision:** the first step of the phase. Today it can be worked out exactly for every ticket sold. After the first change of a price, never again. Resale at face value (Phase 6) needs it.
- **In two releases:** the column may be empty first, because during a deploy the old version still sells tickets and does not know it. A paid order would fail otherwise.

### D5. Pictures never pass through the process that sells tickets
- **Decision:** the browser sends the file straight to a private place, with an address signed for ten minutes. The worker checks it, draws it again as WebP in three sizes, and puts those in the public place. The original is deleted.
- **Refused:** everything but JPEG, PNG and WebP, judged by its first bytes. More than 10 MB or 40 million pixels. SVG can carry programs.
- **Served from a domain of its own,** without cookies. 500 files for each organization.
- **Dependencies:** `aws4fetch` for the signature, and `sharp`, which Next.js already brings. Cloudflare R2 in production and SeaweedFS on a laptop speak the same protocol, so there is one way through the code.
- **A deleted picture** leaves its events by itself, and the drawn poster is back.

### D6. Explore stays on today's tables, with answers kept for 15 seconds
- **Decision:** the same question reaches the database once in 15 seconds, however many ask. That carries us to about 10,000 events on sale.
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

## 5. Order of work

| # | Step | After | The test that fails first |
|---|---|---|---|
| 1 | What was paid, on every ticket (D4). Standing places always locked in the same order: two buyers with two sections can stop each other today, and one of them reads "try again" | | An old order keeps its price. Two buyers, two sections, opposite order |
| 2 | End, doors and end of sales, everywhere "over" and "still on sale" are decided: ticket, payout, Explore, store, holds, waiting room | | On day two the entry code shows, sales go on, nothing is paid out |
| 3 | Fewer requests: Today in two rhythms, one light answer for the names of events. Then D7: the organizer's pages first, then the buyers' | | Requests in one minute on Today: at most 10. From Explore to an event, back, and to Tickets: the account is asked for once. Without a connection a page says so |
| 4 | Explore: the new cursor, several words and categories, newly added, other names of cities, kept answers | 2 | A price that moves between two pages. "raga pune" |
| 5 | Phases that end by time, the total the buyer saw, the event page | 1, 2, 4 | A phase ends between looking and holding: nothing is held |
| 6 | Phases that end by number | 5 | Property test: never more than the number |
| 7 | Phases in the organizer's form, and sales for each | 6 | Browser test |
| 8 | Age, languages, terms, address, and who the seller is | 2 | Buyers see them before they pay |
| 9 | Pictures: sending, checking, sizes, deleting | | A renamed SVG, a huge PNG, somebody else's file, storage down |
| 10 | Poster and cover on the pages, the preview of a shared link, and the event's data for search engines | 8, 9 | Without a picture the drawn poster stays |
| 11 | Performers and sponsors with pictures. Explore finds performers | 4, 10 | A search for a performer finds the show |
| 12 | Lists that load by themselves, dates on Orders and Activity | 3, 4 | Twice, then a button. Nothing after an error |

**Side by side:** 1, 3 and 9. Then 4 and 8. Then 5 and 12. Then 6 and 10. Then 7 and 11. Migrations are merged one after the other.

**On the way,** from the audit of 2026-12-24, whenever the file is touched: request bodies checked with zod through Nest's own pipe, module by module, which takes away about 370 lines, `class-validator` and `class-transformer`;
the end of a page of results, written five times, once; one hook for "after a pause" in place of four.

**Done when**
- An organizer puts an event on sale with a poster, performers, a sponsor, one phase by time and one by number. A buyer finds it by a performer's name, sees the price now and the next one, and buys. The order shows what was paid. On a phone and a wide screen.
- A phase of 500 tickets sells exactly 500 at its price under load, and holds stay under 50 ms for 99 in 100, with and without phases.
- A three-day event sells, shows its codes and is not paid out on day two.
- With storage stopped, putting on sale and buying work.
- Explore is measured at 10,000 events, and every new table is in the test of row security.

## 6. Later, and what brings it back

| What | When |
|---|---|
| Couple, group and stag tickets: several types in one section | The first club |
| Free tickets with a guest's name | The first guest list |
| Changing the date of an event on sale, with a message to every buyer | The first show that is put off |
| **Cancelling an event and refunding everyone** | **Before the first real payment** |
| Codes for a presale or a discount, add-ons such as parking | A presale for a card, a festival |
| Questions and answers, a gallery, a running order, copying an event | Three organizers who write questions into their terms, a third picture, a festival, a tour |
| Popular first, hide sold out, typing mistakes | 100 events on sale with orders. The table of D6. One search in ten that finds nothing |
| Search on the organizer's events | A second page of events |
| Prices that follow demand | Never. `docs/product-proposal.md` says why |

**Before the first real sale, whatever the phase:** the seller's details; a person who takes a picture down within hours; cancelling with refunds; the visitor's address passed on by our web server, which is one visitor for the
API today; the language setting of the production database.

## 7. Questions for the owner

| # | Question | Recommendation |
|---|---|---|
| 1 | TanStack Query in the organizer's pages? | **Answered 2026-12-24:** yes, and in the buyers' pages too (D7) |
| 2 | Are clubs among the first customers? | If so, couple and group tickets come right after step 7 |
| 3 | Does "guests" mean people on stage, or free tickets with a name? | The first is step 11, the second waits for the first guest list |
| 4 | Who takes down a picture, also at night? | A name and a number before the first public picture. Ask a lawyer what the rules ask of us |
| 5 | Who gives the buyer the GST invoice for a ticket? | The organizer, as the seller. Ask an accountant before step 8 |

## 8. Not checked

- The speed of phases under load is reasoned from standing places, which work the same way. Step 6 measures it.
- How common each kind of ticket is in India is a judgement from a few listings. Tax and the duties of a marketplace come from summaries, and need an accountant and a lawyer.
- That two buyers can stop each other in step 1, and that "sold out" can stick (D3), is read from the code and not reproduced.
- Search in Hindi, Tamil and other scripts was read about and not tried.
