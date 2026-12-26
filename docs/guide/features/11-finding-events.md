# Finding events

**Explore** is the part of Kataar where people look for something to do, across the stores of all organizers. Buyers need it when they know the evening but not the event. Organizers need it to be found by people who have never heard of them. And we need a rule for who may stand there, because one fake event on a public list takes real money from real people.

A few words first:

- **Explore:** the pages under `/explore`. In code it is the module `discover`.
- **Type and category:** a type is what an event is ("Trek", "Stand-up"). A category is the larger group that a type belongs to ("Outdoors", "Comedy"). There are 62 types in 13 categories.
- **Row-level security (RLS):** a rule inside Postgres that decides, row by row, what a connection may see. The chapter [Accounts and organizations](01-accounts-and-organizations.md) explains it.

## What people see

**Asha looks for something to do.**
1. She opens Explore and types "comedy pune". While she types, up to nine suggestions appear: kinds of events, cities, events, artists and organizers.
2. She presses "Comedy" for Pune and lands on `/explore/pune/comedy`. The title is a sentence, "Comedy in Pune", and she can press each part of it to change it.
3. On the page of a whole city she first sees shelves: "This weekend", "Picked by Kataar", "Under ₹500", "For children" and more. Below them stands everything, day by day, soonest first.
4. She filters: free events, a language, indoors, made for children. Each choice says how many events it would leave.
5. Each event in a list, a **card**, shows the full price with the booking fee, and maybe "Few left". It never shows how many.
6. One event looks strange to her. She presses "Report this event", chooses a reason, and leaves her address if she wants an answer. She needs no account.

**Ravi puts his first event on sale.**
1. Rang Bhavan sells by its own link at once: `/rang-bhavan`.
2. On the event's page he reads "Not on Explore yet": we are checking his store, and his link works meanwhile.
3. Later a mail says yes, or "not yet" with the reason. After the yes, all his later events are on Explore without asking again.
4. His event's page then says where it stands in his city, and what keeps it off a shelf: it has no poster, or two of his own events are there already.

**Somebody at Kataar** reads what waits with `pnpm operator list` on the server, and decides with a command. There is no page for this.

## The idea in one picture

```mermaid
flowchart TD
  asha["Asha asks: comedy, Pune"] --> api["GET /v1/discover"]
  api --> kept{"Asked in the last 15 s?"}
  kept -- yes --> answer["The same answer"]
  kept -- no --> door["asPublic: read only, 4 connections"]
  door --> pg[("Postgres: published events only")]
  api --> left["PlacesLeftService: many, few or none"]
  left --> valkey[("Valkey: remembered for 30 s")]
  left --> tenant["withTenant: counts inside each organization"]
  operator["pnpm operator approve rang-bhavan"] --> checks[("organizer_checks")]
  checks --> pg
```

Two things are kept apart. **What is on** is public and comes through a door that can see nothing else. **How much is sold** is the organizer's business, so it is counted inside the organization, and only a word comes out.

## How it works, step by step

### 1. Who may stand on Explore

The whole rule is one function in `apps/api/src/modules/discover/helpers/on-explore.ts`:

```ts
/** A pass stands on the page of its series. */
export const isOnExplore = (now: Date): SQL | undefined =>
  and(
    eq(events.status, EVENT_STATUS.ON_SALE),
    eq(events.isPass, false),
    salesNotEnded(now),
    mayBeOnExplore,
  );
```

`mayBeOnExplore` is in `apps/api/src/common/db/explore-state.ts` and asks three more things:

- The organizer wants it there (`on_explore`). A private evening can be sold by link only.
- Kataar has not taken this event off (`taken_off_because` is empty).
- Kataar has said yes to the organizer (a row in `organizer_checks` with the state `approved`).

Every list, count, shelf, suggestion and the sitemap uses this same function. So an event cannot be gone from the list and still be in a suggestion.

### 2. Kataar's yes

