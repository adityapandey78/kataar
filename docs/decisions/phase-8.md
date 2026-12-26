# Phase 8 decisions: production

Started 2026-12-26, before Phase 7. What turns finished code into something that real buyers can use: servers, backups, alarms, the law, and proof that it holds.

## 1. Scope

The owner chose on 2026-12-26 to begin with steps 1 to 4. The order of the rest, and what may wait, is a proposal until the owner has said so.

| # | Step | Needs | Proposal | State |
|---|---|---|---|---|
| 1 | The API tells visitors apart behind a load balancer | nothing | must | built |
| 2 | Container images for the API, the worker, the waiting room and the website | nothing | must | built |
| 3 | Scans for vulnerable packages and leaked keys | nothing | must | built |
| 4 | This design, and hosting compared | nothing | must | written |
| 5 | The website runs only our own scripts and those we allow | nothing | must | |
| 6 | Backups, and a restore that is practised on a laptop | nothing | must | |
| 7 | SLOs, alarms, dashboards, and a runbook for every alarm | nothing | must | |
| 8 | Valkey: a memory limit that refuses writes, an alarm before it, time limits for its clients, and no ended session that comes back after a crash (D8) | nothing | must | |
| 9 | Export and delete what we know about a person or an organization (DPDP) | nothing | must | |
| 10 | Privacy notice and terms | a lawyer for the words | must | |
| 11 | GST invoices, TCS and TDS | a tax adviser for the rules | must | |
| 12 | No deploy while a sale opens, and switches that turn a feature off | nothing | should | |
| 13 | Failures in a visitor's browser reach us | nothing | should | |
| 14 | A security review of the whole code | nothing | must | |
| 15 | Leftovers of earlier phases that a buyer would notice | nothing | should | |
| 16 | One event over several databases | proof from step 21 that it is needed | later | |
| 17 | Staging and production from code, with a store for keys | hosting, an account, a budget | must | |
| 18 | Razorpay, mail, picture storage, Turnstile and the domain for real | accounts, a domain | must | |
| 19 | A status page, away from our own servers | an account | should | |
| 20 | The restore drill on the real servers | step 17 | must | |
| 21 | Load test, from 100,000 people up to 15 million | step 17, a budget | must | |
| 22 | A second region that stands by | step 17, a budget | later | |
| 23 | A public sale to look at | step 17 | should | |
| 24 | Videos in a worker of their own, which holds no other keys (`phase-5.5.md`, "To do before launch") | step 17 for its network | must | |
| 25 | Payment webhooks only from the published addresses of the providers (`phase-2.md`) | step 17 | must | |
| 26 | A way to check a ticket at the door: a scanner, or our public key published | the owner, who set the scanner aside | must | |
| 27 | Somebody who takes a picture down within hours | the owner | must | |

| 28 | A demo without any server, for whoever wants to look at the product now (D10) | an account at Vercel, for free | should | built |

Steps 24 to 27 come from earlier phases, which left them for "before the first real sale". Step 17 also chooses the language setting of the production database, which decides how names are sorted.

`PLAN.md` counts 16 and 22 as part of this phase. If the owner agrees that they wait, the plan changes with it.

## 2. High-level design

```mermaid
flowchart LR
  Visitor --> Edge[Load balancer]
  Edge --> Web[web: pages]
  Edge --> Api[api: rules and money]
  Edge --> Gate[gate: waiting room]
  Web -->|for a visitor, and says for whom| Api
  Migrate[api image, once before a deploy] --> Postgres
  Api --> Postgres[(Postgres)]
  Api --> Valkey[(Valkey)]
  Gate --> Valkey
  Worker[worker: mail, webhooks, pictures, videos] --> Postgres
  Worker --> Kafka[(Kafka)]
```

Four images and one task. None of them keeps anything: what must last is in Postgres and in the picture storage, so a container can be stopped, replaced or doubled at any time. Nothing here is tied to
one hosting company.

## 3. Low-level design

**Images** (`Dockerfile`, one target each)

| Image | Runs | Also in it |
|---|---|---|
| `api` | `dist/main.js`. Before a deploy the same image runs `apps/api/scripts/migrate.ts` once, as `kataar_owner` | the migrations |
| `worker` | `dist/worker.js` | Debian's `ffmpeg`, which has what we need for videos |
| `gate` | `src/main.ts`, without a build | |
| `web` | `next start`, the same command as in the browser tests | `.next` |

