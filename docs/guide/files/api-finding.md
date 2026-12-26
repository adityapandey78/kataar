# API: finding and running

Every source file of six parts: Explore (`discover`), Kataar's yes and reports (`trust`), what a person keeps (`wishes`), orders and reports for organizers (`sales`), Kataar's own commands (`operator`),
the package that API and website share (`packages/shared`), and the package for organizers' own software (`packages/sdk`).

The stories behind them are in two chapters: [finding events](../features/11-finding-events.md) and [everyday tools](../features/14-everyday-tools.md).

**How to read a module.** A request comes in at `controllers`. A `dto` checks its size and shape. A file in `services` owns the use case. The rules are in `domain`, as plain functions without a database.
Longer queries are in `repositories`, and small pieces that several of them need are in `helpers`. Tests of the rules are in `__test__` folders beside the files they are about, and are not listed here. Tests with a real database are in `apps/api/test`.

## Discover

Explore: lists across all organizers, search, filters, shelves, suggestions, and counts of what people look for. It only reads, through the public door of the database, which sees published events and nothing else. Open
`apps/api/src/modules/discover/services/discover.service.ts` first, then `apps/api/src/modules/discover/helpers/on-explore.ts`, which says what may be shown at all.

### `apps/api/src/modules/discover/`

| File | What it does |
|---|---|
| `discover.module.ts` | Puts the module together. Gives out four services: the memory for answers, the places left, an event's place on Explore, and Kataar's figures |

### `apps/api/src/modules/discover/constants/`

| File | What it does |
|---|---|
| `filters.ts` | The names of the seven filters. Queries use them to leave out one filter while they count its choices |
| `shelves.ts` | How long an event is new |

### `apps/api/src/modules/discover/controllers/`

| File | What it does |
|---|---|
| `discover.controller.ts` | The four public routes under `/v1/discover`: a list, the shelves, suggestions while typing, and the overview for our sitemap |

### `apps/api/src/modules/discover/domain/`

The rules about words, shelves and counts are in `packages/shared/src/helpers`, because the demo without a server follows them too.

| File | What it does |
|---|---|
| `card-availability.ts` | Works out what a card says about places and other dates, from the dates of its series and how many places each has |
| `cursor.ts` | Writes and reads the note that says where the last page ended. Refuses one that was made up or belongs to another order |
| `places-left.ts` | Turns numbers into the word "many", "few" or "none", so that nobody outside learns how much was sold |
| `search-record.ts` | Decides whether a question was a search, and removes words that could say who somebody is before they are counted |
| `series.ts` | Chooses the one date that stands for a series, and counts how many other days or times there are |
| `shelf-place.ts` | Explains to an organizer on which shelf an event stands, or why it does not. Reads this from the shelves themselves |

### `apps/api/src/modules/discover/dto/`

| File | What it does |
|---|---|
| `discover-query.dto.ts` | Everything that a list can be asked for: words, city, days, price, filters, order, page size and cursor |
| `shelves-query.dto.ts` | The city of the shelves. Without one they are for all of India |
| `suggestions-query.dto.ts` | What was typed so far, and the city that is chosen. Nothing typed is allowed, and answers with what to try |

### `apps/api/src/modules/discover/helpers/`

| File | What it does |
|---|---|
| `cards.ts` | The columns that a card needs, and the step from a row to a card. Wished events use it too |
| `list-order.ts` | The three orders of a list as SQL: soonest, price, newest. Each comes with its condition for "after the cursor" |
| `on-explore.ts` | Says which events may be on Explore, and how a city, a period and a word are compared. Every query here uses it |
| `search-conditions.ts` | Turns a whole question into conditions for the database, with each filter kept apart so that it can be left out |
| `shelf-lists.ts` | What fits each shelf, as a condition for the database |
| `visits.ts` | The rules about indoors, children and level, as a query asks them. The same rules for pages are in the shared `visit.ts` |

### `apps/api/src/modules/discover/repositories/`