Kataar can say "yes" or "not yet", with a reason that the organizer reads as it was typed. The first time an organizer puts an event on sale that wants to be on Explore, `ChecksService.requestCheck` writes a row in `organizer_checks`. Only the first one asks. Two mails go out: one to the organizer ("we have a look"), one to Kataar.

- The yes needs a legal name. If the organizer has not said who they are, the command refuses with `check.no_profile`.
- The decision, the entry in the organizer's activity and the mail are written in one transaction. Said again, it changes nothing and nobody gets a second mail.
- The yes is for **who they are**. When an approved organizer changes their name or phone number, Kataar gets a mail and looks again. Explore goes on showing them meanwhile.

`pnpm operator` starts `apps/api/src/operator.ts`, a process of its own. No route of the API leads to it. These are its commands:

| Command | What it does |
|---|---|
| `list`, `numbers` | Shows who waits, the open reports and the picks. Shows the figures of the last four weeks |
| `approve`, `not-yet` | Says yes to an organizer, or tells them what is missing |
| `off-explore`, `on-explore` | Takes one event off the lists, or ends that. Its page and its sales go on |
| `stop`, `open` | Stops the sales of an event and keeps its money here, or ends that. Everybody with a ticket gets a mail |
| `pick`, `unpick` | Puts an event on the shelf "Picked by Kataar", or takes it off |
| `move`, `take-poster`, `take-picture`, `take-video`, `take-greeting` | Corrects the type, or takes down a file |
| `answer` | Settles a report |

### 3. The public door

Normally a query names one organization, and RLS shows only its rows. Explore needs the events of everybody. We did not switch the rule off. We added a second, narrow door.

`TenantDb.asPublic` in `apps/api/src/common/db/tenant-db.service.ts` opens a **read-only** transaction and says who is asking: `app.audience = 'public'`. The policy that listens for this word is in `apps/api/src/common/db/schema/rls.ts`:

```ts
export const publicReads = (published: SQL) =>
  pgPolicy('public_reads_published', {
    for: 'select',
    to: appRole,
    using: sql`current_setting('app.audience', true) = 'public' and ${published}`,
  });
```

| Through this door | Seen? |
|---|---|
| Events that are published, their venues, ticket types and batches with their prices | Yes |
| Which organizers are approved | Yes |
| Drafts | Never. The policy of `events` asks for `status <> 'draft'` |
| Holds, bookings, orders, buyers, money | Never. These tables have no such policy, so they look empty |
| Reports about events, and who waits for tickets | Never |

If a programmer forgets a filter in an Explore query, the worst that can happen is that a published event shows which should not be on the list. A buyer's name can never show.

The door also has **connections of its own**: 4 in each process. A query gets 2 seconds to find a free one and 2 seconds to run. After that the answer is `503 busy.too_many`, "Kataar is very busy right now". Holds and payments use another pool of 20.
Explore is busiest in the minute when a big sale starts, and it must not take a connection from somebody who is paying (`docs/decisions/phase-4.md`, D22).

### 4. What "comedy navi mumbai" means

`apps/api/src/modules/discover/domain/search-terms.ts` turns text into questions. It is plain code without a database.

1. Everything becomes lower case, and signs are cut away. "Don't" becomes "dont".
2. Names of cities with several words are put together: "navi", "mumbai" is one place.
3. Small words such as "in", "the" and "tickets" are left out. At most eight words are used.
4. A plural loses its ending: "treks" becomes "trek".
5. Each word gets its meanings. "navi mumbai" is a place. "comedy" is a category. "garba" is a type.

The words that people use for a type are in `packages/shared/src/constants/event-type-words.ts`: "kutcheri" finds Indian classical music. The cities are in `packages/shared/src/constants/cities.ts`: 193 cities in 36 states and union territories, with their other names and suburbs. So "bangalore" finds Bengaluru, and Thane belongs to Mumbai.
A city that is not in our list works too, under the name its organizer wrote.

Then each word must be found **somewhere** (`apps/api/src/modules/discover/helpers/search-conditions.ts`):

