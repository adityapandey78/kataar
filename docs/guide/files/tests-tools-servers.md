# File map: tests, tools and servers

Everything around the programs: the tests that start real databases, the migrations, the browser tests, the demo, the load tests, our own checks, what goes to servers, the rules for coding agents, and the documents.

The reasons are told in [Tests and quality](../features/18-tests-and-quality.md) and [Servers](../features/19-servers.md).

**How to read it:** one table for each folder. Unit tests stand in `__test__` folders beside the file they are about, and stories (`*.stories.tsx`) beside the part they show. Neither is listed.

## The API's tests with real databases

These tests send requests to the whole API, with a real Postgres and Valkey in containers. A name with `e2e` goes through HTTP from the outside, `property` means random input against a model.
Open `support.ts` first, then `inventory-concurrency.test.ts`.

### `apps/api/test/`

| File | What it does |
|---|---|
| `access.e2e.test.ts` | Each role may do exactly what it allows, and nobody changes a team without the right to |
| `account.e2e.test.ts` | Who am I, preferences, switching between organizations, and passwords |
| `api-key-verification.test.ts` | A busy API key does not write to the database on each request. Switched off and expired keys are refused |
| `all-of-india.e2e.test.ts` | The shelves for all of India, and what a small city shows in place of its own. In a database of its own, because it counts every city |
| `auth-rate-limit.e2e.test.ts` | The limit for signing in counts each visitor alone, also behind a load balancer, and a made up address does not help |
| `batches-way-out.property.test.ts` | Random batches: whatever is refused about them, the organizer can change something to put it right |
| `batches.e2e.test.ts` | Tickets in batches: set up, one after the other, with a number of tickets, and changed while on sale |
| `batches.property.test.ts` | Random sequences of buying in batches against a model: the price is right, and none sells more than it has |
| `box-office.e2e.test.ts` | Selling at the door: how it was paid, free tickets, cancelling, and the sums of the till |
| `browser-stack.ts` | Starts everything that stands behind the browser tests: stores, the built API, worker, gate and the fakes |
| `buyer-limits.e2e.test.ts` | Tickets for one person and unpaid holds stay within their limits, also when requests come at once |
| `cancel-event.e2e.test.ts` | A cancelled event: everybody gets their money back once, also who is paying at that moment |
| `catalog.e2e.test.ts` | Venues, events and drafts: created, listed, changed, put on sale |
| `chaos.e2e.test.ts` | Kills the built API in the middle of refunds and payments, sends storms of messages, then checks every rupee |
| `checkout-driver.ts` | Helper: plays a buyer from hold to payment message, and waits until something has become true |
| `checkout.e2e.test.ts` | Paying: opening it, paying in time, too late or twice, refunds, and asking the payment company what we missed |
| `clips.ts` | Makes tiny videos for tests, among them one that points to other files |
| `containers.ts` | Starts Postgres and Valkey in containers, with the same users and migrations as a deploy |
| `delete-draft.e2e.test.ts` | A deleted draft takes its prices, batches, pictures and video along, and leaves its name in the activity |
| `discover.e2e.test.ts` | Explore: the list, search, suggestions, and what may be remembered in a cache |
| `explore-filters.e2e.test.ts` | Filters by setting, children, level and festival, and how many events each choice would give |
| `figures.e2e.test.ts` | Kataar's own figures: tickets of all stores, complete listings, searches that found nothing |
| `fixtures.ts` | Helper: small venues, and an event on sale made in one call |
| `global-setup.ts` | Runs once before a group of test files: starts the stores and hands out their addresses |
| `greetings.e2e.test.ts` | A performer sends a video through a link without an account, and buyers see it after a yes |
| `http-protections.e2e.test.ts` | Safety headers, the limit for each address, and who is believed about it behind load balancers |
| `idempotency.test.ts` | A request that is sent twice with the same key runs once and gets the same answer |
| `identity.e2e.test.ts` | From signing up to a working API key, and organizations that never see each other |
| `inventory-concurrency.test.ts` | Races: many buyers grab the same seats in one moment, and nothing is sold twice |
| `inventory.e2e.test.ts` | Holds, confirming and releasing, one rule after the other |
| `inventory.property.test.ts` | Random stories of holding, buying and waiting, compared with a simple model after each step |
| `ledger.test.ts` | Entries balance, are written once, and Postgres refuses one that does not balance |
| `listing-check.e2e.test.ts` | What a listing misses: an end that was guessed, and where an event stands on Explore |
| `live-availability.e2e.test.ts` | The live seat map: a snapshot first, then each change within a second |
| `make-video.test.ts` | Videos made anew with `ffmpeg`: format, size, direction, and which files are refused |
| `migrate.test.ts` | A migration gives up when a table is busy, and works when it is run again |
| `move-event.e2e.test.ts` | An event on a new date: every buyer is told once and may give the ticket back |
| `on-sale-now.property.test.ts` | "On sale now" in a query says the same as on the page, a millisecond before and after each change |
| `operator.e2e.test.ts` | A command of Kataar's own staff answers, and takes over no work that an API left unfinished |
| `payment-providers.test.ts` | Our code for Razorpay and Stripe against the fake: payments, refunds, failures, signatures |
| `payouts.e2e.test.ts` | Money goes to an organizer two days after the event, once, and is followed to the bank |
| `people.e2e.test.ts` | Performers and sponsors: named, changed, shown, with pictures |
| `picks.e2e.test.ts` | Events picked by a person at Kataar, their shelf on Explore, and the command for it |
| `pictures.e2e.test.ts` | Posters: sent straight to the storage, checked, drawn anew. The original stays private |
| `places-back.e2e.test.ts` | When places of a sold out event return, those who asked get a mail, in order and not too often |
| `razorpay-route.test.ts` | Sending an organizer's share: never twice, also when an answer is lost |
| `rls.test.ts` | Postgres itself keeps one organization's rows from every other. Checks that each table has the rule |
| `sales.e2e.test.ts` | What an organizer reads (events, orders, report, activity) and what a buyer reads about their tickets |
| `sdk.e2e.test.ts` | Sells through our SDK, as an organizer's own software would, once, also when the first answer is lost |
| `series-on-explore.e2e.test.ts` | A series of dates is one card on Explore, and shows the first date with places |
| `series.e2e.test.ts` | One event on many dates: made in one go, changed for one or all, and passes for all dates |
| `shelves.e2e.test.ts` | The shelves of Explore: which there are, what stands on them, and what leaves when it sells out |
| `shield.e2e.test.ts` | The check for robots before a hold and before the queue, and the report about it |
| `storage-container.ts` | Starts the picture storage (SeaweedFS) in a container, for the tests with files |
| `store.e2e.test.ts` | A buyer's requests: signing in with a mailed code, looking at a store, buying |
| `support.ts` | The base of all these tests: a test API, a clock that jumps, caught mails, organizers and signing in |
| `tickets.e2e.test.ts` | One ticket for each seat, issued once, with codes that change |
| `trust.e2e.test.ts` | Checked organizers, events taken off Explore, stopped sales, reports, and the mails about them |
| `videos.e2e.test.ts` | Short videos from upload to the event's page, and what is refused |
| `visit.e2e.test.ts` | Questions for outings, classes and exhibitions are kept with an event and shown |
| `waiting-room.e2e.test.ts` | Opening times, seats only for whom the gate let in, and what the organizer sees of the queue |
| `webhooks.e2e.test.ts` | Addresses of an organizer's software: added, tried, turned off, removed. Sending is in `worker.test.ts` |
| `what-buyers-need.e2e.test.ts` | Age, language, conditions, the way there and who sells |
| `wishes.e2e.test.ts` | Saved events, and "tell me if tickets come back" |
| `without-valkey.e2e.test.ts` | What still works while Valkey is away: signed-in people go on, signing in and out waits |
| `worker.test.ts` | The worker with a real Kafka: a sale becomes one mail and one webhook, also after failures |