| File | What it does |
|---|---|
| `filter-counts.ts` | Counts all choices of all filters in one look at the events. Also counts festivals by month |
| `listed-events.ts` | Reads one page of a list: one card per series, and a few of each day where every organizer has a turn |
| `named.ts` | Finds events, performers and organizers by name, three of each, for the suggestions |
| `shelf-candidates.ts` | Reads up to 20 events for each shelf that could stand on it, with five of one organizer at most, so that nobody crowds out the others |

### `apps/api/src/modules/discover/services/`

| File | What it does |
|---|---|
| `chosen-dates.service.ts` | Makes sure that a series is shown by a date with places. Asks again when the shown date turns out to be sold out |
| `discover.service.ts` | Answers one list from the question to the page: checks the cursor, asks the database, counts, and notes the search |
| `explore-place.service.ts` | Tells an organizer where one event stands in its city, and what keeps it off a shelf |
| `figures.service.ts` | Kataar's own figures for `pnpm operator numbers`: tickets, searches, complete listings, and words for missing types |
| `filter-counts.service.ts` | Puts the counts of the first page together, also for a city that only its organizers know |
| `overview.service.ts` | Counts what is on by city and type, once for everybody. The suggestions and the sitemap live from it |
| `places-left.service.ts` | Counts sold and held places inside each organization, and remembers the word for 30 seconds in Valkey |
| `response-cache.service.ts` | Keeps each answer for 15 seconds in the memory of the process, so that a crowd with one question costs one query |
| `search-tally.ts` | Counts searches in memory and writes them every 10 seconds. Deletes the words after 90 days |
| `shelves.service.ts` | Fills up to nine shelves of a place, or "Elsewhere in India" for a small one, with at most three questions to the database: how many there are, the language of the place, and the candidates of all shelves at once |
| `suggestions.service.ts` | Answers while somebody types: nine suggestions at most, of kinds, cities, events, artists and organizers |

### `apps/api/src/modules/discover/types/`

Types stand apart from the code, in a file named after the folder that uses them.

| File | What it does |
|---|---|
| `domain.ts` | The shapes that the rules work with, such as a cursor and what decides on which shelf an event stands |
| `helpers.ts` | One row of a card as it is read, and what is known about its places and other dates |
| `repositories.ts` | What a query needs to read a page and an order of a list as SQL |
| `services.ts` | The conditions of a search, an event with its number of places, and the figures for Kataar |

## Trust

Who may be on Explore, and what people report about events. The module has no routes. A report comes in through the store, the first question for a check comes from publishing an event, and decisions come from the operator's commands.
Open `checks.service.ts` first.

### `apps/api/src/modules/trust/`

| File | What it does |
|---|---|
| `trust.module.ts` | Puts the module together and gives both services to others |

### `apps/api/src/modules/trust/dto/`

| File | What it does |
|---|---|
| `report-event.dto.ts` | A report from anybody: one of five reasons, some words, and an address if they want an answer |

### `apps/api/src/modules/trust/services/`

| File | What it does |
|---|---|
| `checks.service.ts` | Kataar's one yes for an organizer: asks for it once, writes the decision, and has the organizer told |
| `event-reports.service.ts` | Takes reports about events, limits how many one address can send, and keeps them hidden from the organizer |

### `apps/api/src/modules/trust/types/`

| File | What it does |
|---|---|
| `services.ts` | A decision about an organizer: yes, or not yet with a reason |

## Wishes

What a person keeps for later: saved events, and "tell me if tickets come back". These rows belong to the person, and the organizer cannot read them. Who gets a mail is decided in the worker, in
`apps/api/src/worker/services/places-back.ts`. Open `ticket-waits.service.ts` first.

### `apps/api/src/modules/wishes/`

| File | What it does |
|---|---|
| `wishes.module.ts` | Puts the module together, with Explore for the cards and the check for robots |

### `apps/api/src/modules/wishes/controllers/`

| File | What it does |
|---|---|
| `stop-waiting.controller.ts` | The one route without sign-in: stops the mails about an event with the code from the mail |
| `wishes.controller.ts` | The routes of a signed-in person: read the lists, save an event, wait for tickets, and end both |

### `apps/api/src/modules/wishes/dto/`