```ts
const isFound = ({ text, places, types, categories }: SearchTerm): SQL | undefined =>
  or(
    ...[events.name, performersInOne, venues.name, venues.city, organization.name].map((column) =>
      hasWord(column, text),
    ),
    places.length > 0 ? inArray(cityKey, places) : undefined,
    types.length > 0 ? inArray(events.type, types) : undefined,
    categories.length > 0 ? inArray(events.category, categories) : undefined,
  );
```

All words together are joined with "and". So "comedy pune" finds a stand-up show in Pune, and also a play named "Pune Comedy Nights" in Mumbai. `hasWord` looks at the **beginning** of words, so "art" finds "Art Walk" and not "Party".

**How results are ranked.** There is no score for "how well it fits". What is found stands soonest first, or by price, or by what was newly put on sale. A person can check such an order, and nobody can write their description so that it climbs.
Only the suggestions have a small ranking: the exact word first, then names that begin with it, then names where a later word does.

### 5. Pages of a list: the cursor

A page has 24 events, and at most 100. To get the next page, the browser sends back a **cursor**: a note that says where the last page ended. `apps/api/src/modules/discover/domain/cursor.ts`:

```ts
/** The values and not only the event's id: a price that changed between two pages would lead somewhere else. */
export const writeCursor = (
  sort: DiscoverSort,
  { now, value, startsAt, id }: CursorPosition,
): string => [sort, now.getTime(), value, startsAt.getTime(), id].join('.');
```

- It holds the values of the last event, not a page number. With page numbers, a new event on page 1 pushes one event to page 2, and the reader sees it twice.
- It holds the time of the first page. An event that begins while Asha reads does not jump to another place in her list.
- It comes from a stranger, so `readCursor` checks its shape. A cursor of another order, or from the future, is refused with `discover.invalid_cursor`.

An exhibition that has been open for three weeks would stand on top of every list if we sorted by its start. So whatever already runs stands at the end of today (`apps/api/src/modules/discover/domain/running.ts`).

A list by date stands under its days. The website asks for six events per day. Among those six, every organizer gets a place before one of them gets a third.

### 6. Filters that count without themselves

If Asha has chosen Pune, the list of cities must still offer Mumbai. So each choice is counted **as if its own filter were not set**, and all other filters count. This is the idea, as pseudocode:

```text
seen = every event that matches the words and the days,
       with one yes/no for each filter that is set
cities     = count seen where all filters except "city" say yes, by city
categories = count seen where all filters except "kind" say yes, by category
total      = count seen where all filters say yes
```

The database looks at the events once and counts everything from that look (`apps/api/src/modules/discover/repositories/filter-counts.ts`). Counts come only with the first page.

**The price** needs care. Organizers' prices are stored without the booking fee, and Asha always sees the full price. Seat B12 for ₹500 costs her ₹517.70. When she asks for "up to ₹500", `maxOrganizerPriceFor` turns it round: the organizer's price may be ₹482.90 at most.

**Some facts nobody has to type.** A concert in a club is indoors, a trek is outdoors. This is worked out when somebody asks. The rule stands twice: for pages in `packages/shared/src/helpers/visit.ts` and for queries in `apps/api/src/modules/discover/helpers/visits.ts`. The test `apps/api/test/explore-filters.e2e.test.ts` holds the two against each other for every type.

### 7. One card for a series, and "Few left"

A play on ten evenings is ten events with one `series_id` (see [Dates, passes and changes](12-dates-passes-and-changes.md)). A list shows one card: the first date that still has places.

But how many places are left is not a public fact, so the public door cannot ask for it. `ChosenDatesService` goes round in at most three rounds:

1. Ask the public door for the page. For each series it answers with the first date.
2. Count the places of these dates inside each organization.
3. If a shown date turns out to be sold out, remember that for 2 minutes and ask again, passing over it.