### `apps/api/test/fakes/`

| File | What it does |
|---|---|
| `local-database.ts` | For the demo only: works on the local database as its owner, and refuses any other computer |
| `payment-providers.ts` | A small web server that behaves like Razorpay and Stripe, and fails when a test asks it to |
| `posters.ts` | Draws posters for the tests and the demo |
| `turnstile.ts` | Stands in for the check for robots (Cloudflare Turnstile) |

### `apps/api/test/unit/`

| File | What it does |
|---|---|
| `domain-error.ts` | Helper for unit tests: runs a rule and gives back the code of the error it throws |

## Migrations

Each file changes the tables once and is never edited afterwards. They run in the order of their numbers, by `apps/api/scripts/migrate.ts`. Most are generated from the schema in `apps/api/src/common/db/schema/`, and some parts, such as policies and triggers, are written by hand.
To learn the tables, read the schema and not these files.

### `apps/api/drizzle/`

| File | What it does |
|---|---|
| `0000_init.sql` | The start: people, sessions, organizations, API keys, activity log, repeated requests, and the first walls between organizations |
| `0001_catalog_and_inventory.sql` | Venues, sections, seats, events, ticket types, buckets of standing places, holds and bookings |
| `0002_hold_totals.sql` | A hold keeps its price and currency, so the buyer pays what they saw |
| `0003_hot_seat_updates.sql` | Faster holds: drops an index, leaves room in the pages of seats and buckets, and lists the seats on the hold |
| `0004_seats_primary_key_only.sql` | Drops one more index of seats, for the same reason |
| `0005_ledger.sql` | The ledger: entries and lines that can only be added, checked for balance when a transaction ends |
| `0006_integrity_fixes.sql` | A sold seat must point to a booking, and the activity log can only grow |
| `0007_checkout.sql` | Checkouts, refunds, and which payment belongs to which organization |
| `0008_refunds.sql` | When a booking was cancelled |
| `0009_buyers.sql` | A hold knows its buyer, and nobody has two active holds for one event |
| `0010_tickets.sql` | Tickets: one valid ticket for each seat, and none is ever deleted |
| `0011_outbox.sql` | The outbox for events, and what a consumer has already handled |
| `0012_seat_index.sql` | Each seat of an event gets a number, for the compact live map |
| `0013_passkeys.sql` | Passkeys, for signing in without a password |
| `0014_venue_map.sql` | Where the stage and the sections of a venue are |
| `0015_user_preferences.sql` | What a person prefers, kept with their account |
| `0016_sales_reads.sql` | Indexes for the organizer's lists, and buyers may read their own holds |
| `0017_discover.sql` | Category, description and city for Explore, and rules for what everybody may read |
| `0018_refund_attempts.sql` | Counts how often a refund was tried |
| `0019_payouts.sql` | Bank accounts of organizers, payouts, what is in each, and each attempt |
| `0020_webhooks.sql` | Addresses of organizers' software, messages to them, and the queue of what to send |
| `0021_waiting_room.sql` | When sales open, and whether there is a waiting room |
| `0022_turn_of_hold.sql` | Which turn in the waiting room a hold was made with |
| `0023_person_limit.sql` | How many tickets one person may have |
| `0024_holds_by_event_and_buyer.sql` | Swaps one index for another, to find a buyer's holds of an event |
| `0025_event_types.sql` | More categories, and a type inside each |
| `0026_event_end.sql` | When an event ends, when doors open, and until when it sells |
| `0027_what_buyers_need.sql` | Age, languages, conditions, address, gates, and who the seller is |
| `0028_gates_same_org.sql` | A gate must belong to the same organization as its venue |
| `0029_pictures.sql` | Files of pictures, the queue that checks them, and the poster of an event |
| `0030_trust.sql` | Reports, checks of organizers, a queue of mails, events off Explore and stopped sales |
| `0031_listing_check.sql` | Ends that were guessed, "for all ages", counts of searches, and buyers who came from Explore |
| `0032_series.sql` | Several dates of one event, passes for all of them, and fewer places than the venue has |
| `0033_people.sql` | Performers and sponsors of an event |
| `0034_booking_fee.sql` | The booking fee on a hold, and its accounts in the ledger |
| `0035_wishes.sql` | Saved events, and who wants to hear when places return |
| `0036_cancelled_events.sql` | When an event was cancelled |
| `0037_outings.sql` | Answers for outings and exhibitions, whether children may come, and picks by Kataar |
| `0038_short_videos.sql` | Videos, their queue, and greetings of performers |
| `0039_organizer_tools.sql` | Moved events, how a ticket at the door was paid, and refunds that a buyer asked for |
| `0040_batches.sql` | Batches with prices and numbers, which hold used which, and what each ticket cost |