| File | What it does |
|---|---|
| `stop-waiting.dto.ts` | The code from the mail. It comes in the body, because addresses are written into logs |

### `apps/api/src/modules/wishes/repositories/`

| File | What it does |
|---|---|
| `make-room.ts` | Keeps the limit for one person, also when two requests come at once. Throws out events that are over first |

### `apps/api/src/modules/wishes/services/`

| File | What it does |
|---|---|
| `saved-events.service.ts` | Saves an event for a person, 100 at most, and takes it off again |
| `ticket-waits.service.ts` | Puts a person on the list for a sold out event, after checking that there is something to wait for |
| `wishes.service.ts` | Reads both lists of a person, as ids for the buttons and as cards for the page |

### `apps/api/src/modules/wishes/types/`

| File | What it does |
|---|---|
| `helpers.ts` | What `make-room.ts` needs to know: whose list, which event, how many are allowed |

## Sales

What organizers read about their business: how shows sell, orders, money, reports, the till and the download. It writes nothing except a note about each download. Open
`apps/api/src/modules/sales/repositories/orders.ts` first, because it says what an order is. Then `apps/api/src/modules/sales/repositories/receipts.ts`, where the money comes from.

### `apps/api/src/modules/sales/`

| File | What it does |
|---|---|
| `sales.module.ts` | Puts the module together, with Explore for an event's place there and the check for robots for its figures |

### `apps/api/src/modules/sales/controllers/`

| File | What it does |
|---|---|
| `orders.controller.ts` | The routes for the list of orders, one order, and the money page |
| `reports.controller.ts` | The routes for the sales report, the till of a day, and the download of orders as a file |
| `shows.controller.ts` | The reading routes under `/v1/events`: lists, sales, dates, place on Explore, refunds after a cancellation, fairness |

### `apps/api/src/modules/sales/domain/`

| File | What it does |
|---|---|
| `add-up.ts` | Adds up several rows of figures into one, field by field |
| `csv.ts` | Writes a row of the download so that a spreadsheet reads it right, and never runs text from a stranger as a formula |
| `period.ts` | Turns two days in India into two moments. Refuses dates that do not exist and more than 366 days |

### `apps/api/src/modules/sales/dto/`

| File | What it does |
|---|---|
| `list-query.dto.ts` | What the lists of shows and of orders can be asked for: a page, a status, a search, dates |
| `report-query.dto.ts` | The days of a report or of a till, as plain dates like 2027-01-31 |

### `apps/api/src/modules/sales/repositories/`

| File | What it does |
|---|---|
| `batch-sales.ts` | Reads what each price step of an event has sold, and what of it can still be changed |
| `orders.ts` | Reads orders: sold holds, together with payments that came too late and had to go back |
| `receipts.ts` | Adds up the ledger to sales, refunds, fee, GST and the organizer's share, per show, day or order |
| `section-sales.ts` | Reads what each section of an event has sold and what is held, at the price that counts now |
| `show-rows.ts` | Reads the lists of shows: upcoming, over and drafts. Can make one row out of all dates of a series |

### `apps/api/src/modules/sales/services/`

| File | What it does |
|---|---|
| `fairness.service.ts` | How the tickets were spread: buyers by number of tickets, the check for robots, and the times in the queue |
| `money.service.ts` | The money page: what is the organizer's, what went to fees, and what is owed to buyers, per currency |
| `orders-file.service.ts` | Sends orders as a file, 1,000 at a time, and writes each download into the activity |
| `orders.service.ts` | The list of orders with its search, and one order with its tickets, payment and refunds |
| `refund-progress.service.ts` | Before a cancellation: whom it concerns. After it: how far the refunds are, and what has to be paid back by hand |
| `reports.service.ts` | The sales report for some days: totals, per day and per show |
| `shows.service.ts` | How shows sell, for the whole team. Adds the money only for those who may see orders |
| `till.service.ts` | What has to be in the drawer for one day: sold and given back, by way of payment |

### `apps/api/src/modules/sales/types/`

| File | What it does |
|---|---|
| `domain.ts` | A period: from a moment until just before another |
| `repositories.ts` | A found order, and what the queries for orders and shows need |
| `services.ts` | The figures that reports add up |