The counting is done by `PlacesLeftService`, one organization after the other, so that one visitor never uses up the connections. What comes out is a word: `none`, `few` when a tenth of the house or less is left, or `many` (`apps/api/src/modules/discover/domain/places-left.ts`).
Valkey (a fast store in memory, like Redis) remembers the word for 30 seconds. Without Valkey it is counted each time, and Explore goes on.

### 8. Fifteen seconds of memory

When a sale is announced, thousands ask the same question. `apps/api/src/modules/discover/services/response-cache.service.ts` lets the first one through and gives everybody else its answer:

```ts
getOrLoad<T>(question: object, load: () => Promise<T>): Promise<T> {
  const key = JSON.stringify(question);
  const known = this.answers.get(key) as Promise<T> | undefined;
  if (known) {
    return known;
  }
  const answer = load();
  this.answers.set(key, answer);
  // An error is told to those who wait for it, and not kept for the next
  answer.catch(() => this.answers.delete(key));
  return answer;
}
```

It keeps the **promise**, not the result. A thousand people may ask in the moment before the first answer is ready. A memory of results is still empty for all of them. The promise is there at once, so one query runs and all wait for it.

**How it started.** The first version kept answers in Valkey. But strangers choose the questions. With endless different ones they could fill the same Valkey that runs the waiting room. So the memory moved into each API process, with at most 500 answers (`docs/decisions/phase-5.5.md`, D16).

### 9. Shelves that nobody can buy

Explore opens with up to ten sections: this weekend, picked by Kataar, under ₹500, for children, by city or by kind, next weekend, new this week, festivals, under the open sky, and in a city the language of the place. They follow rules that anybody can read on `/explore/how`. The rules are one function, `selectForShelf` in `apps/api/src/modules/discover/domain/shelf.ts`:

- It has places left, and it stands there once, however many dates it has. Two events of one organizer at most.
- Complete ones first (poster, address, a description of 100 characters), then the soonest. With 50 events or more in a place, only complete ones.
- With fewer than four events there is no shelf at all. A short shelf looks like a mistake.
- No event stands on two shelves. `fillInTurn` in the same file fills them one after the other and remembers what is taken. Without it a free play for children on Saturday would stand in four of them.

**Why not one query for each shelf?** Ten questions to the database for one page. Instead one question asks for the candidates of all shelves at once, 20 for each, and the rules above choose among them in plain code that a unit test can check.

"Picked by Kataar" is chosen by a person, never for money. A picked event leaves the shelf by itself when it is over, sold out or off Explore.

A small town gets another page: below 8 events there are no shelves and no search, because everything is in sight. "Elsewhere in India" stands there instead. From 8 on it has five of the shelves (this weekend, picked, under ₹500, for children, new this week), and from 50 all of them. The numbers are in `packages/shared/src/constants/explore.ts`, and the comment there says that they are guesses.
`ExplorePlaceService` tells Ravi where his event stands. It reads the real shelves instead of working the rules out a second time. So it can never say something else than the page.

### 10. A report about an event

`POST /v1/store/rang-bhavan/events/:id/reports` takes one of five reasons, up to 2,000 characters, and an address if somebody wants an answer. `apps/api/src/modules/trust/services/event-reports.service.ts` does the rest:

- At most 5 reports an hour from one visitor address.
- **Every** report is kept. But for one event and one reason at most 5 mails an hour go to Kataar, so a flood of small reports does not hide a serious one.
- Several reports at once wait for each other (an advisory lock on the event). Otherwise each would count "no mail yet" and send one.
- The answer to the sender is empty, and no route shows the organizer that there was a report. Whoever reports has to be safe from them.

### 11. What people looked for and did not find

We want to know which events are missing. `SearchTally` counts searches in memory and writes them to the database every 10 seconds, so a search costs the database nothing more.

- For searches that found nothing it keeps the words, the city and the kind, by day. Not who, and not when in the day.
- Words with an `@`, or with six digits, are counted but not kept. People type mail addresses and phone numbers into any box.
- At most 200 different ones at once and 2,000 a day. After 90 days the words are deleted. When writing fails, the log gets the error code only, because the text of the error would hold the words.

