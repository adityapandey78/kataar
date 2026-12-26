# File map: the platform of the API

The API is the program that every client talks to: the website, the gate and an organizer's own software. This map covers the part that all business areas stand on: how it starts, its settings, the shared code in `apps/api/src/common/`, its public description, and the modules for sign-in, accounts, the activity log and health.

Why it is built this way is told in [Accounts and organizations](../features/01-accounts-and-organizations.md).

**How to read it:** one table for each folder. Tests stand in `__test__` folders beside the file they are about, and are not listed.

## The API's own folder

These files say how the API is built, tested and connected to its database. Open `apps/api/package.json` first: its scripts are the commands you use.

### `apps/api/`

| File | What it does |
|---|---|
| `.swcrc` | Settings of SWC, the tool that turns TypeScript into JavaScript. Keeps the type information that NestJS needs to hand out services |
| `better-auth.config.ts` | Only for `pnpm auth:schema`: gives the auth library's command enough of our setup to generate its tables. Never runs in the API |
| `drizzle.config.ts` | Tells Drizzle's command where our tables are described and where to put new migrations |
| `package.json` | The scripts of the API and the exact versions of its packages |
| `tsconfig.json` | TypeScript settings, with the short import paths `@/` (code) and `@test/` (tests) |
| `vitest.config.ts` | Splits the tests: quick unit tests, integration tests with real containers, and three groups that must run alone |

### `apps/api/scripts/`

| File | What it does |
|---|---|
| `auth-schema-timestamptz.mjs` | Corrects the generated auth tables, so that every time is stored with its time zone. Runs as part of `pnpm auth:schema` |
| `migrate.ts` | Brings the database up to date as its owner: our tables, then those of the workflow engine. Gives up when a table is busy for 2 seconds |

### `apps/api/src/`

| File | What it does |
|---|---|
| `app.module.ts` | Puts all modules together, and adds the two filters that turn errors into answers |
| `app.setup.ts` | Everything around the routes: Fastify, trusted proxies, headers, limits, CORS and checks of input. The tests use it too, so they meet the same rules |
| `instrumentation.ts` | Starts tracing (OpenTelemetry) before anything else is loaded. Leaves out addresses that are a secret themselves |
| `main.ts` | Starts the API and listens for requests |
| `worker.ts` | Starts the worker, the second process. It does the background work and answers no requests |

### `apps/api/src/config/`

| File | What it does |
|---|---|
| `config.module.ts` | Gives the checked settings to every class that asks for `ENV` |
| `env.ts` | Checks every setting once at the start and names all that are wrong. In production it also refuses the example keys |

## Shared code: `common`

What several modules need, and what knows none of them. Open `apps/api/src/common/db/tenant-db.service.ts` first, because nearly every service goes through it. Then `apps/api/src/common/types/principal.ts`.

### `apps/api/src/common/audit/`

| File | What it does |
|---|---|
| `audit-actor.ts` | Turns the caller of a request into the "who" of an audit row |
| `audit.module.ts` | Makes the audit service available everywhere |
| `audit.service.ts` | Writes who did what, in the transaction of the change itself. Reading the log is the module `audit` further down |

### `apps/api/src/common/cache/`

| File | What it does |
|---|---|
| `in-flight-loads.ts` | When many people ask for the same thing at the same moment, they share one query. Keeps nothing afterwards |
| `valkey.module.ts` | Opens the one connection to Valkey, and offers a counter that forgets itself after a while |

### `apps/api/src/common/clock/`

| File | What it does |
|---|---|
| `clock.ts` | Gives "now" to all code, so a test can move the time instead of waiting |

### `apps/api/src/common/constants/`