## Operator

Kataar's own commands, `pnpm operator`. They run as a separate process on the server, and no route of the API leads here. The rules for events are in
`apps/api/src/modules/catalog/services/moderation.service.ts`. Open `apps/api/src/operator/domain/command.ts` first: its help text lists every command.

### `apps/api/src/`

| File | What it does |
|---|---|
| `operator.ts` | Starts the process, runs one command, prints the answer and ends. A refusal is printed as one sentence. Shows the help for an incomplete command |

### `apps/api/src/operator/`

| File | What it does |
|---|---|
| `operator.module.ts` | Puts together what the commands need. Keeps the workflow engine off, so that a short command never takes over open payments |

### `apps/api/src/operator/constants/`

| File | What it does |
|---|---|
| `commands.ts` | The names of the 16 commands |

### `apps/api/src/operator/domain/`

| File | What it does |
|---|---|
| `command.ts` | The help text, and the check of what was typed. An incomplete command does nothing at all |

### `apps/api/src/operator/helpers/`

| File | What it does |
|---|---|
| `numbers.ts` | Writes the figures of the last four weeks as text for the terminal |
| `refusal.ts` | Turns an expected error into one printable sentence. An unexpected one stays an error |

### `apps/api/src/operator/services/`

| File | What it does |
|---|---|
| `operator.service.ts` | Runs each command by calling the module that knows how. Writes the list of what waits, what was reported and what is picked |

### `apps/api/src/operator/types/`

| File | What it does |
|---|---|
| `domain.ts` | Every command with exactly the values it needs, so that none can run without its event or its reason |

## The shared package

What the API and its clients must agree on, defined once: words such as a status, the shape of each answer, and small rules that both sides calculate. If one side changes, the other fails the typecheck. Nothing here
knows a database or a browser. Open `packages/shared/src/index.ts` first, then `packages/shared/src/constants/event.ts` and `packages/shared/src/contracts/store.ts`.

### `packages/shared/`

| File | What it does |
|---|---|
| `package.json` | Names the package and its one entrance. It has no dependencies at run time |
| `tsconfig.json` | TypeScript settings. Allows only types that Node can cut away, because Node runs these files as they are |

### `packages/shared/src/`

| File | What it does |
|---|---|
| `index.ts` | The one entrance: gives out everything below |

### `packages/shared/src/constants/`

Fixed words and numbers. Most files have a constant, its type, and the list of its values for a check or a menu.