`pnpm operator numbers` prints them, with how many tickets began on Explore. That last figure is one yes or no on the hold (`from_explore`), and nothing about the person.

## The data

| Table | What Explore reads or writes |
|---|---|
| `events` | `on_explore` (the organizer's wish), `taken_off_because`, `stopped_because`, `picked_at` (Kataar's word), `category`, `type`, `suggested_type`, `performer_names` |
| `venues` | The city as its organizer wrote it, and the address |
| `ticket_types`, `ticket_batches` | The lowest price that is on sale now |
| `organizer_checks` | One row per organizer: `state`, `reason`, `asked_at`, `decided_at` |
| `event_reports` | One row per report, with the answer when it is settled |
| `search_days`, `empty_searches` | Counts per day, and the words that found nothing. No RLS, because they belong to no organization and name nobody |

An event keeps the city its organizer typed. Our own name for it is worked out when somebody asks. The type is stored as text, so a new type needs no change of the database.

Three things are only remembered. A whole answer stays 15 seconds in the memory of each API process. The word for the places left stays 30 seconds in Valkey, under `discover:left:<event id>`. Dates of series that are sold out stay 2 minutes in memory, at most 10,000 of them. So "Few left" can be 45 seconds old. The seat map is exact, and the hold decides in the end.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| Somebody opens a store with a fake concert | It sells by its link and is not on Explore until a person has said yes | `apps/api/src/modules/trust/services/checks.service.ts` |
| An approved organizer lists something false | People report it. Kataar takes it off Explore, or stops its sales and keeps its money | `apps/api/src/modules/catalog/services/moderation.service.ts` |
| A query forgets a filter | RLS still shows published events only | `apps/api/src/common/db/schema/rls.ts` |
| Too many people browse | They get 503 after 2 seconds, and buying goes on | `asPublic` in `apps/api/src/common/db/tenant-db.service.ts` |
| Valkey is gone | Places left are counted for every new question. Explore gets slower and still answers | `apps/api/src/modules/discover/services/places-left.service.ts` |
| Somebody sends thousands of different questions | The memory keeps 500 answers at most. Explore may say "very busy" | `apps/api/src/modules/discover/services/response-cache.service.ts` |
| Somebody makes up a cursor | 400 `discover.invalid_cursor` | `apps/api/src/modules/discover/domain/cursor.ts` |
| An organizer has 22 good events at midnight | Five of them are looked at and two can stand on a shelf. In a day's list, others come before their third | `apps/api/src/modules/discover/repositories/shelf-candidates.ts` |

## Why this way, and not the popular other way

The numbers D6 to D21 are the decisions in `docs/decisions/phase-5.5.md`.

**A search service such as Elasticsearch.**
- *What is good about it:* it finds words with typing mistakes, ranks by how well something fits, and stays quick with millions of rows.
- *Why not now:* Postgres answers in time for the size we planned for, and it can find typing mistakes too, with its extension `pg_trgm` (D6). A search service would also be a second copy of every event that somebody has to keep right.
- *When we would:* when a search takes more than 250 ms, or when people search in one script for names in another. `pg_trgm` comes earlier: once one search in ten finds nothing.

**A table made only for Explore,** one row for each event on sale.
- *What is good about it:* with 100,000 events it brings an answer from 594 ms to 30 ms (D6).
- *Why not now:* it breaks two of our rules, and it can be built on any day from what is there (D6).
- *When we would:* at 10,000 events on sale. We measured that this limit is real: see below.

**Switching RLS off for this one query.** It would be faster: about half of a list's time is RLS asking about prices and venues for every event (D20). But then one forgotten filter shows drafts to everybody (`docs/decisions/phase-4.md`, D17).

**Checking every event before it is listed.** Nothing false would ever be shown. But it holds up everybody for the sake of a few, and a flash sale cannot wait for office hours (D21).