### `apps/api/drizzle/meta/`

Written by `drizzle-kit`, never by hand. A snapshot holds all tables as they were after one migration, so that the tool can work out the next one.

| File | What it does |
|---|---|
| `0000_snapshot.json` | Snapshot after migration 0000 |
| `0001_snapshot.json` | Snapshot after migration 0001 |
| `0002_snapshot.json` | Snapshot after migration 0002 |
| `0003_snapshot.json` | Snapshot after migration 0003 |
| `0004_snapshot.json` | Snapshot after migration 0004 |
| `0005_snapshot.json` | Snapshot after migration 0005 |
| `0006_snapshot.json` | Snapshot after migration 0006 |
| `0007_snapshot.json` | Snapshot after migration 0007 |
| `0008_snapshot.json` | Snapshot after migration 0008 |
| `0009_snapshot.json` | Snapshot after migration 0009 |
| `0010_snapshot.json` | Snapshot after migration 0010 |
| `0011_snapshot.json` | Snapshot after migration 0011 |
| `0012_snapshot.json` | Snapshot after migration 0012 |
| `0013_snapshot.json` | Snapshot after migration 0013 |
| `0014_snapshot.json` | Snapshot after migration 0014 |
| `0015_snapshot.json` | Snapshot after migration 0015 |
| `0016_snapshot.json` | Snapshot after migration 0016 |
| `0017_snapshot.json` | Snapshot after migration 0017 |
| `0018_snapshot.json` | Snapshot after migration 0018 |
| `0019_snapshot.json` | Snapshot after migration 0019 |
| `0020_snapshot.json` | Snapshot after migration 0020 |
| `0021_snapshot.json` | Snapshot after migration 0021 |
| `0022_snapshot.json` | Snapshot after migration 0022 |
| `0023_snapshot.json` | Snapshot after migration 0023 |
| `0024_snapshot.json` | Snapshot after migration 0024 |
| `0025_snapshot.json` | Snapshot after migration 0025 |
| `0026_snapshot.json` | Snapshot after migration 0026 |
| `0027_snapshot.json` | Snapshot after migration 0027 |
| `0028_snapshot.json` | Snapshot after migration 0028 |
| `0029_snapshot.json` | Snapshot after migration 0029 |
| `0030_snapshot.json` | Snapshot after migration 0030 |
| `0031_snapshot.json` | Snapshot after migration 0031 |
| `0032_snapshot.json` | Snapshot after migration 0032 |
| `0033_snapshot.json` | Snapshot after migration 0033 |
| `0034_snapshot.json` | Snapshot after migration 0034 |
| `0035_snapshot.json` | Snapshot after migration 0035 |
| `0036_snapshot.json` | Snapshot after migration 0036 |
| `0037_snapshot.json` | Snapshot after migration 0037 |
| `0038_snapshot.json` | Snapshot after migration 0038 |
| `0039_snapshot.json` | Snapshot after migration 0039 |
| `0040_snapshot.json` | Snapshot after migration 0040 |
| `_journal.json` | The list of all migrations in their order, with the time each was made |