| File | What it does |
|---|---|
| `environment.ts` | The words development, test and production |
| `idempotency.ts` | The states of a stored request, and the answers when a key comes a second time |
| `inventory.ts` | The states of a seat |
| `ledger.ts` | The accounts and kinds of entry in the money journal, and the highest fee we may take |
| `mails.ts` | The kinds of mail that wait in the queue, and which of them go to ticket holders |
| `media.ts` | Limits for pictures and videos: size, number for each organization, how long an unused file stays |
| `payments.ts` | What a payment provider can report to us |
| `people.ts` | The two kinds of people at an event: performer and sponsor |
| `principal.ts` | The three kinds of caller: user, API key, buyer |
| `trust.ts` | The states of Kataar's check of an organizer, and the answers to a report about an event |

### `apps/api/src/common/db/`

| File | What it does |
|---|---|
| `booking-payment.ts` | Finds the one payment that became the booking, when an order had several tries |
| `buyer-identity.ts` | Finds the address to write to: the buyer's account, or the one given at the box office |
| `coordinates.ts` | Keeps a point on the map in two columns, and reads it back |
| `db.module.ts` | Opens three pools of connections: 20 for selling, 4 for browsing, 4 for reports. A crowd in one cannot stop another |
| `db.ts` | The names under which a class asks for those pools, and a helper for queries that must give one row |
| `event-moves.ts` | When an event was moved: which date a buyer paid for, and the latest end it ever had |
| `event-people.ts` | Reads the performers and sponsors of events, with their pictures |
| `event-times.ts` | The time rules of an event in SQL: its end, when sales open and close, what the public sees as its status |
| `events-of-series.ts` | Finds the other dates and passes of a series, and locks the passes when a date changes |
| `explore-state.ts` | Says whether an event may stand on Explore, and if not, why |
| `first-or-not-found.ts` | Gives the first row, or answers 404. The same answer for "does not exist" and "not yours" |
| `free-places.ts` | Counts which places are taken and how many are free |
| `greeting-of-person.ts` | Finds the greeting videos that belong to an event and its performers, also those for a whole series |
| `hold-size.ts` | Counts the tickets in a hold, and says whether it still counts or is sold |
| `lock-timeout.ts` | Lets a transaction wait at most 2 seconds for a lock |
| `lock-until-commit.ts` | Lets only one transaction at a time work on one id, when there is no row to lock |
| `on-sale-now.ts` | Finds the cheapest price right now, and when the next batch of tickets opens |
| `reference.ts` | Makes the short order number that people can read out, from the id of the hold |
| `sum-where.ts` | Adds up a column for the rows that meet a condition |
| `tenant-db.service.ts` | The only door to the tables of organizations: tells Postgres for whom a transaction works, so RLS can protect the rows |
| `to-page.ts` | Cuts a list into one page and says where the next begins |

### `apps/api/src/common/db/schema/`

The tables, described in TypeScript. Migrations are made from these files.

| File | What it does |
|---|---|
| `audit.ts` | The table of who did what. Rows can only be added |
| `auth.ts` | People, sessions, organizations, members, invitations, passkeys and API keys. Generated by the auth library, without RLS |
| `catalog.ts` | Venues with gates, sections and seats; events with ticket types, batches, performers and sponsors |
| `checkout.ts` | Checkouts and refunds, and which organization a payment id belongs to |
| `greetings.ts` | Greeting videos from performers, and the link each is asked with |
| `idempotency.ts` | Stored answers, so that a repeated request does not run twice |
| `index.ts` | Lets other files import all tables from one place |
| `inventory.ts` | What can be sold and who has it: seats of an event, standing places, holds and bookings |
| `ledger.ts` | The money journal. Rows can only be added |
| `mail.ts` | Mails that wait for the worker. Holds ids and no addresses |
| `media.ts` | Files that organizers sent, and those that wait to be checked |
| `organizer-profile.ts` | The seller's legal name, address and tax number, which buyers may read |
| `outbox.ts` | Events that wait to go to Kafka, and events that were already handled |
| `payouts.ts` | The bank account of an organizer, the payouts, and what each is made of |
| `preferences.ts` | How a person wants to see dates and colours |
| `rls.ts` | All rules on who may see which row, and the column `org_id` that every organization's table begins with |
| `searches.ts` | Counts what people search for on each day, without who searched |
| `tickets.ts` | Tickets, with their owner and their state at the gate |
| `trust.ts` | Kataar's checks of organizers, and people's reports about events |
| `webhooks.ts` | Addresses where organizers want news, each message to them, and what still has to be sent |
| `wishes.ts` | Saved events and "tell me if tickets come back". These rows belong to a person, not to an organization |