| File | What it does |
|---|---|
| `access.ts` | The six roles of a team, the permissions, and which role has which. The only place that says so |
| `account.ts` | Shortest password, and the longest names of a person and an organization |
| `audit.ts` | Every action that the activity can show, sorted into groups for its filter |
| `auth-errors.ts` | The error codes of the sign-in library, in its own words. Our own codes are in `errors.ts` |
| `box-office.ts` | The ways to pay at the door: cash, UPI, card, free |
| `checkout.ts` | The states of a payment and of a refund, and the reasons for a refund |
| `cities.ts` | 193 cities of India by state, with their suburbs and other names. The search reads it through `helpers/cities.ts` |
| `codes.ts` | How long a ticket code lives, and how many digits a sign-in code has |
| `durations.ts` | A second, a minute, an hour and a day in milliseconds, so that nobody writes 86400000 |
| `errors.ts` | The error codes of our API, such as `hold.sold_out`. A code never changes once it is out |
| `event-type-names.ts` | What people read for each of the 62 types, once for one event and once for a list |
| `event-type-words.ts` | Other words that find a type, in several languages: "kutcheri" for Indian classical. Used for search |
| `event-types.ts` | The 62 types themselves, the category of each, and the seven that stand in a second one |
| `event.ts` | States of an event, kinds of sections, the 13 categories, the orders of a list, and "many, few, none" |
| `explore.ts` | The numbers behind the pages of Explore, such as how many events a shelf needs, and why an event misses one |
| `hold.ts` | The states of a hold, and the reasons why a price step is over |
| `http.ts` | The five methods of HTTP that we use, as constants |
| `languages.ts` | The languages an event can be in, by their short codes |
| `limits.ts` | The largest sizes of what people can type or create, so that a form and the API refuse the same |
| `listing.ts` | The points of the listing check, such as poster, address and language |
| `media.ts` | Kinds, sizes and states of files, and why a picture was refused |
| `order.ts` | The states of an order, the lists of shows, and the 7 days to give back a moved ticket |
| `organizer-profile.ts` | The shape of an Indian tax number and of a phone number |
| `payments.ts` | The two payment companies |
| `payouts.ts` | States of payouts and bank accounts, waiting times before a payout, and the shape of Indian bank details |
| `preferences.ts` | What a person can choose for the screens: dark or light, the clock, the timezone |
| `query.ts` | Fixed words in addresses, such as `true` and `coming` for all coming dates |
| `reports.ts` | The timezone in which reports count their days: India |
| `shelves.ts` | The numbers of Explore's shelves: which ones a small city has, and the currency of "Under ₹500" |
| `shield.ts` | The header and the error code of the check for robots |
| `store-slug.ts` | Why the address of a store is refused: wrong shape, or reserved for us |
| `ticket.ts` | The two states of a ticket: valid and cancelled |
| `trust.ts` | Where an event stands with Explore, and the five reasons for a report |
| `video.ts` | Types and limits of videos, why one was refused, and the states of a greeting |
| `visit.ts` | How hard an outing or a class is, indoors or outdoors, what happens when it rains, and what is usual |
| `waiting-room.ts` | The states of a waiting room, the kinds of signed passes, and how long a turn lasts |
| `webhooks.ts` | The messages a webhook can send, their states, and the limits |

### `packages/shared/src/contracts/`

The shapes of answers. The API returns them, and the website reads them as `Json<...>`.

| File | What it does |
|---|---|
| `account.ts` | Who is signed in, their organizations and permissions, and the members of a team |
| `api-key.ts` | API keys in a list, and the one answer that shows a new key in full |
| `audit.ts` | One entry of the activity: who did what to which thing |
| `availability.ts` | Free places for organizers, and the messages of the live seat map |
| `catalog.ts` | Venues and events as an organizer sets them up. What buyers see is in `store.ts` |
| `checkout.ts` | One payment with its state, its refunds and the time it runs out |
| `discover.ts` | Everything Explore answers: lists, counts, shelves, suggestions, and an event's place there |
| `fairness.ts` | The fairness report. Only counts, never names |
| `hold.ts` | A hold with its seats and its end, and what is said when the price has changed |
| `json.ts` | Turns a contract into what a client really gets: dates arrive as text |
| `media.ts` | A picture in its sizes, and the address to send a new one to |
| `my-tickets.ts` | A buyer's tickets, holds and refunds in all stores together |
| `organizer-profile.ts` | Who sells, by law: name, address, contact and tax number |
| `payouts.ts` | The bank account, past payouts, and what is still to come for each event |
| `people.ts` | Performers and sponsors of an event |
| `place.ts` | A point on the map, and a gate |
| `reports.ts` | The sales report: totals, days and shows |
| `sales.ts` | Shows and orders with their figures, receipts, the money page and the till |
| `seat-map.ts` | Where sections, rows and the stage stand in the drawing of a hall |
| `store.ts` | Events as buyers see them: in a list, on their own page, and as dates of a series |
| `ticket.ts` | One ticket, and its codes for the next minutes |
| `video.ts` | A video in its finished form, and a greeting with its link |
| `visit.ts` | What a visitor is told before coming: level, what to bring, weather, opening hours |
| `waiting-room.ts` | What people see while they wait, and what the API and the gate tell each other |
| `webhook.ts` | Webhooks, their deliveries, and the message itself |
| `wishes.ts` | The ids of saved and awaited events, and the same as cards |

### `packages/shared/src/helpers/`

Small rules that both sides calculate, as plain functions.

