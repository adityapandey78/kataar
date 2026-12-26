# Kataar: Product and Build Plan

Drafted 2026-12-15. Kataar (कतार) is Hindi and Urdu for "queue". A real multi-tenant SaaS on late-2026 tech, held to the bar of India's large-scale platforms (Razorpay, Dodo
Payments, MakeMyTrip, District): every design choice must hold at their scale, and every phase proves a number
(section 2.1).

---

## 1. The product

**One line:** ticketing SaaS for high-demand on-sales. Organizers sell, buyers get a fair shot, nothing oversells, nothing crashes.

**The pain:** big on-sales (stadium concerts, cricket, festivals) crash sites, get swept by scalper bots, and leave
buyers stuck in queues that feel rigged. Organizers lose trust and revenue to resale markups.

**Why now (2027):** AI agents are starting to buy on behalf of people (Google AP2, UCP, OpenAI/Stripe ACP), and the
IETF Web Bot Auth draft lets agents sign their requests. Platforms now have to tell a *legitimate* agent apart from a
scalper bot. Incumbents were built before this; we design for it from day one.

**Who uses it**

| User | What they do |
|---|---|
| Organizer (tenant) | Create venues, seat maps and events, configure on-sales, watch live sales, get paid |
| Buyer | Browse, queue, pick seats, pay, hold tickets in a wallet, transfer or resell at face value |
| Gate staff | Scan tickets at entry, offline-capable |
| Developer / platform | Use the public API, webhooks and embeddable widgets |
| AI agent | Buy within a user-signed mandate, through the same queue as humans |

**Shape:** API-first. Public REST API + hosted organizer dashboard + hosted storefront/checkout. The dashboard uses
the same public API (we dogfood our own API, the way Stripe does).

**Business model:** both sides pay per ticket. The organizer's fee is 2% and comes out of the price, the buyer's booking fee is 3% and comes on top. GST is added to both. Later: sell Gate (waiting room) and
Shield (bot defense) standalone to other platforms.

**Market:** India-first (UPI via Razorpay, GST invoices, DPDP Act privacy), Stripe for international.

---

## 2. How we win: promises, enforcement, proof

Every promise is enforced by the system, not by convention, and proven by a test we can show.

| Promise | Enforced by | Proven by |
|---|---|---|
| Never oversell | Conditional writes + constraints in Postgres, not app-level locks | Property tests + k6: 20k buyers fighting for 500 seats sell exactly 500 |
| Never crash at on-sale | Waiting room admits only at the inventory engine's measured capacity; queue served from the edge | Load test at Coldplay scale (15M queued), origin load flat, hold p99 < 50 ms, zero 5xx on the hot path |
| Fair access | Randomized pre-queue at on-sale time, passkey-verified buyers, per-person caps, Shield scoring | Per-on-sale fairness report: wait-time distribution, how many did not get through the check, tickets per person |
| Money is exact | Double-entry ledger, idempotency keys, durable checkout workflow | Ledger sums to zero after every test run; daily reconciliation vs gateway settlements |
| Survives failure | Durable workflows, transactional outbox, at-least-once consumers with idempotency | Chaos suite: kill workers mid-checkout, duplicate and delayed payment webhooks, Valkey restart |
| Agent-ready | Web Bot Auth verification + signed mandates + passkey approval | Agent sandbox tests (REA, section 6) |
| Organizer trust | Live on-sale "war room", audit log on every money and inventory change | Audit trail reproduces any booking end to end |

### 2.1 Scale bar

What we take from each platform we measure ourselves against:

| Platform | What Kataar must match |
|---|---|
| Razorpay | Money paths: idempotency on every write, double-entry ledger, daily reconciliation, smart payment routing, four-nines uptime on the buy path |
| Dodo Payments | Merchant-of-record discipline: multi-currency, tax per jurisdiction (GST now, VAT later), clean invoices and payouts |
| MakeMyTrip | Inventory and booking at scale: holds with expiry, read-heavy search served from cache, cancellations and refunds as first-class flows |
| District | Hot consumer launches: an on-sale that never goes down, a fast app, a seat map that feels live |

Numbers every phase designs for. "Proven in" is where the load test lives; until then a target is a target, not a claim.