### `apps/api/src/common/dto/`

A DTO describes the input of a route and checks it.

| File | What it does |
|---|---|
| `page.dto.ts` | How many rows a list gives and where it goes on |
| `period-page.dto.ts` | The same, with a first and a last moment |

### `apps/api/src/common/errors/`

| File | What it does |
|---|---|
| `describe-error.ts` | Writes an error for the log without the values of the query, because they may be personal |
| `domain-error.filter.ts` | Turns our own errors into the right HTTP answer, such as 409 for a seat that is taken |
| `domain-error.ts` | Our own errors, so that business rules need not know HTTP |
| `failed-query.filter.ts` | Answers 500 when the database refuses a query, and keeps the query's values out of the log |

### `apps/api/src/common/events/`

| File | What it does |
|---|---|
| `domain-events.ts` | The list of things that other systems can hear about, such as "booking confirmed", and what each message holds |
| `record-event.ts` | Puts such a message into the outbox, in the transaction of the change |

### `apps/api/src/common/helpers/`

| File | What it does |
|---|---|
| `dates.ts` | Small helpers for days: compare, move, and write as "15 January" |

### `apps/api/src/common/http/`

| File | What it does |
|---|---|
| `http-protections.ts` | Security headers, and a limit of requests for each client address |
| `rate-limit.ts` | Counts requests in Valkey for all processes together. Lets everybody through when Valkey is down |
| `secret-paths.ts` | Knows the addresses that work like a password, so that logs and traces leave them out |
| `uuid.pipe.ts` | Refuses an id in an address that is not a UUID, before the database sees it |

### `apps/api/src/common/idempotency/`

| File | What it does |
|---|---|
| `idempotency-exempt.decorator.ts` | Marks a route whose answer must not be stored, for example because it holds a secret |
| `idempotency.interceptor.ts` | Stands in front of every change with an `Idempotency-Key`: lets it run, or gives the stored answer |
| `idempotency.module.ts` | Switches this on for the whole API |
| `idempotency.service.ts` | The table work behind it: decides which of two equal requests runs, and keeps the answer |

### `apps/api/src/common/mail/`

| File | What it does |
|---|---|
| `mail.module.ts` | Makes the mail service available everywhere |
| `mail.service.ts` | Sends one mail right away. Leaves the address out when it fails and is logged |
| `on-one-line.ts` | Makes text from strangers safe for a subject or a terminal: no line breaks, no control characters |
| `queue-mail.ts` | Puts a mail into the queue in the same transaction as the change. The worker sends it later |

### `apps/api/src/common/storage/`

| File | What it does |
|---|---|
| `media-storage.ts` | Talks to the file storage (S3 style): gives out upload addresses, reads, publishes and deletes files |
| `picture-files.ts` | In which sizes a picture is published, and under which names |
| `read-up-to.ts` | Reads an answer from outside, and stops when it is larger than allowed |
| `storage.module.ts` | Makes the storage available everywhere |

### `apps/api/src/common/types/`

| File | What it does |
|---|---|
| `audit.ts` | What one audit row is made of |
| `clock.ts` | What a clock must be able to do |
| `db.ts` | The types for the database and for a transaction (`Tx`) |
| `http.ts` | What describes a limit for requests |
| `idempotency.ts` | The answers to "may this request run?" |
| `mail.ts` | A mail that is sent now, and a mail that goes into the queue |
| `principal.ts` | Who makes a request: a team member, an API key or a buyer. Nearly every service takes it |
| `storage.ts` | What a connection to the file storage holds |
| `webhooks.ts` | A message to an organizer's software before it is saved |
| `workflows.ts` | The timetable entry of a workflow |