## Browser tests

Playwright opens the built website in Chrome, as a phone and as a desktop, with real databases behind it. Only the file that ends in `.demo.ts` has none: it opens the demo that answers itself. Each file is about one part of the site, and the names of its tests say what a person can count on.
Open `buy-tickets.spec.ts` first: it is Asha's way from browsing to a ticket.

### `apps/web/e2e/`

| File | What it does |
|---|---|
| `addresses.ts` | The addresses and ports of everything in a browser test. One setting moves them all |
| `asking.spec.ts` | How often pages ask the API, what they remember, and that nothing of one person is shown to the next |
| `batches.spec.ts` | Early bird and later prices: what a buyer reads before and while they change, and how an organizer sets them |
| `buy-tickets.spec.ts` | Buying from start to ticket: seats, sign-in, payment, limits, the check for robots, the queue |
| `cancel.spec.ts` | An organizer cancels a date or an event, and what buyers and refunds show afterwards |
| `copy.spec.ts` | The button that copies a link says so for its full time, and works without a clipboard |
| `everyday-tools.spec.ts` | Calendar file, sharing, saved events, "tell me", and picks that survive signing in |
| `explanations.spec.ts` | Names beside buttons that are only a picture, and words that explain themselves on a press |
| `explore.spec.ts` | Explore: search, filters, cities, shelves, suggestions, addresses, and what search engines read |
| `fields.spec.ts` | A wrong field says what is wrong under itself |
| `landing.spec.ts` | The first page: trying Kataar as an organizer, and the ways on for buyers and organizers |
| `listing-check.spec.ts` | What a listing still misses, answered on its own page, and how many buyers Explore brought |
| `lists.spec.ts` | Our lists and calendars: where they open, on a phone and by keyboard, and presses before the code is there |
| `loading.spec.ts` | Loaders and blank parts: where they stand, that they glow in step, and that nothing jumps |
| `long-lists.spec.ts` | Orders and activity: the next page, new rows, and filters by day |
| `organizer-states.spec.ts` | The dashboard without a connection, with failed parts, sold out and over |
| `organizer-tools.spec.ts` | Moving, copying and deleting an event, and selling at the door |
| `organizer.spec.ts` | The dashboard as a whole: signing up, team, settings, events, venues, refunds, payouts, keys |
| `outings.spec.ts` | Treks, exhibitions and festivals: their questions, filters and lists |
| `people.spec.ts` | Performers and sponsors: naming them, changing them, and what buyers see |
| `series.spec.ts` | One event on many dates: choosing a date, passes, and changes for one or all |
| `sounds.spec.ts` | Sounds of buttons and tickets, the switch for them, and silence while paying |
| `states.spec.ts` | A buyer's pages when something is slow, missing or lost, above all while paying |
| `support.ts` | Helpers for all of them: an event on sale, signing in with a mailed code, holding a seat, answers that get lost |
| `toasts.spec.ts` | Short messages: how long they stay, and that a failure can be read again |
| `trust.spec.ts` | Reporting an event, a stopped event, and where an organizer stands with Explore |
| `venue-map.spec.ts` | The seat map: picking with mouse and fingers, zoom, live changes, and a browser that cannot draw it |
| `venue-map.speed.ts` | Measures pictures a second on a map with 50,544 seats. Started by hand, not in CI |
| `venues.ts` | Venues for these tests: a theatre, a floor, and a stadium. Also used for measuring outside of a browser |
| `videos.spec.ts` | Videos and greetings: sending, waiting, playing, and what is said when it goes wrong |
| `without-server.demo.ts` | Clicks through the demo without a server: both doors, a ticket, a refund, the strip. Run by `test:demo` |