| Dimension | Design target | Reference point | Proven in |
|---|---|---|---|
| People queued for one on-sale | 15M, with flat origin load | BookMyShow's Coldplay Mumbai on-sale (Sep 2024): about 13M people tried for 3 shows; the site went down for about 20 min | Phase 5 (1M locally), Phase 8 (15M in staging) |
| Active buyers past the queue | 250k concurrent | BookMyShow peak for Avengers: Endgame: 250k concurrent users | Phase 5 |
| Inventory writes | 5k holds/s per hot event shard, hold p99 < 50 ms, zero oversell; more events scale out by sharding on `event_id` | | Phase 1 baseline, Phase 8 in staging |
| Payments | 1k checkouts/s per region at peak, exactly-once money effect; design headroom to 10k | Razorpay states 10k TPS at under 100 ms | Phase 2 |
| Live availability reads | 100k req/s from edge and cache; deltas reach viewers within 1 s | | Phase 3 |
| Availability | 99.99% for the buy path during on-sales; 99.95% monthly for API and dashboard | Razorpay states 99.995% for its UPI switch | Phase 8 SLOs |
| Recovery | RPO 1 min, RTO 15 min; restore drill every quarter | | Phase 8 |
| Tenancy | 10k organizers; one organizer's on-sale never slows another's | | Phase 4 |
| Organizer webhooks | 99.9% delivered within 5 s, retried for 3 days, replayable | | Phase 4 |

**What these numbers force into the design**

- **Cells.** Production runs as cells (API pods + Postgres primary and replicas + Valkey). Organizers are pinned to a
  cell, and a hot on-sale can get a dedicated inventory shard, so one launch cannot starve everyone else.
- **Shard by event.** Every inventory table is keyed by `event_id` from day one, so moving an event to its own shard
  is configuration, not a rewrite.
- **The Gate absorbs the crowd.** Millions wait on one cached answer; the API gives each of them one pass, and only admitted
  buyers get to its holds, at the rate the inventory engine can actually serve.
- **Reads never hit the primary on the hot path.** Seat maps and counts come from Valkey bitsets and edge-cached SSE,
  never one Postgres query per viewer.
- **Nothing slow on the hot path.** Email, webhooks, tickets and reports go through the outbox to Kafka.
- **Deploys never take an on-sale down.** Expand-then-contract migrations, feature flags, canary releases, and a
  deploy freeze during scheduled on-sales.

### 2.2 Engineering bar

- **Test first.** A failing test before every piece of code: unit tests (including property tests) for every domain
  rule, integration tests against real Postgres and Valkey, and an e2e test for every API flow.