| File | What it does |
|---|---|
| `access.ts` | Asks whether a role has a permission, and whether a text is a role at all |
| `address.ts` | Writes the address of a venue on one line, with the city once and not twice |
| `batches.ts` | Finds the price step that sells now, or comes next. API, page and reports all ask here |
| `booking-fee.ts` | The booking fee with GST, the full price for a buyer, and the way back from a full price |
| `cities.ts` | Finds a city by any of its names, its state, or its first letters. The list itself is in `constants/cities.ts` |
| `draw.ts` | The lottery of the waiting room: shuffles numbers so that anybody with the seed can check it afterwards |
| `event-times.ts` | When an event ends, until when it sells, and to which day a long night belongs |
| `event-types.ts` | The category of a type, and which types stand in a category as guests |
| `filter-counts.ts` | Turns raw counts into what Explore shows: one name per city, the fullest first, prices with the booking fee |
| `india-days.ts` | The day in India for a moment, the start of a day, and the days of this weekend |
| `list-days.ts` | Groups the events of a page of Explore by day, with how many match on each day in all |
| `listing-check.ts` | Says which parts of a listing are there and which are missing. An outing is asked other things than a concert |
| `payouts.ts` | Whether an event may be paid out: not while Kataar has stopped it, except to take off what is owed |
| `plural.ts` | "1 ticket" and "2 tickets" |
| `reference.ts` | The short order number: the last 8 characters of an id, in capitals |
| `room-keys.ts` | The names of all keys of a waiting room in Valkey, which the API and the gate both use |
| `running.ts` | Says where events stand that have begun already: at the end of the first day, not on top of the list |
| `search-terms.ts` | Gives typed words their meaning: a city, a type, a category or plain text. The heart of the search |
| `seat-bits.ts` | Reads and changes the live map, where each seat is one bit |
| `seat-map.ts` | Finds the section, row and number of a seat by its place on the live map |
| `series.ts` | Finds the season pass that must be cancelled first, before the last date of a series is |
| `shelf.ts` | The rules of a shelf: places left, two of one organizer, complete ones first, and no shelf below four events. Fills all of a page in turn, so that no event stands on two |
| `signed-token.ts` | Makes and checks the signed passes of the waiting room, in Node and in browsers |
| `store-slug.ts` | Checks the address of a store, suggests one from its name, and keeps our own pages free |
| `suggestions.ts` | Finds the kinds and cities that fit what was typed, counts them from the shared list of groups, and says how many names have room below them |
| `type-search.ts` | Compares typed words with the names of types, without accents, spaces and signs |
| `values-of.ts` | Lists all values of a constant, for a check, a menu or a database type |
| `visit.ts` | Works out what is usual for an event: an outing, for children, indoors, and which words for its level fit |
| `web-address.ts` | Checks that a link is a whole `https` address, without a name or password in it |

### `packages/shared/src/types/`

| File | What it does |
|---|---|
| `explore.ts` | What Explore's rules take and give: a candidate for a shelf, a group to count, the meaning of words |
| `helpers.ts` | The types that the helpers work with, and `ValueOf`, which makes a type out of a constant |

## The SDK

A small package for organizers who want to sell from their own software: a typed client for the API and a check for webhooks. The largest part is made by a script from the API's own description, so that both never drift apart. It is not published yet.
Open `packages/sdk/README.md` first, then `packages/sdk/src/client.ts`.

### `packages/sdk/`

| File | What it does |
|---|---|
| `README.md` | How to use the package, with an example for a sale and one for a webhook, and how to make it anew |
| `openapi.json` | The description of the public API, made from the code of the API. The input for the script below. Not written by hand |
| `package.json` | Names the package and its scripts. It has no dependencies at run time |
| `tsconfig.json` | TypeScript settings, for the code and the script |

### `packages/sdk/scripts/`

| File | What it does |
|---|---|
| `generate.ts` | Reads `openapi.json` and writes `src/generated.ts`: a type for each shape and a method for each route |

### `packages/sdk/src/`

| File | What it does |
|---|---|
| `client.ts` | Sends the requests: the key, a time limit, safe repeats with one idempotency key, clear errors, and going through pages |
| `generated.ts` | All types and methods, such as `kataar.holds.place`. Made by the script, so never change it by hand |
| `index.ts` | The entrance: says what users of the package can import |
| `webhooks.ts` | Checks that a message really comes from Kataar and is not older than 5 minutes, then reads it |