## The demo

`pnpm demo` starts everything on a laptop with invented stores, buyers and sales, to click through. No money moves, because the payment companies are the fakes of the tests.
Open `start.ts` first.

### `apps/web/demo/`

| File | What it does |
|---|---|
| `client.ts` | A person of the demo who talks to the API: signs in and sends requests |
| `crowd.ts` | Buyers who keep buying one concert while you look, until most of it is sold |
| `india-events.ts` | Names, cities and venues from which the many events are put together |
| `india.ts` | Makes stores and events all over India from them, the same on every computer |
| `know.ts` | Fills in what buyers need: languages, addresses, gates and the seller |
| `pictures.ts` | Draws posters and sends them to the storage |
| `queue.ts` | Lets 600 people join a waiting room, so that you can wait in it too |
| `record.ts` | Asks a running demo what the pages ask and saves the answers, for the demo without a server (`packages/demo`) |
| `seed.ts` | Makes the stores, the people and the first sales, Asha and Rang Bhavan among them |
| `shows.ts` | The events of the demo that were written by hand |
| `start.ts` | Starts it all: databases, fakes, API, worker, gate, website, then the seed |
| `visits.ts` | Answers for outings and exhibitions, such as what to bring, and the events that Kataar picks |

## Load tests

They measure how much Kataar can take. All are started by hand against a running API, and the results stand in `docs/benchmarks/`. Open `contention.js` first.