- **Ponytail at every level** ([ponytail](https://github.com/DietrichGebert/ponytail) plugin):
  - While building: ponytail mode, full level. Reuse, stdlib, a native platform feature or a database constraint come
    before new code.
  - Every deliberate shortcut gets a `// ponytail: <ceiling>, <upgrade trigger>` comment, so it is tracked instead
    of forgotten.
  - After every module: `ponytail-review` on that module's changes, with the findings fixed before the next module.
  - At the end of every phase: `ponytail-audit` on the whole repo, and `ponytail-debt` to list every `ponytail:`
    shortcut. A shortcut whose trigger has been reached is paid off in the next phase.
- **Review after every module**, before the next one starts (besides the ponytail review):
  - Readability: names that explain the flow, early returns, `switch` over enums, no nested ternaries, and comments
    for the why, not the what.
  - Security, checked against OWASP ASVS level 2:
    - Authorization on every route, and tenant isolation in the database.
    - Size and range limits on every input.
    - Rate limits.
    - Safe error messages.
    - No secrets in logs or stored responses.
- **Performance budgets.** Every hot endpoint has a p99 budget. Each phase ends with a load test, and its results
  are committed in `docs/benchmarks/`.
- **Decision records.** Each phase keeps `docs/decisions/phase-<n>.md`: scope, high-level and low-level design,
  every decision with the alternatives weighed and the reason, the concepts it rests on, how it is proven, and what
  was deferred. Written while building, not after.
- **Operable.** Traces from edge to ledger, RED metrics, SLOs with error budgets, and a runbook for every alert.
- **Branches and PRs.** Every module or phase is built on its own branch and reaches `master` only through a pull
  request with CI green. Nothing is pushed to `master` directly.
- **Supply chain.** Pinned versions, release-age gate, install scripts allowlisted, and dependency and secret
  scanning in CI.
- **Compliance by design.** PCI DSS SAQ-A scope (hosted payment fields only), DPDP Act, and GST invoicing.
- **House style.** Typed end to end, no `any`, thin controllers with validated DTOs, lint clean, no dummy data, and
  no em dashes in copy.

---

## 3. Modules

Modular monolith first. A module changes only its own tables (it may read others' in its queries), modules never import
each other in a loop, and `pnpm lint` checks the import rules. Layout and rules: `docs/architecture.md`. Split a module
into its own service only when load data says so.

| Module | Owns | Key technique |
|---|---|---|
| **identity** | Orgs, members, roles, API keys, buyer accounts | Better Auth (passkeys, organizations, API keys); Postgres row-level security per org |
| **catalog** | Venues, seat maps, events, ticket types, and with Phase 5.5 batches, gates, performers and sponsors. Presale codes later | Seat maps stored as sections → rows → seats with geometry |
| **inventory** (core) | Seat state, GA capacity, holds | See 3.1 |
| **gate** | Waiting room, admission | See 3.2 |
| **checkout** | Orders, payment intents, the checkout workflow | DBOS durable workflow; idempotency keys on every POST |
| **payments** | Razorpay + Stripe adapters, webhooks, refunds | Two real providers behind one interface |
| **payouts** | Organizers' shares to their banks | Razorpay Route only: Stripe does not offer this to platforms in India. Add Stripe Connect with a company it supports |
| **ledger** | Accounts, double-entry journal, balances, reconciliation | Append-only, balanced at write time, corrections by reversal only |
| **tickets** | Issuance, wallet, rotating QR, transfers, face-value resale | Ed25519-signed rotating codes, verifiable offline |
| **entry** | Scanner PWA, check-in sync | Not planned now (owner, 2026-12-24). Offline-first when it comes |
| **shield** | Bot scoring, caps, rate limits, agent verification | Turnstile, limits for each account, velocity rules, Web Bot Auth |
| **agents** | MCP server, agent checkout, mandates, agent sandbox | AP2-style signed mandates, human approval by passkey |
| **realtime** | Live seat availability, organizer live dashboard | Bitset deltas over SSE (see 3.3) |
| **events-bus** | Outbox relay, Kafka topics, outbound webhooks to organizers | Transactional outbox; retries with jitter, DLQ, HMAC signing |
| **notifications** | Email, SMS, WhatsApp | Consumers on Kafka share groups (queue semantics, GA in Kafka 4.2) |
| **reporting** | Sales, funnel, queue and fairness reports | Postgres first; ClickHouse only if volume needs it |
| **trust** | Kataar's yes to an organizer, and reports about events. Used by command (`pnpm operator`), not on a page | Four words of ours that change nothing the organizer has set (`docs/decisions/phase-5.5.md`, D21) |
| **admin** | Platform admin, audit log, support tools | Every money/inventory mutation writes an audit row in the same transaction |

### 3.1 Inventory engine (the heart)

- **Reserved seats:** one row per seat per event with `status`, `hold_id`, `hold_expires_at`, `booking_id`.
  A hold locks its seats with `SELECT ... FOR UPDATE SKIP LOCKED` in seat-id order, checks each is free, then marks
  them held, all in one transaction: all-or-nothing, and a seat another buyer is mid-way through counts as taken
  instead of making the buyer wait. Expired holds are free by definition, so correctness never depends on a sweeper
  (the sweeper only cleans up and notifies).
- **Second line of defense:** the seat row is the only place a sale is recorded (one row per event and seat, one
  `booking_id`), and CHECK constraints tie each status to its hold or booking, so even an app bug cannot sell a seat
  twice.
- **General admission:** capacity split across N bucket rows with `CHECK (held + sold <= capacity)` to avoid a
  single hot row under contention. Buckets rebalance as they drain.
- **Holds** expire on a TTL (default 8 min); confirm only succeeds on an unexpired hold of the caller's organization
  (row-level security), and in Phase 2 only through the checkout workflow once payment is captured.

### 3.2 Gate (waiting room)

Design and reasons: `docs/decisions/phase-5.md`.

- Everyone who arrives before on-sale gets a **random** position at on-sale time (no advantage to bots that arrive
  first). After that, first-in-first-out.
- Admission rate follows the inventory engine's live hold throughput (backpressure, not a fixed number).
- Admission = short-lived signed note (HMAC) for one signed-in buyer and one event; the API checks it on every online hold.
- One public answer per event says how far the queue is, and a CDN can keep it for a second. Each browser works out its own
  position from it, so a waiting person costs nothing. Queue state in Valkey: two counters and a shuffle that is computed.

### 3.3 Realtime seat map

- Seat availability kept as a bitset per section in Valkey (`SETBIT`).
- Changes batched every 500 ms into compact deltas, pushed over SSE (CDN-friendly, works over HTTP/3).
- Client renders with PixiJS v8 (WebGPU/WebGL) so 50k-seat stadiums stay at 60 fps.

### 3.4 Checkout (durable where it calls out)

hold seats → open the payment at the provider → the signed payment webhook settles it in one transaction (confirm
seats + post the sale + complete the checkout + issue the tickets + write the outbox event) → Kafka → email, organizer webhook.
No per-checkout timer: the hold's expiry is the deadline. Payment after expiry, or a second payment, starts a durable
refund workflow (DBOS) keyed by the payment, so it runs once however often it is asked for. Duplicate webhooks are
no-ops. Details and reasons: `docs/decisions/phase-2.md` (D20 to D36).

---

## 4. Architecture

**Deployables**

| App | What | Runs on |
|---|---|---|
| `apps/api` | NestJS HTTP API (all modules) | Containers |
| worker (`apps/api`, `dist/worker.js`) | Outbox relay, Kafka consumers, later sweepers | Containers |
| `apps/gate` | Waiting room | Containers; the edge (Cloudflare Workers) is a later option |
| `apps/web` | Storefront, checkout, organizer dashboard, scanner PWA | Next.js 16 |

**Inside each app:** one folder per business area under `src/modules`, shared code in `src/common`; see
`docs/architecture.md`.

**Shared packages:** `packages/shared` holds what the API and its clients must agree on: statuses, response types and
formats. Later, a package for the database schema when a second app reads the database (until then it lives in
`apps/api`), and a public TypeScript SDK generated from the OpenAPI spec. No Turborepo yet: the shared package needs no
build step, so there is no build order to manage.

**Data stores:** Postgres 19 (source of truth), Valkey (queue, bitsets, rate limits, pub/sub), Kafka 4.2 (domain
events), object storage (seat map assets, ticket PDFs).

**On-sale request path:** buyer → API (pass) → Gate (queue, admission) → API (hold, checkout) → Postgres → outbox → Kafka →
workers (email, webhooks) → SSE updates back to every buyer viewing the seat map.

---

## 5. Stack (late 2026, verified)

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript 7 (native Go compiler, stable since Jul 2026) | 8 to 12x faster builds; one language end to end |
| Runtime | Node 24 LTS | Stable, long support |
| Monorepo | pnpm workspaces | Apps and the shared package change in one pull request |
| Lint/format | oxlint + Prettier | oxlint is fast; Prettier was chosen by the owner, and everybody knows it |
| API | NestJS 12 + Fastify 5, class-validator DTOs, OpenAPI | You know it deeply; DI suits a modular monolith; OpenAPI drives the SDK |
| DB | Postgres 19 (current major; native `uuidv7()`, async I/O since 18) | Time-ordered IDs, faster reads, RLS for tenancy |
| ORM | Drizzle (recommended) | SQL-first: conditional updates, partial indexes, RLS, `SKIP LOCKED` stay explicit |
| Workflows | DBOS Transact (Postgres-backed durable execution) | Durable checkout, refunds and payouts without running Temporal |
| Cache/queue | Valkey 9.2 | Open-source Redis successor |
| Events | Kafka 4.2 (KRaft, share groups GA) | You know it; share groups give queue semantics for email and webhooks |
| Edge | CDN + Turnstile | The queue's one public answer from a cache, bot challenge without CAPTCHAs |
| Auth | Better Auth (passkeys, organizations, API keys) | Passkeys are phishing-proof and make mass fake accounts expensive |
| Payments | Razorpay (UPI, India) + Stripe (international) | Two real providers, so the adapter interface earns its keep |
| Frontend | Next.js 16, React 19.2 + React Compiler, Tailwind v4, shadcn/ui | SSR storefront for SEO, one app for all web surfaces |
| Seat map | PixiJS v8 | GPU rendering for very large venues |
| Observability | OpenTelemetry → Grafana LGTM (Loki, Grafana, Tempo, Mimir) | One trace from edge to ledger |
| Testing | Vitest, fast-check (property tests), Testcontainers, Playwright, k6, Toxiproxy | Correctness, e2e, load and chaos |
| AI (phase 7) | MCP server, Claude via a provider-agnostic AI service | Agent commerce + organizer copilot |

---

## 6. Where REA fits

REA ([morluto/rea](https://github.com/morluto/rea), MIT) lets an agent inspect apps, binaries and recorded web
sessions, and can turn a recorded session into a runnable agent environment (`rea environment-build` → AgentEnv
bundle with an MCP server that answers from the capture). We use it for two modules:

1. **Shield research (phase 5):** analyze scalper-bot tooling we are allowed to examine (open-source bots, bots we
   write ourselves as a red team) to extract detection signals: request cadence, header order, headless-browser
   markers, token reuse. Each signal becomes a Shield rule with a regression test.
2. **Agent sandbox (phase 7):** record checkout sessions on **our own staging** and build AgentEnv bundles from them.
   Developers integrating agent checkout test against the sandbox offline (like Stripe test mode, for agents), and
   we use the same bundles to evaluate our own AI features.

**Rules:** only targets we own or are authorized to analyze; never point it at live third-party ticketing sites or
their protections; never copy third-party code; run REA from its own trusted folder outside this repo (its README
asks for that).

---

## 7. Phases

Each phase ships only when its Definition of Done (DoD) passes. Order is chosen so the riskiest, most valuable part
(correct inventory under load) is proven first.

### Phase 0: Foundations (done 2026-12-17)
- pnpm monorepo, TypeScript 7 type checks, oxlint, SWC builds, GitHub Actions CI (typecheck, lint, build, test).
- Docker Compose: Postgres 19, Valkey 9.2, Mailpit, Grafana LGTM. Postgres roles: `kataar_owner` runs migrations,
  `kataar_app` serves traffic and cannot bypass row-level security.
- identity: email sign-up with verification, organizations, invitations, roles; org-scoped API keys managed through
  `/v1/api-keys` (owners and admins only; the auth library's own key routes are closed).
- Tenancy: RLS on every tenant table, `TenantDb.withTenant` sets the org per transaction; audit trail for org,
  member, invitation and API key changes.
- Idempotency-Key handling for mutating routes (replay, mismatch 422, in-progress 409, per org, 24 h retention);
  routes returning secrets are exempt so secrets are never stored.
- OpenTelemetry auto-instrumentation (HTTP, Fastify, pg, ioredis) exporting to Grafana.
- **DoD met:** `pnpm dev` brings everything up from a fresh clone; RLS tests prove org A cannot read or write org B's
  rows; 17 integration and e2e tests green against real containers; traces visible in Grafana Tempo.
- **Moved out of Phase 0:** buyer passkeys to Phase 3 (they need the storefront UI to verify); the worker app and
  Kafka arrive with their first job; per-key API rate limits move to Shield (phase 5).

### Phase 1: Inventory engine
- catalog basics (venue, sections, seats, events, ticket types) via API.
- Holds, confirm, release for reserved seats and bucketed GA capacity; every inventory table keyed by `event_id`.
- **DoD:**
  - fast-check property tests on random hold, confirm, release and expiry sequences: never oversold, counts always
    add up.
  - k6 contention test: 20k buyers, 1,000 at a time, fighting for 500 seats sell exactly 500, with zero duplicates
    and zero 5xx.
  - k6 throughput test on a 50k-seat stadium: the maximum sustained holds/s at a p99 under 50 ms on one Postgres
    primary (the laptop baseline toward the 5k/s shard target).
  - Results committed in `docs/benchmarks/`.
- **Status: DoD met.** Contention sells exactly 500. Throughput: 600 holds/s per API process at p99 16 ms, 800 with two
  processes on one laptop, Postgres not the limit ([results](docs/benchmarks/phase-1.md)).

### Phase 2: Checkout, payments, ledger
- DBOS checkout workflow, Razorpay + Stripe test mode, webhooks, refunds.
- Double-entry ledger: buyer payment, platform fee, booking fee, GST, organizer payable; daily reconciliation job.
- **DoD:** chaos suite (duplicate, delayed, out-of-order webhooks; worker killed mid-workflow) leaves zero
  double charges, zero paid-without-ticket, ledger balanced; 1k checkouts/s sustained in a load test.
- **Status: chaos DoD met; 1k checkouts/s estimated, not shown.** The chaos suite (SIGKILL mid-refund and mid-burst,
  seeded storms of duplicated, late and out-of-order webhooks) leaves no double charge, no paid-without-ticket and
  the ledger at zero for every unbooked payment. One API process sustains 200 checkouts/s with every call's p99
  under 50 ms; the laptop runs out of cores near 250, so 1k/s (about 5 API processes and 5 Postgres cores by the
  measured costs) moves to staging with Phase 8 ([results](docs/benchmarks/phase-2.md)). The design changed from a
  workflow per checkout to two short transactions plus durable refund workflows (D20). Still to do: a sandbox run
  against real Razorpay and Stripe test mode, with test keys in `.env`. Decisions: `docs/decisions/phase-2.md`.

### Phase 3: Storefront, seat map, tickets
- Next.js storefront and checkout; PixiJS seat map with live SSE availability.
- Ticket issuance, wallet, rotating QR; outbox → Kafka → email.
- **DoD:** Playwright e2e from browse to ticket; 50k-seat map at 60 fps on a mid-range laptop; availability delta
  reaches viewers within 1 s with 100k concurrent viewers on one event.
- **Status: built, merged 2026-12-22; one number open.** Built: buyer accounts and store API, tickets with rotating codes, outbox
  to Kafka to email, live availability (14,000 viewers per process within 701 ms; 100k is an estimate until staging,
  [results](docs/benchmarks/phase-3.md)), storefront from browse to ticket with passkeys, proven by Playwright on phone and
  desktop, and the PixiJS map (50,544 seats at 60 fps with the processor slowed 4 times). To do: 100k viewers on staging.
  Try it with `pnpm demo`. Both apps were then split into modules with checked import rules (`docs/architecture.md`).
  Decisions: `docs/decisions/phase-3.md`.

### Phase 4: Organizer web app
Moved ahead of Gate and Shield on 2026-12-23: until organizers can sign up and sell without the API, nobody can use what
the waiting room would protect. Three pull requests:
1. **Accounts and access:** sign-up, login, password reset, organizations, invitations, six roles with permissions defined
   once in `packages/shared`, profile, security and preferences.
2. **Running events:** dashboard home, venues with a visual seat-map editor, events, orders and refunds.
3. **Business tools:** live war room, reports, payouts, API keys, outbound webhooks (signed, retried, DLQ, replay UI),
   audit log, public API docs, TypeScript SDK. On-sale settings for the queue and caps come with Phase 5.
- **DoD:** a new organizer signs up, builds a venue, runs an on-sale and receives a test payout without touching the
  database by hand.
- **Status:** part 1 built. Part 3 is built; the SDK is not published yet. Part 2 is built: events, venues with their map editor, orders, refunds, money, the buyer's home, and Explore. Screens: `docs/product-flows.md`. Decisions: `docs/decisions/phase-4.md`.

### Phase 5: Gate and Shield
- Waiting room with randomized pre-queue, adaptive admission, signed admissions. Built with its screens (2026-12-23).
- Shield 3a, limits: tickets per person, holds that are never paid, speed rules per API key, address and account. Built (2026-12-24).
- Shield 3b, the check: Turnstile with a local fake, bots of our own that attack it, a fairness report per sale. Built (2026-12-24), off until there are real Cloudflare keys. A risk score of our own waits for the first real sales.
- Red-team bot fleet attacks staging during load tests.
- **DoD:** 1M simulated queue entrants locally with flat origin load and 250k concurrently active buyers;
  red-team bots get under a set share of tickets; fairness report generated per on-sale.

### Phase 5.5: Listing events
Planned 2026-12-24 at the owner's request, first as "Event page and search", then widened: Kataar is also the place where people find what to do. Design, order of work and open questions:
`docs/decisions/phase-5.5.md`. The product, the words, the pages and a mock-up: `docs/listing/plan.md`.
- **Release 1, what's on in your city:** 13 categories and 62 types, end times, search by several words, cities and suburbs, addresses that search engines keep, what a buyer has to know, posters, the city page,
  Kataar's yes for each organizer, reports, and a check that tells organizers what their listing lacks.
- **Release 2, every weekend:** one event on many dates (treks, garba, a play's run), fewer places than the venue has, one date cancelled with refunds, performers and sponsors, Outdoors and Festivals.
- **Then** the ticket batches below. The videos are built (2026-12-25).
- Listed is only what is sold or given away free on Kataar. No paid places in any list.
- What was paid stands on every ticket, and events have an end (built 2026-12-24). Both have to come before Phase 6 and before any price can change.
- Tickets on sale in batches: each with its price, its number, its opening and its end. Early bird is one of them. Built (2026-12-25).
- The venue on the map, any number of gates with their own coordinates, and links into Google Maps.
- Short videos: last year's event, or a greeting that a performer sends by a link.
- Poster and cover pictures, performers, sponsors, age, languages, terms, address, and who the seller is.
- Search by several words, several categories, newly added, dates on orders; lists that load by themselves; fewer requests, with TanStack Query keeping the answers in the browser for buyers and organizers.
- **DoD:** an event with a poster, performers, a sponsor and two batches is found by a performer's name and bought at the price shown; a batch of 500 sells exactly 500 under load;
  a three-day event works on day two; buying works with picture storage down.

**Order from here, decided by the owner on 2026-12-24:** 5, 5.5, 6, 6.5, 8, and 7 last. On 2026-12-25 the owner set 6 aside until later. The load test of Phase 5 waits, and has to come before the first real sale.

### Phase 6: Transfer and resale
**Set aside by the owner on 2026-12-25. It comes later, and nothing of it is built.**
- Ticket transfer, and resale at face value.
- **Both are off until they are switched on, and never by a buyer.** Two switches in the API: Kataar's for an organization, the organizer's for an event. The API refuses what is off, and the page then does not show it.
- The organizer also sets until when.
- The door scanner is left out for now (owner). Without it nobody can check a ticket at the door with Kataar, because the public key of the codes is not published either. One of the two has to exist before the first real event.
- **DoD:** with a switch off, a request made by hand is refused; after a transfer the old owner gets no code any more, and the new one does; nobody can sell above what stands on the ticket.

### Phase 6.5: Everyday tools
Built 2026-12-25: B1 to B13 for buyers and O1 to O10 for organizers in `docs/decisions/phase-6.5.md`.
- **Buyers:** save an event, "tell me if tickets come back", add to calendar, share, choose seats before signing in.
- **Organizers:** copy an event, delete a draft, box office sales, change the date of an event on sale with a message to every buyer.
- **Cancel an event and refund everyone:** built with R2.3 (D24 in `docs/decisions/phase-5.5.md`).
- **DoD:** an event is moved to another day and every buyer hears of it once; a cancelled event of 1,000 orders is refunded in full, also when the provider fails halfway; places that come back reach whoever asked for them.

### Phase 8: Production (before Phase 7)
Started 2026-12-26. Its steps, what is built, and hosting compared: `docs/decisions/phase-8.md`.
- Hosting decision, infrastructure as code, Postgres point-in-time recovery, backups restored in a drill.
- Status page, SLOs and alerts, security review, dependency and secret scanning.
- PCI scope minimized (hosted payment fields only), GST invoicing, DPDP privacy notice and data export/delete.
- Cells, multi-AZ, event sharding switched on; warm-standby region for disaster recovery.
- **DoD:** staging and production environments from code; 15M-entrant on-sale load test in staging meets every
  section 2.1 target; SLOs and error budgets live; restore drill meets RPO 1 min and RTO 15 min; public demo
  on-sale runs live.

### Phase 7: Agent commerce and AI layer (the last one)
- MCP server: search events, check availability, join queue, start checkout.
- Agent checkout: verify Web Bot Auth signatures, enforce signed mandates (event, max price, quantity), final approval
  by the user's passkey. Agents wait in the same queue as humans.
- Agent sandbox via REA; organizer copilot (on-sale config and pricing suggestions).
- **DoD:** a verified agent completes a purchase inside its mandate; an unsigned or out-of-mandate agent is refused;
  sandbox bundle runs locally with `agent-env run`.

---

## 8. Decisions needed from you

| # | Decision | Recommendation |
|---|---|---|
| 1 | Product name | **Decided 2026-12-16: Kataar.** Domain still to buy: .com and .in are taken; kataar.app, .io, .co, .tickets, getkataar.com looked free (confirm at a registrar) and run an IP India trademark search (classes 9, 41, 42) |
| 2 | Market | India-first (Razorpay/UPI/GST), Stripe for international |
| 3 | ORM | Drizzle (SQL-heavy core), not Prisma |
| 4 | Ledger engine | Postgres double-entry now; move to TigerBeetle only if volume demands it |
| 5 | Hosting | Decide at phase 8 (AWS managed services vs Hetzner + managed Postgres) |
| 6 | Git remote | You create the private GitHub repo; nothing is pushed without your say |

---

## 9. Local dev notes

Ports already taken on this machine: 80, 5555, 6385, 6390, 6391, 8000, 8086, 8123,
9000, 9090, 9092, 9100, 9101, 1026, 8026. Kataar uses its own Compose project name and its own Kafka, on free
ports: API 4100, web 3100, gate 4200, Postgres 5442, Valkey 6400, Mailpit 8030 (SMTP 1030), Grafana 3300, OTLP 4317/4318,
Kafka 9192 (when added).

---

## 10. Reading list

- Inventory and on-sales: [How Ticketmaster avoids double-selling](https://dev.to/roni_das_b1b76c5ee6583027/how-ticketmaster-sells-seats-without-double-selling-them-l07),
  [Stanford CS145: the Taylor Swift on-sale](https://cs145.stanford.edu/Module4C-End-to-End-TM/problem-solving.html),
  [TigerFans: 977 tickets per second](https://renerocks.ai/blog/2025-11-02--tigerfans),
  [HN: misconceptions from someone who sold Oasis-level on-sales](https://news.ycombinator.com/item?id=45852755)
- Ledger: [Dodo Payments ledger design](https://dodopayments.com/blogs/payment-ledger-design/),
  [Why a ledger is harder than it looks](https://dev.to/tomasralmeida/why-building-a-ledger-is-harder-than-it-looks-21cm),
  [TigerBeetle two-phase transfers](https://docs.tigerbeetle.com/coding/two-phase-transfers/),
  [Jepsen on TigerBeetle](https://jepsen.io/analyses/tigerbeetle-0.16.11)
- Durable workflows and events: [DBOS: Postgres is all you need](https://dbos.dev/blog/postgres-is-all-you-need-for-durable-execution),
  [Absurd in production](https://lucumr.pocoo.org/2026/4/4/absurd-in-production/),
  [Revisiting the outbox pattern](https://www.morling.dev/blog/revisiting-the-outbox-pattern/),
  [SeatGeek on the outbox](https://chairnerd.seatgeek.com/transactional-outbox-pattern),
  [Kafka 4.2 release](https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/)
- Bots and fairness: [Why virtual waiting rooms fail (DataDome)](https://datadome.co/bot-management-protection/why-virtual-waiting-rooms-fail/),
  [Why queue positions are randomized (Skiddle)](https://help.skiddle.com/en/articles/6115728-why-am-i-given-a-random-queue-position-i-was-in-the-waiting-room-very-early-shouldn-t-i-be-first)
- Agent commerce: [Google AP2](https://cloud.google.com/blog/products/ai-machine-learning/announcing-agents-to-payments-ap2-protocol/),
  [How agentic commerce works](https://aaif.io/blog/how-does-agentic-commerce-work),
  [IETF Web Bot Auth draft](https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/)
- Tooling: [TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/),
  [REA agent environments](https://github.com/morluto/rea/blob/main/docs/agent-environments-quickstart.md)
