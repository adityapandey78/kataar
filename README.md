# Kataar

Ticketing SaaS for high-demand on-sales. Organizers sell, buyers get a fair shot, nothing oversells, nothing crashes.
Product and build plan: [PLAN.md](PLAN.md).

New here? [The guide](docs/guide/README.md) explains the whole project in simple words: how it started, how it is built, every feature, every file.
The same as a page: [the owner's artifact](https://claude.ai/artifact/5ujqjYNXHt9kvvS2N7CAM2) (private), or [docs/guide/index.html](docs/guide/index.html), downloaded and opened in a browser.

## Run it locally

Needs Node 24 (`nvm use`), Docker, and pnpm via corepack (`corepack enable pnpm`).

```bash
pnpm install
pnpm dev
```

`pnpm dev` creates `.env` from `.env.example` if it is missing, starts the local stack, runs migrations and starts, in
watch mode, the API on http://localhost:4100, the worker (outbox relay, booking emails, organizers' webhooks, pictures and videos), the gate (waiting rooms) and the storefront on
http://localhost:3100. An organizer's store is at `http://localhost:3100/<organization slug>`.

| Service | Local address |
|---|---|
| Storefront | http://localhost:3100 |
| API | http://localhost:4100 (`/healthz`, `/readyz`) |
| Gate | http://localhost:4200 (`/healthz`, `/readyz`) |
| Postgres 19 | localhost:5442 (app role `kataar_app`, owner role `kataar_owner`) |
| Valkey 9 | localhost:6400 |
| Kafka 4 | localhost:9192 (only the worker connects) |
| Mailpit (all outgoing mail) | http://localhost:8030 |
| SeaweedFS (pictures, videos) | http://localhost:8343 |
| Grafana (traces, logs, metrics) | http://localhost:3300 |

## Where the code is

| Folder | Holds |
|---|---|
| `apps/api/src/modules/<area>` | One business area of the API: `controllers`, `services`, `domain` rules, `dto` |
| `apps/api/src/common` | What every API module shares: database, errors, audit log, mail, constants |
| `apps/api/src/worker` | The second process: outbox relay, booking emails, organizers' webhooks, the check of pictures and the making of videos, and whom to tell that tickets came back |
| `apps/api/src/openapi` | The public API, described |
| `apps/gate` | The waiting room for a sale, a service of its own |
| `apps/web/src/modules/<area>` | One area of the storefront: `pages`, `components`, `helpers`, `hooks`, `services` |
| `apps/web/src/common` | What storefront modules share, in the same folders |
| `apps/web/src/app` | Routes only |
| `packages/shared` | What the API and storefront must agree on: statuses, response types, formats |
| `packages/sdk` | The TypeScript client for organizers' own software |
| `packages/demo` | Answers the website from saved files, so that it can be shown without a server |
| `scripts` | The rules for imports, tables and documents that `pnpm lint` checks |
| `CLAUDE.md`, `.claude` | Working rules, reviewers and automatic checks for Claude Code |

Unit tests sit in a `__test__` folder beside the code. The full layout, what may import what, and why:
[docs/architecture.md](docs/architecture.md).

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Stack up, migrate, then API, worker, gate and storefront in watch mode |
| `pnpm demo` | `pnpm dev` plus filled stores, more than 500 events all over India, a test payment window, and buyers who keep buying. http://localhost:3100 logs you in as a buyer or an organizer. The first start takes a minute or two longer. Stop `pnpm dev` first |
| `pnpm --filter @kataar/web build:demo`, then `start:demo` | The website without any server, on http://localhost:3400: saved files answer it ([design](docs/decisions/phase-8.md)). `test:demo` clicks through it |
| `pnpm operator` | What Kataar decides: which organizers Explore shows, which events it does not, what stands on "Picked by Kataar", whose sales are stopped, which poster, picture of somebody on stage, video or greeting is taken down, and the answers to reports. `pnpm operator list` shows who waits, open reports, and what is picked with its last change. `pnpm operator numbers` says how many tickets began on Explore, and what people looked for and did not find. Without words it lists its commands. Needs `pnpm build` |
| `pnpm stack:up` / `pnpm stack:down` | Start or stop the local stack |
| `pnpm typecheck` | TypeScript 7 type check |
| `pnpm format` | Prettier over the whole repository |
| `pnpm lint` | Prettier, oxlint, the [import rules](docs/architecture.md#import-rules), and whether the documents match the code |
| `pnpm test` | Tests of those rules, unit and property tests, then integration and e2e tests against real Postgres, Valkey and Kafka containers |
| `pnpm test:e2e` | Builds, then buys tickets in Chrome as a phone and a desktop against a throwaway stack (own ports, fake payment provider) |
| `pnpm --filter @kataar/web test:speed` | Frame rate of the 50,000-seat map; needs a real graphics card and a build ([results](docs/benchmarks/phase-3.md)) |
| `pnpm images:try` | Builds the container images, runs them together as production does, and stops them ([design](docs/decisions/phase-8.md)) |
| `pnpm load:contention` / `pnpm load:throughput` | k6 load tests against a running API ([results](docs/benchmarks/phase-1.md)). `BATCH=500` sells the first 500 tickets cheaper ([results](docs/benchmarks/phase-5.5.md)) |
| `node load/viewers.mjs` | Live seat map viewers against a running API ([results](docs/benchmarks/phase-3.md)) |
| `pnpm load:checkout` | k6 checkout load test against a running API and the fake payment provider ([results](docs/benchmarks/phase-2.md)) |
| `pnpm --filter @kataar/api db:generate --name <change>` | Create a migration from schema changes |
| `pnpm --filter @kataar/api db:migrate` | Apply migrations (as `kataar_owner`). When a table is busy it stops after 2 seconds with "lock timeout" and changes nothing: run it again |
| `pnpm --filter @kataar/api auth:schema` | Regenerate the auth tables after changing auth plugins |

## Show it without a server

The demo needs one free project at [Vercel](https://vercel.com/new) and nothing else:

1. Import this repository, and choose `apps/web` as the root directory. The build command and the Node version come from the repository.
2. Add the environment variable `ENABLE_EXPERIMENTAL_COREPACK` with the value `1`, so that Vercel takes the pnpm version of `package.json`.
3. Deploy. `/demo/buyer` and `/demo/organizer` are the two doors to link to.

## How tenancy works

Every tenant table has a Postgres row-level security policy keyed on `app.org_id`. The API connects as `kataar_app`,
which cannot bypass those policies, and runs tenant queries through `TenantDb.withTenant(orgId, ...)`, which sets
`app.org_id` for that transaction only. A query that forgets the tenant sees no rows instead of every org's rows.

## API

| Route | Auth | Purpose |
|---|---|---|
| `/v1/auth/*` | public / session | Sign-in with an emailed code (which creates the account), password or passkey; password reset, organizations, invitations, members. Only the routes in `open-routes.ts` exist |
| `GET /v1/account`, `PUT /v1/account/preferences` | session | Who is signed in, their organizations and what they may do; how they want the app to look |
| `GET /v1/account/wishes`, `GET /v1/account/wishes/events` | session | What a person has saved and which sold out events they wait for: the ids, and the cards of those that are not over |
| `PUT`, `DELETE /v1/account/saved/:eventId` | session | Save an event, or take it off the list |
| `PUT`, `DELETE /v1/account/waits/:eventId` | session | Hear by mail when places of a sold out event come back, or stop it |
| `POST /v1/account/waits/stop` | public, with the `code` from the mail | Stop it without signing in |
| `GET /v1/account/tickets` | session | A person's tickets, held seats and refunds in every store |
| `GET /v1/events`, `GET /v1/events/:id/sales`, `GET /v1/events/:id/dates` | session or API key | How events sell, in all, by section and by date. `?group=series` makes one row of an event's dates. Money only with `order.read` |
| `GET /v1/events/names` | session or API key | Only the names, to choose one |
| `GET /v1/orders`, `GET /v1/orders/:id`, `GET /v1/money` | session or API key (`order.read`) | Orders with buyer, tickets and refunds, `?from=&to=` for a period; what was sold, taken and is owed |
| `GET /v1/team` | session (`team.manage`) | Members and open invitations |
| `GET /v1/discover` | public | Events on sale in every store: search, category, type, city, dates, price, language, indoors or outdoors, for children, how hard, what Kataar has picked, sort, and whether places are left |
| `GET /v1/me` | session or API key | The caller and their organization |
| `GET/POST /v1/api-keys`, `DELETE /v1/api-keys/:id` | session (`api_key.manage`) | Org API keys (`Authorization: Bearer kt_...`) |
| `GET /v1/audit-events` | session (`audit.read`) | Who did what in the organization, `?from=&to=` for a period |
| `GET /v1/venues`, `POST /v1/venues`, `GET /v1/venues/:id`, `PUT /v1/venues/:id/map` | session or API key (`catalog.write` to create or change) | Venues: reserved sections (rows of seats) and general admission sections, with an optional `stage` and a `placement` per section for the map. Only the map can be changed later, also while events there are on sale |
| `POST /v1/events`, `GET/PUT /v1/events/:id`, `POST /v1/events/:id/publish` | session or API key (`catalog.write` to create, change or publish) | Events at a venue with ticket types; `PUT` replaces a draft; publishing stocks the seats and puts the event on sale. Send the `version` you saw with a change or on publishing, and it is refused (409 `event.changed`) if someone changed the event since |
| `DELETE /v1/events/:id` | session or API key (`catalog.write`) | Deletes a draft. What has ever been on sale stays (409 `event.was_on_sale`) |
| `PUT /v1/events/:id/date` | session (`catalog.write` and `order.refund`) | Moves an event that is on sale to another day or time, three times a day at most, and to an earlier time only 24 hours ahead. Everybody with a ticket gets one mail, and may give it back for the full price |
| `POST /v1/events/:id/dates`, and `?dates=coming` on every change below | session or API key (`catalog.write`) | One event on many dates: `moreDates` when it is created, or more of them later, as drafts. With `?dates=coming` a change, putting on sale and closing are for all dates to come. `passFor` makes a season pass, whose places and those of a date together are at most what a section holds |
| `PUT /v1/events/:id/description`, `PUT /v1/events/:id/type` | session or API key (`catalog.write`) | What buyers read about an event, and what it is (a `type`, or a `suggestedType` of your own when none fits). At any time, also while it is on sale |
| `PUT /v1/events/:id/visit` | session or API key (`catalog.write`) | What somebody has to know who takes part or drops in: how hard, what is included, what to bring, bad weather, opening hours, indoors or outdoors, for children. At any time, also while it is on sale |
| `PUT /v1/events/:id/explore` | session or API key (`catalog.write`) | Whether Explore may show an event. Whether it does: `explore` in the event |
| `PUT /v1/events/:id/opening` | session or API key (`catalog.write`) | Moves the opening of sales, or opens them now, and switches the waiting room, as long as sales have not opened |
| `POST /v1/events/:id/cancel` | session (`catalog.write` and `order.refund`), no API key | Calls an event off for good: sales and tickets end at once, and every order is refunded in full in the background (202). Of a series only this date, and the last one only after the season pass |
| `GET /v1/events/:id/cancellation` | session or API key (`order.read`) | Whom cancelling reaches, how far the refunds are, and which orders were paid outside Kataar |
| `POST /v1/events/:id/refunds/retry` | session or API key (`order.refund`) | Tries every refund of an event that the payment provider refused again, in the background (202) |
| `GET /v1/events/:id/room` | session or API key | The waiting room in numbers: who joined, who waits, who was let in, who is choosing |
| `GET /v1/events/:id/fairness` | session or API key | How fair the sale was: tickets for each buyer, the check for robots, waiting times. Counts, no names |
| `GET /v1/events/:id/availability`, `GET /v1/events/:id/seats?sectionId=` | session or API key | Places left per section, and the seat map of one section |
| `POST /v1/events/:id/holds` | session or API key (`sale.operate`) | Hold seats and general admission places for the event's hold time, all or nothing |
| `POST /v1/holds/:id/confirm`, `DELETE /v1/holds/:id` | session or API key (`sale.operate`) | Turn a hold into a booking sold outside Kataar's payments (box office, complimentary), if wanted with `paidBy` (`cash`, `upi`, `card`, `free`), `buyerName` and `buyerEmail`, or release it; refused while a checkout's payment is open. Confirmed again, it sells nothing and answers the booking as it was made |
| `POST /v1/holds/:id/checkout` | session or API key (`sale.operate`) | Open the buyer's payment at Razorpay or Stripe for the hold's total and booking fee; answers with what the provider's checkout script needs (201, or 200 with the checkout already open) |
| `POST /v1/orders/:id/cancel` | session or API key (`sale.operate`, for a buyer's free order `order.refund`) | Take back an order that was not paid through Kataar: its places go back on sale, and its money is given back by hand |
| `GET /v1/checkouts/:id` | session or API key (`order.read`) | A checkout's status (`expired` once its hold ran out unpaid), booking and refunds |
| `POST /v1/checkouts/:id/refund` | session or API key (`order.refund`) | Refund a sold booking in full: seats go back on sale now, the money goes back through the provider (202) |
| `GET /v1/store/:store`, `GET /v1/store/:store/events/:id`, `GET /v1/store/:store/series/:id` | public | An organizer's store (by slug): upcoming events, one event with sections and prices, and the dates of one that has several |
| `POST /v1/store/:store/events/:id/holds`, `GET/DELETE /v1/store/:store/holds/:id` | signed-in buyer | Hold tickets (one live hold per event), read or release your own hold. For an event with a waiting room, with the gate's admission in `x-kataar-admission`. Where the check for robots is on, it answers `shield.check_required` first, and takes the solved one in `x-kataar-check` |
| `POST /v1/store/:store/events/:id/reports` | public | Tells Kataar that something is wrong with an event. Five an hour from one address |
| `POST /v1/store/:store/events/:id/room-pass` | signed-in buyer | What the gate wants to see before it lets a buyer join the event's waiting room. Asks for the same check |
| `GET /v1/store/:store/events/:id/live` | public | Seat availability as server-sent events: a snapshot, then changes twice a second |
| `GET /v1/store/:store/events/:id/seatmap`, `GET /v1/store/:store/events/:id/sections/:id/seats` | public | The seat map, and one section's seat ids |
| `POST /v1/store/:store/holds/:id/claim` | signed-in buyer | Take free tickets without a payment |
| `POST /v1/store/:store/bookings/:id/return` | signed-in buyer | Give an order back for the full price, for 7 days after its event was moved, or until it starts |
| `POST /v1/store/:store/holds/:id/checkout`, `GET /v1/store/:store/checkouts/:id` | signed-in buyer | Pay for your hold |
| `GET /v1/store/:store/tickets`, `GET /v1/store/:store/tickets/:id/codes` | signed-in buyer | Your tickets, and the next five minutes of entry codes for one |
| `GET /v1/reports/sales`, `GET /v1/reports/orders.csv` | session or API key (`order.read`) | Sales by day and event for up to a year, and every order of that time as a file |
| `GET /v1/reports/till?day&eventId` | session or API key (`order.read`) | What the box office took on one day in India, by the way it was paid |
| `GET /v1/payouts` | session or API key (`payout.read`) | What was paid to the organizer's bank, and what comes next |
| `POST /v1/payout-account`, `PUT /v1/payout-account/bank` | session (`payout_account.manage`) | Where the money goes |
| `GET/POST /v1/webhooks`, `GET/PATCH/DELETE /v1/webhooks/:id`, and under it `/test`, `/deliveries`, `/deliveries/:id/resend` | session (`webhook.manage`) | Addresses that hear about bookings, and every message sent to them |
| `GET /v1/openapi.json` | public | What an API key can do, in OpenAPI 3.1. The page at `/docs` and `packages/sdk` are made from it |
| `POST /v1/webhooks/:provider` | provider signature | Razorpay and Stripe webhooks: settle payments into bookings and ledger entries, refund payments that cannot become bookings |

The gate has three more, on its own address:

| Route | Auth | Purpose |
|---|---|---|
| `POST /rooms/:eventId/places` | a pass | The buyer's number in the queue, the same one however often it is asked for until their turn is over |
| `GET /rooms/:eventId` | public | How far the queue is. The same answer for everyone, so a CDN can keep it for a second |
| `POST /rooms/:eventId/admissions` | a place | The admission to hold seats with, once the number is called |

A name in brackets is a permission; `packages/shared/src/constants/access.ts` says which roles have it.

Everyone signs in with an emailed code first: `POST /v1/auth/email-otp/send-verification-otp` (`type: "sign-in"`), then
`POST /v1/auth/sign-in/email-otp`. Once signed in they can add a passkey and skip the code next time.

Payments are off until a provider has credentials: set the `RAZORPAY_*` or `STRIPE_*` test-mode keys in `.env`
(see `.env.example`). A provider without them refuses checkouts and answers 404 on its webhook. Money is recorded in
a double-entry ledger; decisions and reasons are in [docs/decisions](docs/decisions).

The check for robots is off until `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are set. `pnpm demo` and the browser tests run it against a
local stand-in for Cloudflare.

Pictures are off until the `MEDIA_*` settings of `.env.example` are in `.env`, and then every poster is a drawn one. In production the storage is
Cloudflare R2, or anything else that speaks S3, with two buckets. `uploads` is private, lets `WEB_URL` send files with `PUT` (a CORS rule), and deletes what is older than two
days (a lifecycle rule). `media` is public, on a domain of its own without cookies, which is `MEDIA_PUBLIC_URL`.

Videos use the same storage, and need `ffmpeg` and `ffprobe` (tried with 6.0; it needs `libx264` and `zscale`, which the usual packages have) where the worker runs. In development they come with `pnpm install`. The worker's image has them. Elsewhere set `FFMPEG_PATH` and
`FFPROBE_PATH` if they are not in `PATH`. The worker needs about 1 GB of memory and 500 MB of disk for one video. Without them videos are switched off, and everything else works.

Explore shows an organizer's events only after somebody at Kataar has said yes once: `pnpm operator approve <store>`, for each organizer who is there already as well. They have to have filled in
"Who sells" in their settings. `SUPPORT_EMAIL` is where organizers to check, reports and answers arrive. In production there has to be one, and somebody who reads it.

Mutating requests accept an `Idempotency-Key` header: a retry with the same key and body returns the stored response
instead of running twice.

## Licence

All rights reserved. The code is public so that people can read it, and it is not open source: nobody may copy, change, distribute or use it without written permission.
The words that count are in [LICENSE](LICENSE).
