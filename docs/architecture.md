# Code structure

Two apps split by business area, a small service for the waiting room, one package for what they must agree on, and one that answers the website when it is shown without a server. `pnpm lint` checks the rules below,
so CI refuses a change that breaks them.

## API (`apps/api/src`)

```
main.ts, worker.ts     the two processes that always run
operator.ts            commands for whoever works at Kataar, `pnpm operator`: runs one and ends
app.module.ts          puts the modules together
config/                the environment, validated once at start
common/                shared by every module; knows none of them
  audit/ cache/ clock/ db/ dto/ errors/ events/ http/ idempotency/ mail/ storage/ validation/ webhooks/ workflows/
  helpers/             dates, which rules use as well
  constants/           lists that tables and business rules both use, and clients do not (seat statuses, ledger accounts)
  types/
modules/<area>/        account, audit, auth, catalog, checkout, discover, greetings, health, inventory, ledger, media, payments, payouts, realtime, rooms, sales, shield, store, tickets, trust, webhooks, wishes
  <area>.module.ts
  controllers/         HTTP: reads the request, calls a service
  services/            use cases and their transactions. One that several classes run a step of is a function that takes the transaction (`placeHold`)
  repositories/        what runs a query and decides nothing: shared by several services, or long enough to hide what a service does
  domain/              business rules as plain functions: no framework, database or network
  helpers/             the small parts the others are put together from, such as conditions and columns of a query. They run none themselves
  dto/ guards/ decorators/ providers/
  constants/           the fixed words and numbers of this area
  types/               its types, in one file for each folder that uses them
openapi/               the public API described in types the compiler checks against the controllers
worker/                outbox relay, emails, webhooks to organizers, the check of pictures, the making of videos and places that came back, the second process
operator/              what those commands do, with the services of the modules
```

A module has only the folders it needs. Tests of one file sit in a `__test__` folder beside it; tests that need a real
database are in `apps/api/test`.

## Storefront (`apps/web/src`)

```
proxy.ts               the many addresses of Explore, all shown by one page
app/                   routes only: read the address, fetch, render a module's page
common/                shared by several modules
  components/          the shell, posters, tickets, rows and buttons both sides are built from
    controls.tsx       lists, calendars, menus and explanations: import them from here
    aria/              what they are made of. The only place that may import React Aria
  constants/ helpers/ hooks/ services/ types/
modules/<area>/        landing, explore, store, event, greeting, checkout, tickets, auth, dashboard, shows, orders, money, team, settings, docs, demo (its popup and strip)
  pages/               one per route, and reads like a list of its parts: which data, which parts, where to go next
  components/          what it looks like. Only a panel that stands for itself loads what nobody else on the page shows
  helpers/             plain functions
  hooks/               one job each, named after it: load, hold, pay, wait, count down (`use-hold-tickets`, `use-room-polling`)
  services/            calls to the API, to Razorpay and to Cloudflare
  constants/           the fixed words and numbers of this area
  types/               its types, in one file for each folder that uses them
```

What a page asks for in the browser goes through `useApiQuery`, and a list with a cursor through `useApiList` and `LongList`. Both take a **question**: its key and its request, side by side in a `services` file
(`common/services` when two modules ask it). So two pages that ask the same share one answer, and nobody writes a key twice. Inside the dashboard the hooks put the person and the organization in front of
every key; what belongs to a buyer begins with `{ person: email }`; what everybody may read begins with a word. TanStack Query keeps the answers in the memory of the tab and nowhere else, and only
`use-api-query.ts`, `use-api-list.ts` and `query-provider.tsx` may import it (`.oxlintrc.json`). The rules behind it are in `docs/decisions/phase-5.5.md`, D7.

A `services` file calls the API with `api.get`, `api.post`, `api.put`, `api.patch` and `api.delete` from `common/services/api.ts`, which is axios with our rules in one place. A call gives the answer itself, or
throws an `ApiError` (the API said no, with its `code`) or a `NetworkError` (no answer came). Every failure is written to the console once, by `logFailure` (`docs/decisions/phase-5.5.md`, D28).

A change goes through `useAction`, which afterwards forgets every remembered answer that belongs to somebody and is not on screen; "Undo" in a toast does the same. What is on screen is asked for again with
`reload`. An answer that is copied into a form is asked for with `skipCache`, so it never comes out of memory. When the API answers that somebody is signed out or may not see something, `query-provider.tsx` forgets
everything of theirs and the page asks again who they are. The live seats, the waiting room and the checkout's own questions about a payment keep their own connections.

What the site says after an operation is a function in the module's `helpers/<module>-messages.ts`, given to `useAction` or `ConfirmButton`. A page never makes a toast's
words itself. `common/helpers/announce-result.ts` decides between done, refused and "we could not tell". An action that leads to another page goes there in `navigate`, so that its button
stays busy until that page is there.