### `load/`

| File | What it does |
|---|---|
| `checkout.js` | Whole checkouts at a fixed rate: hold, pay at the fake, payment message |
| `contention.js` | 20,000 buyers fight for 500 seats, and exactly 500 may win |
| `count-places.sql` | How long it takes to count the free places of an event with 50,000 of them |
| `throughput.js` | Holds at a rising fixed rate, to find where answers get slow |
| `viewers.mjs` | Thousands of open seat maps at once. Runs with Node, because k6 needs too much memory for idle connections |

### `load/lib/`

| File | What it does |
|---|---|
| `organizer.js` | Shared preparation for the k6 scripts: an organizer, an API key, a venue and an event on sale |

## Our own checks

Scripts that plain Node runs, without a build. `boundaries.ts` is the one to open first: it is the architecture written as rules.

### `scripts/`

| File | What it does |
|---|---|
| `boundaries.test.ts` | Tests of the import, place and constant rules |
| `boundaries.ts` | The rules themselves: who may import whom, who changes which table, where types and fixed words live |
| `check-boundaries.ts` | Runs them over all source files, as part of `pnpm lint` |
| `check-docs.ts` | Runs the checks of `docs.ts` over all documents, as part of `pnpm lint` |
| `docs.test.ts` | Tests of the document checks |
| `docs.ts` | Finds links and file names in documents that lead nowhere, and a module diagram that differs from the code |
| `check-hook.test.ts` | Runs the hook for agents, so that it cannot break without a sound |
| `guard.test.ts` | Tests of the guard |
| `guard.ts` | Says why a coding agent may not run a command or write a file: other folders, other repositories, force, `master` |
| `try-images.ts` | Builds the four images, starts them as a server would, asks them, and checks how they stop |

## Servers

What runs around our programs. `infra/images/compose.yml` shows in one page which program needs what.

### `infra/images/`

| File | What it does |
|---|---|
| `compose.yml` | The four images with a fresh Postgres and Valkey, as in production. For `scripts/try-images.ts`, not for daily work |

### `infra/postgres/initdb/`

| File | What it does |
|---|---|
| `01-roles.sql` | Makes the two database users and the database, when Postgres starts for the first time. Laptop and tests only |

### `infra/storage/`

| File | What it does |
|---|---|
| `s3.json` | Who may use the local picture storage. Everybody may read finished files, and only we may write |

## CI

GitHub runs these for every pull request, on clean machines.

### `.github/workflows/`

| File | What it does |
|---|---|
| `ci.yml` | Types, lint, build and tests, browser tests in three parts, the demo without a server, and the images |
| `scan.yml` | Looks for packages with known faults and for keys in every commit. Also every Monday |

## Rules for coding agents and for Git

`CLAUDE.md` in the root holds the rules, and these files make them work. The hooks of Git protect everybody, the others only sessions of Claude Code.

### `.claude/`

| File | What it does |
|---|---|
| `settings.json` | What an agent must ask for, what it may never read, and which hooks run when |

### `.claude/agents/`

| File | What it does |
|---|---|
| `architecture-reviewer.md` | A reviewer that only reads: is it in the right place, written once, and do the documents match? |
| `security-reviewer.md` | A reviewer that only reads: can somebody reach other data, lose money, or sell a seat twice? |
| `test-reviewer.md` | A reviewer that only reads: which bug would every test let through? |

### `.claude/hooks/`

| File | What it does |
|---|---|
| `check.ts` | Runs our import rules after each edit, and lint and types before an agent says "done" |
| `guard.ts` | Asks `scripts/guard.ts` before each command and file change, and refuses with its reason |

### `.claude/rules/`

| File | What it does |
|---|---|
| `api.md` | Rules for work in the API |
| `shared.md` | Rules for the shared package |
| `tests.md` | Rules for tests: a promise in the name, a race, a repeat and a stranger, no waiting by the clock |
| `web.md` | Rules for the website |

### `.claude/skills/finish-module/`