## The demo without a server

The website can be shown without the API: this package answers it from saved files. The design is in `docs/decisions/phase-8.md`, D10. Open `packages/demo/src/answer.ts` first: it lists every question that the demo can answer.

### `packages/demo/`

| File | What it does |
|---|---|
| `package.json` | Names the package and its two entrances: the answers, and the pretend payment window |
| `tsconfig.json` | TypeScript settings. Knows the browser's words, because the payment window runs there |

### `packages/demo/src/`

| File | What it does |
|---|---|
| `account.ts` | Who is signed in, their preferences, their sessions and the activity |
| `answer.ts` | The table of all routes. Finds the one that fits, and turns what it gives into an answer or a refusal |
| `enter.ts` | The two doors: signs a visitor in as Asha or Meera, and leads on |
| `index.ts` | The entrance: `answer` and `enter` |
| `payment-window.ts` | Stands in for Razorpay's payment window in the browser. `pnpm demo` uses it too |
| `recording.ts` | Reads the saved answers, with all dates moved to today |

### `packages/demo/src/buying/`

| File | What it does |
|---|---|
| `live.ts` | Other people who buy seats while a visitor looks at the hall |
| `orders.ts` | Holds seats, takes the pretend payment, and says what became of it |
| `room.ts` | The waiting room, worked out from the clock |
| `store.ts` | The page of a store, an event, its hall, and the other dates of a series |
| `tickets.ts` | A visitor's tickets, new and saved ones, and their codes, which open no door |
| `wishes.ts` | Saved events, and those somebody wants to hear about |

### `packages/demo/src/constants/`

| File | What it does |
|---|---|
| `demo.ts` | The two sides, the names of the cookies, the demo's own refusals, and how ids are made up |

### `packages/demo/src/data/`

Saved by `apps/web/demo/record.ts`. Never changed by hand.

| File | What it does |
|---|---|
| `buyer.json` | What the API answered to Asha |
| `events.json` | More than 600 events, each with its card, its page and its hall |
| `organizer.json` | What the API answered to Meera |
| `places.json` | Stores, series and halls that several events share, and the moment all of this was saved |

### `packages/demo/src/explore/`

| File | What it does |
|---|---|
| `counts.ts` | Counts how many events each filter would leave |
| `discover.ts` | The list of Explore: finds, sorts, and gives out one page |
| `filters.ts` | One small rule for each filter |
| `question.ts` | Reads what was asked from the address |
| `shelves.ts` | Finds the candidates for each shelf. The shared rules choose among them |
| `suggestions.ts` | What fits while somebody types, and the overview for our sitemap |

### `packages/demo/src/helpers/`

| File | What it does |
|---|---|
| `made-up-ids.ts` | Makes ids for seats and orders that are always the same for the same thing |
| `move-dates.ts` | Moves the future by whole weeks and the past with the clock |
| `refusal.ts` | A no in the way the API says it |
| `visit.ts` | Reads and writes the cookie that keeps what a visitor did |

### `packages/demo/src/organizer/`

| File | What it does |
|---|---|
| `answers.ts` | Events, money, payouts, the report and the door, as they were saved and less what was refunded |
| `orders.ts` | The list of orders with its search, and one order |
| `recorded.ts` | Gives out what Meera was answered, and only to her |
| `refunds.ts` | Refunds an order, and takes it off everywhere: the event, the money, the payout and the report |

### `packages/demo/src/types/`

| File | What it does |
|---|---|
| `account.ts` | A person of the demo |
| `buying.ts` | An order beside its event, and one ticket of it |
| `explore.ts` | An event as the demo keeps it, and what Explore can be asked |
| `organizer.ts` | An order and an event as the organizer's pages read them |
| `payment.ts` | What our checkout hands to the payment window |
| `question.ts` | What every answer gets: the address, who asks, the time and what they did |
| `recording.ts` | The shape of the saved files |
| `visit.ts` | What the cookie holds |