### `apps/api/src/common/validation/`

| File | What it does |
|---|---|
| `is-moment.ts` | Accepts a date and time only when both JavaScript and Postgres can read it |
| `refuse-nul.pipe.ts` | Refuses text with a NUL character, which Postgres cannot store |
| `trim.ts` | Cuts spaces at both ends before the input is checked |

### `apps/api/src/common/webhooks/`

Webhooks are messages that we send to an organizer's own software.

| File | What it does |
|---|---|
| `public-address.ts` | Refuses addresses inside our own network, so nobody can use our worker to look around there |
| `queue-delivery.ts` | Saves a message and puts it into the queue, once for each event |
| `signature.ts` | Signs a message, so the receiver can check that it is from us |
| `user-agent.ts` | The name we send with a message. Tracing uses it to leave these calls out |

### `apps/api/src/common/workflows/`

A workflow is work in steps that goes on after a crash. The engine is DBOS.

| File | What it does |
|---|---|
| `until-done.ts` | Repeats a step until it works: a few quick tries, then one every 15 minutes |
| `workflows.module.ts` | Starts the engine when all modules are ready, sets the timetable, and stops it at the end |

## The public description: `openapi`

Makes the document from which our SDK is generated. It is read from the real controllers, so an address cannot be wrong in it. Open `apps/api/src/openapi/routes.ts` first: one entry for each public route.

### `apps/api/src/openapi/`

| File | What it does |
|---|---|
| `document.ts` | Builds the whole OpenAPI document from the list of routes and the controllers |
| `openapi.controller.ts` | Gives it to everybody at `GET /v1/openapi.json` |
| `routes.ts` | The list of public routes, each with name, summary, input and answer. A test fails when one is forgotten |
| `schema.ts` | Small building blocks, such as "text", "money" and "list of", that know their TypeScript type |
| `schemas.ts` | The real inputs and answers of the API, built from those blocks |
| `visit.ts` | The same for the practical details of an event: what to bring, how hard, bad weather |

### `apps/api/src/openapi/types/`

| File | What it does |
|---|---|
| `openapi.ts` | Types that make the typecheck fail when a description and the code do not match |

## Module `auth`

Finds out who is asking and what they may do. The sign-in itself comes from the library Better Auth, and this module sets it up and guards it. Open `apps/api/src/modules/auth/guards/principal.guard.ts` first.

### `apps/api/src/modules/auth/`

| File | What it does |
|---|---|
| `auth.module.ts` | Builds the auth library and puts its routes at `/v1/auth/*`. Without Valkey it answers 503 for all but "who am I" |

### `apps/api/src/modules/auth/controllers/`

| File | What it does |
|---|---|
| `api-keys.controller.ts` | Routes to list, make and revoke API keys |
| `me.controller.ts` | `GET /v1/me`: tells callers who the API thinks they are. Good for testing a new key |

### `apps/api/src/modules/auth/decorators/`

| File | What it does |
|---|---|
| `current-principal.decorator.ts` | Hands the caller to a controller, after `PrincipalGuard` has found them |
| `current-session.decorator.ts` | Hands the signed-in person to a controller, after `SessionGuard`. For routes without an organization |

### `apps/api/src/modules/auth/dto/`

| File | What it does |
|---|---|
| `create-api-key.dto.ts` | Checks the name of a new API key |

### `apps/api/src/modules/auth/guards/`

| File | What it does |
|---|---|
| `principal.guard.ts` | Turns a cookie or an API key into a `Principal`, and reads the person's role anew each time. Also limits each key |
| `session.guard.ts` | Asks only for a signed-in person. For pages about themselves, such as their account |

### `apps/api/src/modules/auth/helpers/`