| File | What it does |
|---|---|
| `SKILL.md` | The steps that end a piece of work: checks, three reviews, less code, documents, report |

### `.githooks/`

| File | What it does |
|---|---|
| `commit-msg` | Refuses a message that holds a word from the private list |
| `pre-commit` | Refuses a commit with a wrong author, an `.env` file, something like a real key, or a word from the private list |
| `pre-push` | Refuses every other repository, and `master` |

## The root

Settings that count for the whole repository. Open `package.json` first for the commands, and `README.md` for the start.

### `./`

| File | What it does |
|---|---|
| `.dockerignore` | What goes into an image: nothing but the folders named here, and never an `.env` file |
| `.env.example` | Every setting with a value for a laptop. `pnpm dev` copies it to `.env`. Production refuses its keys |
| `.gitignore` | What Git leaves out: built files, packages, `.env` |
| `.gitleaks.toml` | The few keys that everybody may know, so that the scan for keys does not report them |
| `.nvmrc` | The version of Node, for people and for CI |
| `.oxlintrc.json` | The rules of the linter, with stricter ones for some folders |
| `.prettierignore` | What Prettier leaves alone: generated files, documents, drawings |
| `.prettierrc.json` | How code is formatted: rows of 100 characters, single quotes |
| `CLAUDE.md` | The working rules: where work may happen, how code is written, how it is finished |
| `Dockerfile` | Builds the four images: API, worker, gate and website |
| `PLAN.md` | What is built in which phase, and to which numbers |
| `README.md` | How to start Kataar on a laptop, with all commands and addresses |
| `LICENSE` | Who owns the code, and that others may read it and nothing more. Without it the law says nearly the same, but nobody would see it |
| `docker-compose.yml` | The databases and helpers for development. The images for servers have a file of their own |
| `package.json` | The commands for the whole repository, and the two tools that all parts share |
| `pnpm-lock.yaml` | The exact version of every package. Written by pnpm |
| `pnpm-workspace.yaml` | Which folders are packages, and which foreign packages may run a script when installed |
| `tsconfig.base.json` | The TypeScript settings that all parts build on, with every strict check on |

## The documents

Written for those who build Kataar, longer and drier than this guide. `docs/architecture.md` is the first to read.

### `docs/`

| File | What it does |
|---|---|
| `architecture.md` | Where code goes, what may import what, and the diagram of modules that lint compares with the code |
| `product-flows.md` | Every screen for buyers and organizers, step by step |
| `product-proposal.md` | A proposal of 23 December 2026: what to build next and how it should look |

### `docs/benchmarks/`

| File | What it does |
|---|---|
| `phase-1.md` | Speed of holds, and 20,000 buyers for 500 seats |
| `phase-2.md` | Speed of whole checkouts, and the money after 86,958 of them |
| `phase-3.md` | How many people can watch a seat map, and how smoothly it moves |
| `phase-5.5.md` | Cancelling 1,000 orders, making videos, and holds with batches |
| `phase-6.5.md` | Counting the free places of a large event |

### `docs/decisions/`

| File | What it does |
|---|---|
| `phase-0.md` | The base: framework, database, walls between organizations, sign-in, tests, CI |
| `phase-1.md` | Holding seats without selling one twice |
| `phase-2.md` | Payments, ledger, refunds, and what happens when a process dies |
| `phase-3.md` | The website for buyers, tickets, the live map, and the structure of the code |
| `phase-4.md` | The organizers' pages, payouts and webhooks |
| `phase-5.md` | The waiting room, the check for robots, and the parts of the website |
| `phase-5.5.md` | Listing events: Explore, pictures, trust, series, videos, cancelling, batches |
| `phase-6.5.md` | Everyday tools: saving, "tell me", moving an event, the box office |
| `phase-8.md` | Servers: images, settings, scans, hosting, and what is left before the first real sale |

### `docs/listing/`

| File | What it does |
|---|---|
| `content.md` | The words for listing events, proposed for every place on the site |
| `mockup.html` | Nine screens to click through, with invented events |
| `plan.md` | Puts the three plans together, with the owner's answers |
| `pm.md` | The product plan: what people look for and what to build first |
| `ux.md` | How the pages for listing and finding events look and work |