**A page for Kataar's decisions.** Easier than typing commands, and it works from anywhere. But an account that may decide about every organizer is worth stealing, and with a few organizers a week a page is not worth that danger. It comes when a second person works on this, or with more than about 20 decisions a day (D21).

**A shelf "Popular", or places that organizers pay for.** Most sites have the first, and the second earns money. But a popular shelf feeds itself: what stands there sells, and what sells stands there (D20). And the owner decided against paid places. A public page promises that nobody pays (D10).

## Limits today

- **About 10,000 events on sale.** With that many, on a busy laptop, all of India took 186 ms, one city 140 ms and a search 196 ms (median of nine, D25). Our own target of 150 ms is already missed there, so the table for Explore has to come before.
- **No typing mistakes** are forgiven, search works in the Latin script only, and prices are compared as if all were in rupees.
- **Different questions are not kept apart.** Somebody who asks something new all the time can slow Explore down for others, not the buying. A limit in front of the API is planned for that.
- **Known ends:** the yes needs a person, and nobody is on call at night yet. The sitemap stops at 45,000 events. The figures of `pnpm operator numbers` read one organization after the other, about a minute at 10,000 of them.

## Questions you may be asked

**1. How does your search work without a search engine?**
It cuts the text into words and gives each word its meanings: a city, a type, a category, or plain text. Then it asks Postgres for events where every word is found somewhere, in the name, the performers, the venue, the city or the organizer. It works up to about 10,000 events on sale. After that it needs a table of its own.

**2. How do you rank results?**
By date, by price, or by what is new. There is no hidden score. An order that people can check is worth more to us than a clever one, and nobody can write their text so that it climbs.

**3. Why a cursor and not page numbers?**
Page numbers count from the top. If something new appears on top, everything moves by one and people see events twice or miss them. A cursor says "after this event, with this price", so the next page always goes on from there.

**4. How can one page show events of all organizers when your database separates them?**
There is a second, read-only door. A transaction that calls itself public sees published events, their venues and prices, and which organizers have our yes. Nothing else. Buyers and orders have no such rule, so they are empty for it, even if a query asks for them.

**5. What stops browsing from hurting a sale?**
Three things. The same question reaches the database once in 15 seconds for each process. Explore has four connections of its own, apart from the twenty for buying. And a question that takes longer than two seconds is stopped with a clear "very busy".

**6. How many tickets are left is private. How can you show the first date with places?**
The public query cannot ask for it. So we ask for the page, count the places of the shown dates inside each organization, and remember those that are sold out. If one of them was shown, we ask again and pass over it. Three rounds at most, and mostly one.

**7. What would you change for a hundred times more events?**
First a table of its own for Explore, with one row for each event on sale. It is filled from what is there already, so it can be built on any day. In our figures it turns 594 ms into 30 ms with 100,000 events. A search service comes only when people search in several scripts, or when that table is too slow as well.

## Read the code in this order

1. `apps/api/src/modules/discover/controllers/discover.controller.ts`: the four questions that can be asked.
2. `apps/api/src/modules/discover/services/discover.service.ts`: one list from the question to the answer.
3. `apps/api/src/modules/discover/helpers/on-explore.ts`: who may be shown, and how a word is compared.
4. `apps/api/src/modules/discover/domain/search-terms.ts`: what the typed words mean.
5. `apps/api/src/modules/discover/repositories/listed-events.ts`: the query, with one card for a series and six for a day.
6. `apps/api/src/common/db/tenant-db.service.ts`: the public door beside the others.
7. `apps/api/src/modules/discover/services/chosen-dates.service.ts`: the rounds for dates that are sold out.
8. `apps/api/src/modules/discover/domain/shelf.ts`: the rules of a shelf, in one page.
9. `apps/api/src/modules/trust/services/checks.service.ts`: Kataar's yes. Then `apps/api/src/operator/domain/command.ts`, every command of Kataar's own staff.

Every file of these modules is in the [file map](../files/api-finding.md).