| File | What it does |
|---|---|
| `fastify-bridge.ts` | Translates between Fastify and the web standard that the library speaks. Sets the true client address |
| `mails.ts` | The texts of the mails for sign-in, passwords and invitations |
| `open-routes.ts` | The list of library routes that are open. All others answer 404 |
| `permissions.ts` | `assertCan`: may this caller do this? Also says what API keys may never do |

### `apps/api/src/modules/auth/services/`

| File | What it does |
|---|---|
| `api-key-verifier.ts` | Finds out whose API key this is. Remembers the answer for 10 seconds, so a busy till does not ask the database each time |
| `api-keys.service.ts` | Makes, lists and revokes keys, and records it. The checking of keys is in the file above |
| `auth-hooks.ts` | Our rules before and after each library route: closed routes, limits for mails, audit rows |
| `auth.ts` | All settings of the auth library: codes, passwords, passkeys, sessions, limits |
| `organization-plugin.ts` | The settings for organizations: roles, invitations, the store's address, and what goes into the audit log |

### `apps/api/src/modules/auth/types/`

| File | What it does |
|---|---|
| `services.ts` | Types for this module, such as what we know about a checked key |

## Module `account`

Reads what a person sees about themselves and their team. Changes to people and teams go through the auth library, so there is little writing here. Open `apps/api/src/modules/account/services/account.service.ts` first.

### `apps/api/src/modules/account/`

| File | What it does |
|---|---|
| `account.module.ts` | Puts the module together |

### `apps/api/src/modules/account/controllers/`

| File | What it does |
|---|---|
| `account.controller.ts` | Routes for one person: their account, their tickets in all stores, their preferences |
| `organizer-profile.controller.ts` | Routes to read and save the seller's legal details |
| `team.controller.ts` | `GET /v1/team`: members and open invitations |

### `apps/api/src/modules/account/dto/`

| File | What it does |
|---|---|
| `organizer-profile.dto.ts` | Checks the legal name, address and tax number |
| `preferences.dto.ts` | Checks the theme, the clock (12 or 24 hours) and the time zone |

### `apps/api/src/modules/account/services/`

| File | What it does |
|---|---|
| `account.service.ts` | Tells a person who they are, in which organizations, and what they may do there. The dashboard starts with it |
| `my-tickets.service.ts` | Finds a buyer's orders in all stores: first which stores, then one store after the other |
| `organizer-profile.service.ts` | Reads and saves the seller's legal details, with an audit row |
| `team.service.ts` | Lists the members and open invitations of one organization |

## Module `audit`

Shows an organizer who did what. It only reads. The writing is in `apps/api/src/common/audit/audit.service.ts`. Open `apps/api/src/modules/audit/services/audit-log.service.ts` first.

### `apps/api/src/modules/audit/`

| File | What it does |
|---|---|
| `audit-log.module.ts` | Puts the module together |

### `apps/api/src/modules/audit/controllers/`

| File | What it does |
|---|---|
| `audit.controller.ts` | `GET /v1/audit-events`, for owners and admins |

### `apps/api/src/modules/audit/dto/`

| File | What it does |
|---|---|
| `audit-query.dto.ts` | Checks the filters: period, person and kind of action |

### `apps/api/src/modules/audit/services/`

| File | What it does |
|---|---|
| `audit-log.service.ts` | Reads the log page by page and adds the names of people and keys |

### `apps/api/src/modules/audit/types/`

| File | What it does |
|---|---|
| `services.ts` | Types for this module |

## Module `health`

Two addresses for the machines that watch the API. Open the controller, it is the whole module.

### `apps/api/src/modules/health/`

| File | What it does |
|---|---|
| `health.module.ts` | Puts the module together |

### `apps/api/src/modules/health/controllers/`

| File | What it does |
|---|---|
| `health.controller.ts` | `/healthz` says that the process runs. `/readyz` says 503 when Postgres does not answer, and tells whether Valkey does |