Stories for Storybook (`*.stories.tsx`) stand beside the component they show. What shows several parts of the site at once, and code that
only stories use, is in `apps/web/src/stories`, and nothing outside it imports from there. Its settings are in `apps/web/.storybook`.

## Gate (`apps/gate/src`)

```
main.ts                the entry point
app.ts                 HTTP: checks the signed notes, answers
rooms.ts               one waiting room: numbers, the draw, who is called and let in
speed.ts               how often one account may ask
calling.ts             how many are called next, as a plain function
scripts.ts             what has to happen in one piece in Valkey
keys.ts                where the gate keeps a room there
config.ts              its settings, checked once at start
constants/ types/      as everywhere
```

The waiting room beside the API. It has no database and no framework above Fastify, runs without a build, and meets the API only
in Valkey (`packages/shared/src/helpers/room-keys.ts`) and in the signed notes a buyer carries between them. In the API, `rooms` hands out
the passes and tells the gate about the event, and `inventory` checks the admissions.

## Shared (`packages/shared/src`)

```
constants/             closed lists, error codes and numbers both sides use (statuses, providers, code length)
contracts/             what the API and the gate answer, and what they tell each other
helpers/               what both sides compute: formats (one bit per seat), and Explore's rules, which the demo follows as well
types/                 what the helpers take and give
```

Imported as `@kataar/shared`. The API returns these types; the storefront reads them as `Json<T>`, in which dates are strings.
A change on one side that the other does not expect fails `pnpm typecheck`.

## SDK (`packages/sdk`)

For organizers' own software, so it uses nothing of ours and has no dependencies. `openapi.json` comes from
`apps/api/src/openapi`, and `src/generated.ts` from `openapi.json`; a test on each side fails when they are out of date.

```bash
pnpm --filter @kataar/api test:unit -u src/openapi
pnpm --filter @kataar/sdk generate
```

## Demo (`packages/demo`)

The website without a server, for people who want to look at the product (`docs/decisions/phase-8.md`, D10). `answer(request)` says what the API, the gate and the payment
provider would say, from saved answers in `src/data` and from the visitor's cookie.

```
answer.ts              every route it knows, in one table
enter.ts               the two doors: signs in as the person of that side
recording.ts           the saved answers, with their dates moved to today
explore/ buying/ organizer/   one folder for each part of the product
data/                  what `apps/web/demo/record.ts` saved. Never changed by hand
```

`pnpm --filter @kataar/web build:demo` sets `DEMO=1`. Only then `next.config.ts` counts files that end in `.demo.ts` as routes, and only then the website asks this package: where it does, the code asks for
`process.env.DEMO` itself, so that the bundler leaves the package out of every other build. CI checks that it did.

To save the answers again: start `pnpm demo`, wait until all events are there, and run `node apps/web/demo/record.ts`.

## How the API modules depend on each other

```mermaid
flowchart LR
  realtime --> store & inventory
  rooms --> store & inventory & shield & auth
  store --> checkout & inventory & tickets & auth & discover & trust
  checkout --> inventory & ledger & payments & auth
  catalog --> rooms & checkout & inventory & media & greetings & trust & auth
  inventory --> tickets & shield & auth
  media --> auth
  greetings --> media & auth
  audit --> auth
  account --> auth & tickets
  sales --> discover & inventory & shield & auth
  payouts --> auth & payments & ledger
  webhooks --> auth
  wishes --> discover & shield & auth
```

`discover`, `health`, `ledger`, `payments`, `shield`, `tickets` and `trust` use no other module.

## Adding code

- **A new business area:** a folder in `modules`, its `<area>.module.ts` listed in `app.module.ts` (API), or a page
  rendered by a route in `app/` (storefront).
- **Something the API sends and a client reads:** in `packages/shared`.
- **A rule** (what is allowed, what it costs) goes in `domain/`, with a test and no database. One that the demo without a server follows too, such as Explore's, goes in `packages/shared/src/helpers`.
- **Something a second module needs:** in the API, import it if that forms no loop, else move it to `common`. In the
  storefront, move it to `common`.
- **A table:** in `common/db/schema`, then `pnpm --filter @kataar/api db:generate --name <change>`.

## Import rules

| Code in | May import |
|---|---|
| `common`, `config` | each other, never a module |
| API `modules/<area>` | `common`, `config`, and other modules as long as no loop forms |
| any `domain/` | itself, Node, `date-fns`, `es-toolkit`, `@kataar/shared`, the `constants` and `types` of its own module, and `common`'s constants, types, helpers and domain errors |
| `worker` | `common`, `config` |
| `operator` | `modules`, `common`, `config`. Nothing imports it |
| `openapi` | everything of the API but `worker`; only `app.module.ts` imports it |
| `apps/gate` | itself, packages and `@kataar/shared` |
| `packages/shared`, `packages/sdk` | itself only |
| `packages/demo` | itself, `@kataar/shared` and the API's description in `@kataar/sdk`. Only the website imports it, and never outside of the demo's build |
| storefront `modules/<area>` | `common` only; what two modules need moves to `common` |