All of them run as the user `node`, with `NODE_ENV=production`. The base image is pinned by its digest. Each gets 30 seconds to stop, because a worker first ends what it is doing: with Kafka out of reach that took up to 9 seconds. What goes in is named folder by folder, so a new file with a key in it stays out.

**Settings each one needs.** They are set where the container is started and are never in the image. Each of them refuses to start when one is missing.

| Runs | Needs |
|---|---|
| `api` | All of `.env.example` but `DATABASE_OWNER_URL` and the gate's port. Without the keys of a service, that service is off |
| `worker` | The same as `api`, and an `OTEL_SERVICE_NAME` of its own |
| `api`, as `node scripts/migrate.ts` | `DATABASE_OWNER_URL`, and `DBOS_SCHEMA` if the API has one |
| `api`, as `node dist/operator.js` | The same as `api`. There is no pnpm in the image |
| `gate` | `GATE_SECRET` (the API's), `VALKEY_URL`, `WEB_URL` |
| `web` | `API_URL`, `GATE_URL`, `WEB_URL` (`apps/web/src/instrumentation.ts`) |

**Settings that are new or stricter** (`apps/api/src/config/env.ts`)

| Setting | Rule |
|---|---|
| `TRUSTED_PROXIES` | Addresses and networks, or `none`. Needed in production. The whole internet (`/0`) is refused |
| `BETTER_AUTH_SECRET`, `GATE_SECRET`, `TICKET_SIGNING_KEY`, `WEBHOOK_SIGNING_KEY` | In production not the ones of `.env.example` |
| `NODE_ENV` | No longer in `.env.example`: a copy of it would tell a container that it is a laptop, and switch these checks off |

**Who is asking.** Each proxy adds the address it was asked from to `X-Forwarded-For`. The API reads that list from the end, passes over the proxies it trusts, and takes the first other address. The website sends
the list on with what it asks while it draws a page (`apps/web/src/common/services/visitor.ts`, and lint refuses to ask in another way there). What a visitor writes there themselves stands before the address that the
load balancer adds, and is never reached.

`TRUSTED_PROXIES` therefore holds: the load balancer, the website's servers, and the address with which they reach the API when that is a public one.

**In CI**

| Job | Fails when |
|---|---|
| `ci / images` (`pnpm images:try`) | an image cannot be built, a database cannot be brought up to date, one of the four does not answer, the website does not reach the API, the worker cannot make videos, a page comes without its scripts and styles, or one of them has to be killed to stop |
| `scan / packages` | a package has a known fault that is high or critical. Also every Monday, because faults are found in old packages |
| `scan / keys` | any commit holds something that looks like a key. `.gitleaks.toml` lists the ones that everybody may know |

## 4. Decisions

### D1. Name the proxies, and refuse to start without them
- **Problem:** behind a load balancer every request comes from its address. All buyers would share one limit of 1,200 requests a minute, and one limit for signing in, so a sale would lock itself out.
- **Alternatives:** believe the header from anybody, and then a robot picks a new address for each request. Count hops, which Fastify 5 no longer trusts, for the same reason. A secret between website and API that proves who asks, one more key to keep and to change.
- **Decision:** a list of addresses and networks. In production the API does not start without it, because a wrong guess would only show on the day of a big sale. `none` says that nothing stands in front.
- **Limit:** whoever can send from inside these networks can claim any address. So only what we run ourselves belongs in them, and a CDN is a decision of its own.
- **The website may only be reached through the load balancer.** Next passes on what a visitor wrote and adds nothing itself, and the API believes the website. Somebody who reaches its port directly could pick an address for each page. Step 17 closes that port and proves it.

### D2. One Dockerfile, and the folders as they are in the repository
- **Problem:** `packages/shared` is TypeScript that Node runs as it is, which Node refuses inside `node_modules`. `pnpm deploy` would put it there.
- **Alternatives:** build `shared` for production only, and then what is tested is not what runs. Four Dockerfiles, which repeat the first half of each other.
- **Decision:** the images keep `apps/` and `packages/`. pnpm links to the package from outside, as on a laptop.
- **Not taken: Next's `standalone` output.** The image would be smaller, but `next start`, which all browser tests use, does not support it. Then no test would run what production runs.
- **Limit:** the API's image holds Next as well, about 300 MB that nothing uses, because Better Auth names it as a possible companion. It costs time on the first download and nothing after that.

### D3. No package runs its install script in an image
- **Decision:** `--ignore-scripts`. Nothing we run needs one, and an install script is the usual way in for a package that somebody has taken over. It also keeps `ffmpeg-static`, which downloads a program from GitHub, out of the images.

### D4. A process ends itself when it is asked to
- **Problem:** Nest closes everything and then sends itself the same signal again. In a container it is process 1, and Linux ignores a signal to process 1 that nobody handles. So it stood there until it was killed after ten seconds (exit code 137), at every deploy.
- **Alternative:** a small init program (`tini`) in every image.
- **Decision:** `useProcessExit`, which Nest has for this. `pnpm images:try` fails on an exit code of 137.

### D5. Migrations run from the image, without `drizzle-kit`
- **Problem:** `drizzle-kit` is a tool for development, and `pnpm db:migrate` needed it.
- **Decision:** `apps/api/scripts/migrate.ts` calls the migrator of `drizzle-orm`, which is what `drizzle-kit` calls as well, with the same table and the same files. `drizzle-kit` only makes new migrations now.
- **Better than before:** when a table is busy it says so. `drizzle-kit` ended with code 1 and no word.
- **As before:** it gives up after two seconds of waiting and can be run again. Our own migrations are in one transaction, so all of them happen or none.
- **New:** the workflow engine's migrations wait two seconds at most as well. Before, one of them could have stood in front of everybody who starts a workflow, for as long as a backup reads. They are one transaction each.
- It is a step of its own before a deploy, never part of starting the API: ten copies that start at once would all try.

### D6. Production refuses the keys that everybody can read
- **Problem:** the repository is public, and `.env.example` holds keys that work. Whoever copies it to a server has published the key that signs tickets.
- **Decision:** the API and the worker do not start with them in production. The waiting room reads the same `GATE_SECRET` and is not checked itself: with another one than the API's, nobody gets in.

### D7. CI steps are pinned by their commit
- **Problem:** `actions/checkout@v7` is a name that its owner can point somewhere else tomorrow.
- **Decision:** the commit, with the version beside it. CI may read the repository and nothing else. An update is a change that somebody sees.
- **Moderate faults do not fail the scan.** There are four today, in tools that come with other packages, and none where something from a visitor arrives. Failing on them would teach everybody to look away.

### D8. Without Valkey, whoever is signed in stays signed in
- **Problem:** the auth library looks for a session in Valkey first and fails when Valkey does, although Postgres has every session. So a cache that was away took the whole shop with it. `/readyz` made it worse: every copy of the API said "not ready", and a load balancer would have sent nobody to any of them.
- **Decision:** when Valkey does not answer a question about a session, we say "not here", and the library asks Postgres. `/readyz` answers `503` only without Postgres, and still tells that Valkey is missing.
- **All other routes under `/v1/auth/` answer `503` with `auth.unavailable`,** at once and before the library runs. Codes and the limits against guessing are only in Valkey. And a session that ends or changes while its copy cannot be reached would be back as it was once Valkey is. "You are signed out" has to be true.
- **Asking who is signed in is not limited by the library any more,** because that limit is counted in Valkey too. Our own limit for each address counts it already.
- **Alternatives:** no copy of sessions in Valkey (one more read of Postgres for every request of everybody). Letting sign-ins through without limits (then an outage is the time to guess passwords).
- **Cost:** in an outage Postgres answers for every session. It is one read by a unique key.
- **Limit:** this works when the connection is closed, as when Valkey stops or is replaced. A Valkey that hangs with an open connection still makes requests wait, because our client has no time limit yet. That belongs to the limits of Valkey, step 8.
- **Limit, older than this decision:** Valkey saves a picture of its memory from time to time. When it crashes and comes back with an older picture, somebody who signed out in between is signed in again, because nobody asks Postgres. Step 8 decides how: write down every change, or keep sessions where nothing is saved, so that a restart asks Postgres.

### D9. A checkout that was paid stays paid in this tab
- **Problem:** between Razorpay's "paid" and its webhook, a page that was loaded again offered "Pay" once more. The API gives a second payment back, but it frightens the buyer.
- **Decision:** the tab remembers it for this hold and says "Confirming your payment. Do not pay again". It is no proof: the tickets still come from the signed webhook alone, and what the API says goes first.
- **Not kept for longer than the tab,** and not on another device. The hold ends after 8 minutes, or after an hour at most if the event says so, and then the page says what became of the money.

### D10. A demo that answers itself from saved files
- **Problem:** the owner wants to show the product now, to people who follow a link from the landing page. A real one needs Postgres, Valkey, Kafka and four services, which nobody has paid for yet.
- **Decision:** the same website, built with `DEMO=1`, asks a package in its own process (`packages/demo`) instead of the API. That package answers from saved JSON, so one free project at Vercel is all it needs. There is no second website that could drift apart:
  every page, button and message is the real one.
- **This is an exception to "no demos" in `CLAUDE.md`,** asked for by the owner on 2026-12-26. It stays outside of the product: a package of its own, routes that end in `.demo.ts` and are no routes in any other build, and four places in the website that ask for `DEMO`. CI searches the real build for the demo's words and fails when it finds one.
- **What was saved** are the API's own answers. `apps/web/demo/record.ts` asks a running `pnpm demo` what the pages ask, once as Asha, who buys, and once as Meera, who sells. When an answer changes its shape, the typecheck of `packages/demo` says so, or its tests do, and somebody records again.
- **Two doors.** `/demo/buyer` and `/demo/organizer` sign a visitor in as Asha or Meera, with `?next=` for a page of ours. Nobody types a password. A door opens for somebody who goes there, and not for a browser that only looks ahead at a link.
- **It says what it is.** The first page of each side opens with a popup, once: "Our servers are still in the queue". After that a strip at the top says "Demo: made-up events, no real money". Whoever closes it is rid of it until they close the browser, and the next visit says it again. Search engines are told to stay away (`X-Robots-Tag`).
- **What a visitor does is kept in a cookie of theirs:** seats held and paid, refunds, saved events. No database, and nobody sees what another did. It ends after a week. It is not signed, so anybody can write their own. What makes no sense in it is thrown away, and the size of everything it asks for is limited, or one cookie with a hundred million tickets would stop the server for everybody.
- **Time moves on.** An event of next Saturday would be over a week after it was recorded. So what is still to come moves by whole weeks, which keeps a Saturday a Saturday, and what has happened moves with the clock.
- **What it cannot do it says.** Buying, the waiting room, tickets, refunds and saving work. Everything else that would change something answers "That needs a real server, and ours are still in the queue. Nothing has changed."
- **Explore follows the same rules as the real one,** because they are shared: search words, suggestions, shelves, days and counts moved from the API to `packages/shared`, together with how the answers are put together. What the database does there (finding, sorting, counting) the demo does with plain loops over 600 events.
- **Alternatives:** screenshots or a film (nobody can click them). Answering in the browser with a service worker (pages that are drawn on the server would have nothing to ask). A small server with everything on it (costs money each month, needs care, and would be a production that is none). Written by hand, invented answers (they would never fit together: an order, its event and the money have to agree).
- **Cost:** 2.2 MB of saved answers in the repository, and rules of buying that the demo follows in its own few lines. It proves nothing about selling: not that nothing is oversold, nor how fast it is. The API's own tests do.

## 5. Hosting: a proposal

The owner decides (`PLAN.md`, section 8, decision 5). Looked up on 2026-12-26. **The amounts are my rough estimates and no quotes:** a small production setup that survives the loss of one machine, before traffic and taxes. Check them in the calculator of the company before deciding.

| | AWS, Mumbai | Hetzner, Singapore | 
|---|---|---|
| Distance to buyers in India | in the country | Hetzner has no servers in India. The nearest are in Singapore |
| Postgres | managed, with a second copy in another building that takes over by itself | none managed. We run it ourselves, or rent it from a third company |
| Lost when a machine dies | nothing: every commit is in both copies | what we build ourselves |
| Lost when somebody deletes the wrong thing | up to 5 minutes, because RDS puts its log away every 5 minutes | 1 minute if we set it up so |
| Second region in India | Hyderabad | none |
| Ready for a sale of a million people | more machines for a day, then fewer | order machines in time. Reports from 2026 speak of limits on new ones |
| Work for us each month | little | updates, backups and failures of Postgres, Valkey and Kafka are ours |
| Rough cost a month | 700 to 1,000 US dollars, staging 200 to 300 | 250 to 400 US dollars, plus our time |

**Proposal: AWS in Mumbai.** Our promise is that tickets and money are never lost and that a sale holds. A database that somebody else keeps alive is worth more than what it costs, because the hour it fails will be the hour of a sale. Everything is in containers and in plain Postgres, so moving away stays possible.

**What it means for us**

- **Postgres 18 instead of 19.** I found 19 at AWS only as a preview, and 18 as a normal offer for both RDS and Aurora. All our migrations run on 18 (tried on 18.7). Nothing is in production yet, so the change is one word in the images for development and tests, made with step 17.
- **"At most 1 minute lost" holds for a dead machine and a dead building, not for a mistake of ours,** where it is up to 5 minutes. Either the plan says so, or we put the log away ourselves. Proposal: the plan says so.
- **Kafka** is the dearest part for what it does at the beginning. Step 17 compares a small one of our own with the managed one.

**What the owner has to do before step 17:** say yes or no to AWS, open the account with their own card, name a limit for each month, and buy the domain.

## 6. How it is proven

| Promise | Proof |
|---|---|
| Each visitor behind a load balancer has their own limit, for signing in as well, also when the website asks for them | `apps/api/test/http-protections.e2e.test.ts`, `apps/api/test/auth-rate-limit.e2e.test.ts`, `apps/web/src/common/services/__test__/visitor.spec.ts` |
| The API does not believe an address that somebody made up, with or without a load balancer | `apps/api/test/http-protections.e2e.test.ts` |
| Production does not start without `TRUSTED_PROXIES`, nor with one of the four signing keys of `.env.example`, also when somebody copies that file to a server | `apps/api/src/config/__test__/env.spec.ts` |
| The website does not start without its three addresses | `apps/web/src/common/helpers/__test__/missing-addresses.spec.ts`, `pnpm images:try` |
| A migration gives up when a table is busy, and can be run again | `apps/api/test/migrate.test.ts` |
| The images start, answer, reach each other and stop | `pnpm images:try`, in CI for every pull request |
| Without Valkey: signed-in people go on and can hold tickets, a session gets more time, nobody signs in, a sign-out that did not happen is not claimed, and the API says "ready", which it does not without Postgres | `apps/api/test/without-valkey.e2e.test.ts` |
| A bot that makes its own questions to Cloudflare fail opens the check to nobody | `apps/api/src/modules/shield/services/__test__/bot-check.spec.ts` |
| The demo: both doors, the popup once for each side, the strip and its way out, a ticket bought through the waiting room, a refund that changes the money, and a no in our words | `apps/web/e2e/without-server.demo.ts`, on a phone and a desktop |
| The demo's answers have the shape of the API's, stay in the future, and fit together | `packages/demo/src/__test__`, and the typecheck |
| A cookie or an address that somebody made up gets a clean answer | `packages/demo/src/__test__/answer.spec.ts`, `packages/demo/src/helpers/__test__/visit.spec.ts` |
| Nothing of the demo is in the real website | the job `check` in `.github/workflows/ci.yml` |
| Somebody who has paid and loads the page again is not asked to pay again | `apps/web/e2e/states.spec.ts` |
| The checks for agents run | `scripts/check-hook.test.ts` |
| Together, with a limit of 3: one visitor got 3 pages of the website and then none, the next visitor got theirs, and a made up address in front changed nothing | tried by hand on 2026-12-26 with the four images |

## 7. Known limits

- The images are built and tried. They go nowhere yet: a registry and the deploy belong to step 17.
- Roles and passwords of the database are made by `infra/postgres/initdb` on a laptop. In production step 17 makes them, with real passwords.
- `pnpm images:try` has no Kafka, mail server or picture storage. It shows that the worker starts and has its tools, not that a mail goes out. The API's own tests do that.
- On a network that reaches Google only through a proxy, the website's image needs `HTTPS_PROXY`, because Next fetches our fonts while it builds.
- The images are not scanned for faults in Debian's own packages. That comes with the registry in step 17.
- The demo was built and started as Vercel does it, on a laptop. The first deploy there is the owner's.
- Nothing in the demo counts how often somebody asks. A page of an event keeps a connection open for 50 seconds, and a free project at Vercel stops when its month is used up. If that happens, a rule of Vercel's firewall limits it.
- The demo has no posters, because the pictures of `pnpm demo` are drawn by a script and were not saved. Events show the letterforms that any event without a picture has.
- Scans find what is known. GitHub's own secret scanning, which refuses a key before it is pushed, is switched on in the settings of the repository, by the owner.

## 8. References

- [RDS: restoring to a point in time](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html), and [why the latest moment is five minutes ago](https://aws.amazon.com/premiumsupport/knowledge-center/rds-point-in-time-restore-issues/)
- [Aurora supports PostgreSQL 18](https://aws.amazon.com/about-aws/whats-new/2026/06/amazon-aurora-postgresql-major-version-18), [PostgreSQL 19 as a preview at RDS](https://aws.amazon.com/about-aws/whats-new/2026/08/postgresql-19-beta-3-amazon-rds-database-preview-environment/)
- [Where Hetzner has servers](https://docs.hetzner.com/cloud/general/locations/), and [a review of 2026 with prices and limits](https://betterstack.com/community/guides/web-servers/hetzner-cloud-review/)