- Everything is imported from the source root (`@/common/db/db.js`), never with `./` or `../`, except in files plain Node
  runs. The build turns `@/` into plain
  relative imports, so nothing extra runs in production.
- Fixed words come from `constants/` and types stand in `types/`. `scripts/boundaries.ts` refuses `=== 'paid'`, `case 'paid':` and a type elsewhere, except one that is read off a value beside it. Words of the browser,
  Node and the language (`'click'`, `'ENOENT'`) are on a short list there.
- A module changes only its own tables, and may read others' in its queries. `sales` only reads: how shows, orders and
  money look to an organizer. So does `discover`, what every store has on sale, except that it counts searches in two tables of its own. It never reads `event_people`: `catalog` writes the names on stage into the event as well, where Explore's rules about who may be seen hold for them. `discover` reads across organizations, through
  `TenantDb.asPublic`, which shows published events and nothing else, over a few connections of its own. So does `wishes`, over the same few: when Explore is crowded, Save and "Tell me" may be answered with 503 as well. For Kataar's own figures (`pnpm operator numbers`) it adds up what each organization sold, one after the other inside `withTenant`.
- What a person keeps for later (`wishes`) belongs to them and to no organization. `TenantDb.asBuyer` shows and changes one person's rows, and an organization's own transaction sees none of them, also for its own events.
  `TenantDb.asKataar` sees `ticket_waits` for what people asked Kataar to do: in the worker, for the link that stops the mails, when somebody is put on the list, and for the rounded number an organizer reads in `sales`.
- A greeting (`greetings`) belongs to a performer in `event_people`. Before `catalog` takes somebody off that list it has `GreetingsService.removeOfPerformers` end their link and delete their video, in the same transaction.
- Three exceptions. The first: the worker finishes what `media` begins. It writes `media_files`, `media_queue` and `video_queue`, because a picture is checked and drawn anew, and a video made anew, outside the process that sells tickets. It starts `ffmpeg` for that,
  the only other program that anything of ours starts (`worker/helpers/run-program.ts`), and tells the API through Valkey once a minute that it can.
- The second: the worker sends the mails that wait in `mail_queue` and takes them out. Any module puts one there with `common/mail/queue-mail.ts`, in the transaction of what it is about. It holds ids only, and each mail is written from what is true when it goes out.
  `queueMailToHolders` puts one there for everybody with a ticket, or with a pass for the whole series: once for each account, and once for each address that somebody left at the box office.
- The third: the worker tells the people in `ticket_waits` that places of a sold out event came back, and notes there who has been told. It is the only one that looks, so nothing is written while tickets are held or given back.
- **Kataar's own decisions have no route.** Whoever may decide about every organizer works on the server, with `pnpm operator`. So there is no account whose password would open all of them.
- The diagram above, and every path these documents name, must match the code.

The rules are in `scripts/boundaries.ts` and `scripts/docs.ts`, with tests beside them. `CLAUDE.md` and `.claude` tell coding
agents the same rules and run the checks as they work.

## On a server

One `Dockerfile` makes four images: `api`, `worker`, `gate` and `web`. They keep the folders of the repository, because Node runs `packages/shared` as it is. The `api` image also brings the database
up to date before a deploy (`apps/api/scripts/migrate.ts`). `pnpm images:try` runs them together (`infra/images/compose.yml`). Design and reasons: `docs/decisions/phase-8.md`.

## Why it is like this

- **Tables stay together** in `common/db/schema`. They reference each other (tickets to bookings to holds to events), so
  a schema per module would bring the loops back.
- **`events.series_id` has no foreign key.** It is the id of the first date, and stays when that date is deleted as a draft. Whoever changes a series locks all of its rows (`SetupsService.lock`).
- **A new date is a row in `event_moves`,** written once and never changed. Tickets, letters and the right to give a ticket back read it (`common/db/event-moves.ts`), so nobody has to be told apart by a flag.
- **Status lists are in `packages/shared`, or `common/constants` when only the API uses them**, because a table's check constraint and the rules about it need the same list.
- **Writing the audit log is in `common/audit`; reading it is a module.** Sign-in writes audit events and the audit route
  needs sign-in, which was a loop.
- **Checkout is seven services**: `CheckoutService` (the buyer opens a payment), `PaymentEventsService` (the
  provider reports one), `RefundRequestsService` (somebody asks for one order to go back, and that is written down), `RefundsService`
  (its money goes back, if Kataar has it), `ReturnsService` (a buyer asks for that after a move), `EventRefundsService` (every order of a cancelled event, which `catalog` starts when it cancels one)
  and `ReconciliationService` (once a day: what a provider knows and we do not).
- **Holds and bookings are separate services.** `HoldsService` takes and gives back inventory, `BookingsService` sells it
  and takes a sale back. Both use the queries in `inventory/repositories`, so there is one place for each lock.
