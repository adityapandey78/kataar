# Phase 1 decisions: inventory engine

Built on 2026-12-17 on branch `phase-1-inventory-engine`, committed as `701e88c` ("Phase 1: inventory engine") and
opened as pull request adityapandey78/kataar#1 against `master` (CI green after a re-run past a Docker Hub outage on
the runner). Definition of done met: fast-check property and model-based tests pass; the k6 contention test sells
exactly 500 of 500 seats to 20,000 buyers; the k6 throughput test sustains 600 holds/s per API process at p99 16 ms
on a 50,000-seat stadium (800 holds/s with two processes) with Postgres not the bottleneck. 172 tests at the commit.
Results: `docs/benchmarks/phase-1.md`.

---

## 1. Scope

**Delivered**

- **Catalog:** venues with reserved sections (rows of numbered seats) and general admission (GA) sections, events at a
  venue with ticket types that price every section, and publishing, which puts an event on sale and stocks its
  inventory.
- **Inventory:** availability per section, a seat map per section, and holds that take reserved seats and GA places
  together, all or nothing, for the event's hold time; confirm (hold to booking) and release.
- **Correctness under contention:** no seat sold twice and no GA section oversold, enforced by Postgres constraints as
  well as by the code; expired holds free by definition; protection against clock skew between API instances.
- **Security work from the module reviews:** owner/admin-only writes (`assertManager`), same-org composite foreign
  keys, trimmed names, security headers, a per-IP request limit, and two fixes found under load (per-client sign-in
  rate limits, and an API key check that no longer writes on every request).
- **Proof:** unit and property tests for every rule, a model-based test against the real API, concurrency tests, and
  two k6 load tests with committed results.

**Left out, and where it went**

| Item | Moved to | Why |
|---|---|---|
| Payment before confirm | Phase 2 | Confirm sells without payment until the checkout workflow confirms after the payment webhook |
| Tickets (issuance, QR) | Phase 3 | A booking is the sale record for now |
| Live seat map from Valkey bitsets, SSE deltas | Phase 3 | Availability reads come from Postgres for now (`ponytail:` marker) |
| Waiting room, rate limits per key | Phase 5 | The gate takes the crowd. The limits per key are in the API (`phase-5.md`, D28) |
| Event shards, cells | Phase 8 | Every inventory table is keyed by `event_id` so sharding is configuration later |
| Event close, edit, cancel; price phases; presale codes | Phase 4 closes and edits, 5.5 brings price phases | Organizer SaaS features. The rest is listed in `phase-5.5.md` |

---

## 2. High-level design

### Components

| Component | Responsibility | Code |
|---|---|---|
| `CatalogModule` | Venues, events, ticket types, publish | `apps/api/src/modules/catalog/` |
| `InventoryModule` | Stock on publish, availability, seat map, holds, confirm, release | `apps/api/src/modules/inventory/` |
| Domain rules | Pure functions, no I/O: layout validation, event rules, hold request rules, bucket planning and allocation, pricing, hold lifecycle | `apps/api/src/modules/*/domain/` |
| `DomainErrorFilter` | Maps `DomainError` to `422` and `ConflictError` to `409` with a stable `code` | `apps/api/src/common/errors/` |
| `TenantDb` | Per-org transaction; maps lost Postgres races to `409 busy.retry` | `apps/api/src/common/db/tenant-db.service.ts` |
| `ClockModule` | The `CLOCK` token: every "now" in business logic, replaceable in tests | `apps/api/src/common/clock/clock.ts` |
| HTTP protections | Security headers and the per-IP limit (Fastify hooks) | `apps/api/src/common/http/http-protections.ts` |
| `ApiKeyVerifier` | Cached API key check without a write per request | `apps/api/src/modules/auth/services/api-key-verifier.ts` |
| `permissions.ts` | `assertManager`: who may change the catalog and inventory | `apps/api/src/modules/auth/helpers/permissions.ts` |

### Module boundaries

```mermaid
flowchart LR
  subgraph catalog[CatalogModule]
    VC[VenuesController] --> VS[VenuesService]
    EC[EventsController] --> ES[EventsService]
  end
  subgraph inventory[InventoryModule]
    EIC[EventInventoryController] --> IS[InventoryService]
    EIC --> HS[HoldsService]
    HC[HoldsController] -->|release| HS
    HC -->|confirm| BS[BookingsService]
    HS & BS --> Q[repositories: row locks and shared queries]
  end
  ES -- "publish: stockEvent(tx)" --> IS
  VS --> AUD[AuditService]
  ES --> AUD
  BS --> AUD
  VS & ES & IS & HS & BS --> TDB[TenantDb]
  HS & BS --> CLK[CLOCK]
  IS --> CLK
  ES --> CLK
  TDB --> PG[(Postgres\nRLS as kataar_app)]
```

`CatalogModule` imports `InventoryModule` because publishing stocks inventory inside the same transaction; inventory
never reaches into catalog services, it only reads catalog tables in its own queries. Phase 1 had confirming and
releasing in one `HoldsService`; `BookingsService` was split from it in Phase 3 (D31).

### Flow: an event goes on sale

```mermaid
sequenceDiagram
  participant O as Organizer (API key)
  participant E as EventsService
  participant I as InventoryService
  participant P as Postgres
  O->>E: POST /v1/venues (sections, rows)
  O->>E: POST /v1/events (venue, ticket types per section)
  O->>E: POST /v1/events/:id/publish
  E->>P: BEGIN, set org, SELECT event FOR UPDATE
  E->>E: nextStatusOnPublish(draft) = on_sale
  E->>P: UPDATE events SET status, published_at
  E->>I: stockEvent(tx)
  I->>P: INSERT INTO event_seats SELECT ... FROM venue_seats JOIN event_sections
  I->>P: INSERT ga_buckets (planBuckets per GA section)
  E->>P: INSERT audit_events (event.published); COMMIT
```

### Flow: a buyer holds, then confirms

```mermaid
sequenceDiagram
  participant B as Organizer server (on behalf of a buyer)
  participant H as HoldsService, BookingsService
  participant P as Postgres
  B->>H: POST /v1/events/:id/holds {seatIds, generalAdmission}
  H->>P: BEGIN, set org
  H->>P: SELECT event (must be on_sale)
  H->>P: SELECT seats + price FOR UPDATE OF event_seats SKIP LOCKED (seat-id order)
  alt a seat is locked by another buyer or not free
    H-->>B: 409 hold.seats_unavailable {seatIds}
  end
  H->>P: INSERT holds (total, currency, seat_ids, expires_at)
  H->>P: UPDATE event_seats SET held
  loop each GA line
    H->>P: one random bucket that fits, FOR UPDATE SKIP LOCKED
    opt none fits
      H->>P: all buckets of the section FOR UPDATE (id order), spread the quantity
    end
    H->>P: INSERT hold_ga_items
  end
  H->>P: COMMIT
  H-->>B: 201 {id, expiresAt, totalMinor, ...}
  B->>H: POST /v1/holds/:id/confirm
  H->>P: BEGIN, SELECT hold FOR UPDATE, read now, assertConfirmable
  H->>P: INSERT bookings; UPDATE event_seats SET sold WHERE seat in seat_ids AND hold_id = this hold
  alt fewer seats sold than the hold took
    H-->>B: 409 hold.expired (transaction rolled back)
  end
  H->>P: GA buckets held -> sold; hold confirmed; audit booking.created; COMMIT
  H-->>B: 200 booking
```

---

## 3. Low-level design

### 3.1 Data model

```mermaid
erDiagram
  venues ||--o{ venue_sections : has
  venue_sections ||--o{ venue_seats : "has (reserved)"
  venues ||--o{ events : hosts
  events ||--o{ ticket_types : sells
  events ||--o{ event_sections : prices
  venue_sections ||--o{ event_sections : "priced as"
  ticket_types ||--o{ event_sections : "price of"
  events ||--o{ event_seats : stocks
  venue_seats ||--o{ event_seats : "one per event"
  events ||--o{ ga_buckets : stocks
  events ||--o{ holds : has
  holds ||--o{ hold_ga_items : takes
  ga_buckets ||--o{ hold_ga_items : "taken from"
  holds ||--o| bookings : "becomes"
```

Every table has `org_id` (`tenantOrgId()`, cascade on organization delete) and the `tenant_isolation` RLS policy from
Phase 0. Ids are `uuidv7()`, so ordering by id is ordering by creation.

**Catalog** (`apps/api/src/common/db/schema/catalog.ts`)

| Table | Key columns | Constraints and indexes | Why |
|---|---|---|---|
| `venues` | `name`, `timezone`, `capacity` | `UNIQUE (org_id, id)` | The composite unique key is the target of same-org foreign keys |
| `venue_sections` | `venue_id`, `name`, `kind` (`reserved`, `general_admission`), `capacity` | `UNIQUE (org_id, id)`, `UNIQUE (venue_id, name)`, `CHECK capacity > 0` | GA sections carry their capacity; reserved ones the sum of their seats |
| `venue_seats` | `section_id`, `row_label`, `seat_number` | `UNIQUE (section_id, row_label, seat_number)` | One physical seat. No label column: the seat map shows row and number |
| `events` | `venue_id`, `name`, `starts_at`, `status` (`draft`, `on_sale`, `closed`), `hold_ttl_seconds`, `max_tickets_per_hold`, `published_at` | FK `(org_id, venue_id)` to `venues (org_id, id)` (`events_venue_same_org_fk`); `UNIQUE (org_id, id)`; `CHECK hold_ttl_seconds BETWEEN 60 AND 3600`; `CHECK max_tickets_per_hold BETWEEN 1 AND 50`; index `(org_id)` | Hold policy lives on the event so each on-sale can tune it |
| `ticket_types` | `event_id`, `name`, `price_minor` (bigint), `currency` | `UNIQUE (event_id, name)`, `CHECK price_minor >= 0`, `CHECK currency ~ '^[A-Z]{3}$'` | Prices in integer minor units (paise) |
| `event_sections` | `event_id`, `section_id`, `ticket_type_id` | PK `(event_id, section_id)`; FK `(org_id, section_id)` to `venue_sections (org_id, id)` | Exactly one price per section per event (PK) |

**Inventory** (`apps/api/src/common/db/schema/inventory.ts`)

| Table | Key columns | Constraints and indexes | Why |
|---|---|---|---|
| `event_seats` | `event_id`, `seat_id`, `section_id`, `ticket_type_id`, `status` (`available`, `held`, `sold`), `hold_id`, `hold_expires_at`, `booking_id` | **PK `(event_id, seat_id)` is the only index.** `CHECK (status = 'held') = (hold_id IS NOT NULL AND hold_expires_at IS NOT NULL)`; `CHECK (status = 'sold') = (booking_id IS NOT NULL)`; fillfactor 70 | The only place a seat's state lives. One row per event and seat with one `booking_id`, so a seat cannot be sold twice even by buggy code |
| `ga_buckets` | `event_id`, `section_id`, `ticket_type_id`, `bucket_number`, `capacity`, `held`, `sold` | `UNIQUE (event_id, section_id, bucket_number)`; `CHECK held >= 0 AND sold >= 0 AND held + sold <= capacity`; fillfactor 50 | GA capacity split across rows so buyers update different rows; the check makes overselling impossible |
| `holds` | `event_id`, `status` (`active`, `confirmed`, `released`, `expired`), `total_minor`, `booking_fee_minor` (`phase-5.md`, D36), `currency`, `seat_ids uuid[]`, `expires_at`, `created_at` | FK `(org_id, event_id)` to `events (org_id, id)`; index `(event_id, buyer_id)` (`phase-5.md`, D26); partial index `(expires_at) WHERE status = 'active'` | Priced when placed; remembers its seats so confirm and release find them without an index on `event_seats.hold_id` |
| `hold_ga_items` | `hold_id`, `bucket_id`, `event_id`, `quantity` | PK `(hold_id, bucket_id)`; `CHECK quantity > 0` | Which buckets a hold took places from; kept after confirm as the booking's GA record |
| `bookings` | `event_id`, `hold_id`, `total_minor`, `currency`, `created_at` | `UNIQUE (hold_id)`; index `(event_id)` | One booking per hold; the sold seats point back with `event_seats.booking_id` |

Migrations: `apps/api/drizzle/0001_catalog_and_inventory.sql` (tables), `0002_hold_totals.sql` (hold total, currency,
seat count), `0003_hot_seat_updates.sql` (hand-written: drop the `hold_id` index, fillfactor, `seat_ids` replaces
`seat_count`), `0004_seats_primary_key_only.sql` (drop the section index).

### 3.2 State machines

```mermaid
stateDiagram-v2
  [*] --> active: place
  active --> confirmed: confirm (before expires_at, every seat still held by it)
  active --> released: release
  active --> expired: reclaim (expires_at passed, a GA section looked sold out)
  confirmed --> [*]
  released --> [*]
  expired --> [*]
```

A hold that is `active` but past `expires_at` behaves as expired everywhere: its seats count as free, confirm refuses
it, and release or reclaim tidy it up later. Release of a `released` or `expired` hold does nothing; release of a
`confirmed` hold is `409 hold.already_confirmed` (`releaseAction` in `domain/hold-lifecycle.ts`).

```mermaid
stateDiagram-v2
  [*] --> available: publish
  available --> held: hold
  held --> available: release or reclaim
  held --> held: re-held by a new hold after expiry
  held --> sold: confirm
  sold --> [*]
```

`isSeatFree(seat, now)`: `available` is free; `held` is free when `hold_expires_at <= now`; `sold` never is.

Event: `draft --publish--> on_sale`. `closed` exists in the enum for Phase 5; nothing sets it yet.

### 3.3 Algorithms

**Create venue** (`VenuesService.create`)

1. `assertManager`, then `validateVenueLayout` (section names unique case-insensitively, reserved sections need rows,
   row labels unique, 1 to 200 seats per row, GA capacity at least 1, venue at most 200,000 people).
2. One tenant transaction: insert the venue, each section, and for reserved sections the expanded seats
   (`planSeats`, numbered from 1 per row), 5,000 seats per insert to stay under Postgres's 65,535 parameters.
3. Audit `venue.created`.

**Create event** (`EventsService.create`)

1. `assertManager`; `assertStartsInFuture`; `validateEventSettings` (defaults: hold TTL 480 s, 10 tickets per hold;
   ranges 60 to 3600 s and 1 to 50).
2. In the transaction, load the venue (RLS hides other orgs' venues), then `validateTicketTypes`: at least one type,
   unique names, non-negative integer prices, ISO 4217 currency, one currency per event, every venue section priced
   exactly once, no unknown sections.
3. Insert the event as `draft`, each ticket type and its `event_sections` rows. Audit `event.created`.

**Publish and stock** (`EventSalesService.publish`, `InventoryService.stockEvent`)

1. Lock the event row `FOR UPDATE`, so two concurrent publishes cannot both see `draft`.
2. `nextStatusOnPublish`: only `draft` may go `on_sale`, else `409 event.not_draft`.
3. One `INSERT INTO event_seats ... SELECT FROM venue_seats JOIN event_sections` copies every reserved seat with its
   ticket type, without sending seat ids through the application.
4. For each GA section, `planBuckets(capacity)` (section 3.4) and insert the bucket rows.
5. Audit `event.published`, all in one transaction.

**Place a hold** (`HoldsService.place` and `placeOnce`)

1. `assertManager`. Read `now` from `CLOCK`.
2. In a tenant transaction, load the event; `404` if not visible, `409 hold.event_not_on_sale` unless `on_sale`.
3. `normalizeHoldRequest`: no duplicate seats or sections, quantities whole and at least 1, at least one ticket, at
   most `max_tickets_per_hold`; seat ids sorted.
4. `lockFreeSeats`: select the requested seat rows with their ticket price, ordered by `seat_id`,
   `FOR UPDATE OF event_seats SKIP LOCKED`. A requested seat missing from the result is either locked by another
   buyer right now (taken) or not part of the event (`422 hold.unknown_seat`, checked with a second plain query). Any
   locked seat that `isSeatFree` rejects is taken. Taken seats: `409 hold.seats_unavailable` with their ids.
5. `gaPriceLines`: the price of each GA section from its buckets' ticket type; a section that is not GA in this event
   is `422 hold.unknown_section`.
   Then the tickets of a type that is sold in batches are taken from its batch, type by type, because what they cost depends on it (Phase 5.5, D2 and D3).
6. `holdTotal`: sum in BigInt, one currency, refuse totals above `Number.MAX_SAFE_INTEGER`.
7. Insert the hold with `seat_ids`, total, currency and `expires_at = now + hold_ttl_seconds`; mark the seats `held`.
8. For each GA line, by section id: **fast path** `takeFromOneBucket`, one random bucket with enough room, `FOR UPDATE SKIP LOCKED`,
   increment `held`. If none: **slow path** `takeAcrossBuckets`, lock every bucket of the section `FOR UPDATE` in id
   order (waiting, never skipping), `allocateAcrossBuckets` greedily, or `409 hold.sold_out` with the section id.
   Insert `hold_ga_items`.
9. Commit and return `201` with the hold.
10. If the whole attempt failed with `hold.sold_out`, run `reclaimExpiredHolds` in its own transaction and, if it took
    any hold back, try again, twice at most. The same when a batch has too few tickets and some of its are in holds that ran out.

**Reclaim expired holds** (`reclaimExpiredHolds`)

1. Select up to 100 `active` holds of the event with `expires_at <= now`, ordered by id, `FOR UPDATE SKIP LOCKED`
   (two reclaimers take different holds; a hold being confirmed is skipped).
2. `freeHeldInventory`: seats among their `seat_ids` that still carry one of their ids go back to `available`
   (`seatsStillHeldBy`, so a seat re-held by a newer hold is untouched); then tickets go back to their batch, by type,
   batch and bucket (Phase 5.5, D3); then GA places, by section and bucket id.
3. Mark them `expired`.

**Confirm** (`BookingsService.confirm`)

1. `assertManager`. Lock the hold `FOR UPDATE` (`404` if not visible).
2. Read `now` **after** the lock (the lock may have been waited for), then `assertConfirmable`: `active` and not
   expired, else `409 hold.expired` or `409 hold.not_active`.
3. Insert the booking (unique per hold).
4. Mark sold the seats that are in `seat_ids` **and still carry this hold's id**. If fewer rows changed than the hold
   took, `409 hold.expired` and the transaction rolls back (section D9).
5. Move each bucket's places from `held` to `sold`; mark the hold `confirmed`; audit `booking.created`.

**Release** (`HoldsService.release`): lock the hold; `releaseAction` decides `free_inventory` (active) or `nothing`
(released, expired) or `409` (confirmed); free inventory as in reclaim; mark `released`; `204`.

### 3.4 General admission buckets

`planBuckets(capacity)`: `count = min(64, ceil(capacity / 250))`, then split the capacity as evenly as possible
(the first `capacity % count` buckets get one extra). 300 places make 2 buckets of 150; 502 make 3 of 168, 167, 167;
anything above 16,000 is capped at 64 buckets.

`allocateAcrossBuckets(available, quantity)`: take from each bucket in the given order until the quantity is met,
or return null if the section has too few places.

Lock order everywhere (hold, confirm, free, refund) is section id, then bucket id, so two transactions can never wait
for each other in a cycle. Until 2026-12-25 a hold took the sections as the buyer named them: of 80 buyers who named
two sections in opposite order, 72 read "try again" (`inventory-concurrency.test.ts`).

### 3.5 Errors

`DomainError(code, message, details?)` answers `422`; its subclass `ConflictError` answers `409`. Body:
`{ statusCode, code, message, details? }`. DTO shape errors are `400` from the validation pipe. Lost Postgres races
(`40P01` deadlock, `40001` serialization failure, `55P03` lock not available), found anywhere in the error's `cause`
chain, become `409 busy.retry` in `TenantDb.withTenant`.

### 3.6 Routes

| Route | Who | Success | Errors |
|---|---|---|---|
| `POST /v1/venues` | Owner, admin or API key | `201` venue with sections | `400` shape; `403` member; `422 venue.no_sections`, `venue.section_name_required`, `venue.duplicate_section`, `venue.invalid_capacity`, `venue.section_without_rows`, `venue.duplicate_row`, `venue.invalid_row_size`, `venue.too_large` |
| `GET /v1/venues/:id` | Any principal of the org | `200` | `404` |
| `POST /v1/events` | Owner, admin or API key | `201` draft event with ticket types | `400`; `403`; `404` venue; `422 event.starts_in_past`, `event.invalid_hold_ttl`, `event.invalid_max_tickets`, `event.invalid_person_limit`, `event.no_ticket_types`, `event.duplicate_ticket_type`, `event.invalid_price`, `event.invalid_currency`, `event.ticket_type_without_sections`, `event.mixed_currencies`, `event.unknown_section`, `event.section_assigned_twice`, `event.section_unassigned` |
| `GET /v1/events/:id` | Any principal | `200` | `404` |
| `POST /v1/events/:id/publish` | Owner, admin or API key | `200` event on sale | `403`; `404`; `409 event.not_draft` |
| `GET /v1/events/:eventId/availability` | Any principal | `200 { eventId, sections: [{ sectionId, kind, capacity, available }] }` | `404` |
| `GET /v1/events/:eventId/seats?sectionId=` | Any principal | `200 { seats: [{ seatId, rowLabel, seatNumber, available }] }` | `400` bad uuid; `404` |
| `POST /v1/events/:eventId/holds` | Owner, admin or API key | `201 { id, status, expiresAt, eventId, totalMinor, bookingFeeMinor, currency, seatIds, generalAdmission }` | `400` shape (at most 50 seat ids, 20 GA lines); `403`; `404`; `409 hold.event_not_on_sale`, `hold.seats_unavailable`, `hold.sold_out`, `busy.retry`; `422 hold.duplicate_seat`, `hold.duplicate_section`, `hold.invalid_quantity`, `hold.empty`, `hold.too_many_tickets`, `hold.unknown_seat`, `hold.unknown_section`, `pricing.overflow` |
| `POST /v1/holds/:id/confirm` | Owner, admin or API key | `200` booking with seat ids and GA quantities per section | `403`; `404`; `409 hold.expired`, `hold.not_active`, `busy.retry` |
| `DELETE /v1/holds/:id` | Owner, admin or API key | `204` | `403`; `404`; `409 hold.already_confirmed` |

Every mutating route also accepts `Idempotency-Key` (Phase 0).

### 3.7 HTTP protections

- **Headers on every response** (Fastify `onSend`): `content-security-policy: default-src 'none'; frame-ancestors
  'none'`, `cross-origin-resource-policy: same-site`, `referrer-policy: no-referrer`, `x-content-type-options:
  nosniff`, `x-frame-options: DENY`, and `strict-transport-security` in production only.
- **Per-IP limit** (Fastify `onRequest`): Valkey key `ratelimit:ip:<address>` (an IPv6 /64 counts as one address since Phase 5), `INCR` plus `EXPIRE NX 60` in one
  `MULTI` (`incrementWithExpiry`), so the window is fixed from the first hit. Over the limit: `429 { code:
  'rate_limited' }` with `Retry-After` from the key's TTL. `/healthz` and `/readyz` are exempt. A Valkey error, or no
  connection to it, lets the request through at once (fail open) and logs a warning. Since Phase 5 each API key has the same allowance once more, in
  `PrincipalGuard`: see D28 in `phase-5.md`.
- **Sign-in limits** (Better Auth's own, per client, stored in Valkey): on outside the test environment. The bridge
  sets `x-kataar-client-ip` from Fastify's `request.ip`, overwriting any client copy, and Better Auth reads only that
  header (`advanced.ipAddress.ipAddressHeaders`).

### 3.8 Configuration

| Setting | Default | Where |
|---|---|---|
| `RATE_LIMIT_PER_MINUTE` | 1200 per client address and per API key; 0 turns both off (load tests, test suite) | `apps/api/src/config/env.ts` |
| Hold TTL | 480 s (range 60 to 3600) | per event |
| Tickets per hold | 10 (range 1 to 50) | per event |
| Tickets per person | No limit in the API, 10 in the organizer's form (from the number per hold to 50) | per event, since Phase 5 |
| Seat ids per hold request | 50 | `PlaceHoldDto` |
| GA lines per hold request | 20 | `PlaceHoldDto` |
| GA bucket target, maximum | 250 places, 64 buckets | `domain/ga-buckets.ts` |
| Reclaim batch | 100 holds | `holds.service.ts` |
| API key cache | 10 s | `api-key-verifier.ts` |
| Venue limits | 200 seats per row, 200,000 per venue, 100 sections, 500 rows per section | `seat-layout.ts`, `create-venue.dto.ts` |

---

## 4. Decisions

### D1. A venue is sections of rows of seats; an event prices every section exactly once

- **Context:** reserved seating and standing areas coexist in most Indian venues (stadium stands and a floor); prices
  attach to areas, not to individual seats, in the common case.
- **Decision:** `venue_sections` of kind `reserved` (rows of numbered seats in `venue_seats`) or `general_admission`
  (a capacity). An event maps each section to one ticket type through `event_sections`, whose primary key
  `(event_id, section_id)` makes a second price for a section impossible. One currency per event.
- **Alternatives considered:** price per seat (huge payloads, rarely needed); seat geometry now (PLAN.md wants it for
  the PixiJS map in Phase 3, not needed to sell; added there, see `phase-3.md` D23).
- **Consequences:** a section cannot be split into price zones yet. Validation lives in pure functions
  (`seat-layout.ts`, `event-sections.ts`) with DTOs checking only shape and size.
- **Revisit when:** organizers ask for price tiers inside a section or presale codes (Phase 5).

### D2. Same-org composite foreign keys wherever a client sends an id

- **Context:** RLS stops a tenant from reading or writing another tenant's rows, but a plain foreign key check does
  not run through RLS: an organization could create an event that points at another organization's venue id if code
  forgot to check.
- **Decision:** referenced tables have `UNIQUE (org_id, id)`, and client-supplied references are composite:
  `events (org_id, venue_id)`, `event_sections (org_id, section_id)`, `holds (org_id, event_id)`.
- **Alternatives considered:** checking ownership in code only (one forgotten check is a cross-tenant link).
- **Consequences:** an extra unique index on referenced tables. Server-generated references (bucket to section during
  stocking) keep plain foreign keys.
- **Revisit when:** never; it is cheap.

### D3. Stock inventory at publish, inside the publish transaction

- **Context:** a draft can change freely; once on sale, inventory rows must exist before the first hold.
- **Decision:** publish locks the event row, flips `draft` to `on_sale`, inserts one `event_seats` row per reserved
  seat with a single `INSERT ... SELECT`, inserts GA buckets, and audits, all in one transaction.
- **Alternatives considered:** create seat rows on first touch (concurrent first touches race; availability is
  unknown); stock asynchronously (an event on sale without inventory).
- **Consequences:** publishing a 50,000-seat stadium writes 50,000 rows in one statement (fast in practice). Right
  after publish, planner statistics do not know the new rows (see D18).
- **Revisit when:** venues exceed a few hundred thousand seats, or events need re-stocking after edits (Phase 5).

### D4. The seat row is the only record of a seat's sale, guarded by constraints

- **Context:** "never oversell" must hold even if application code has a bug.
- **Decision:** one `event_seats` row per event and seat, `status` plus `hold_id`/`hold_expires_at` plus `booking_id`,
  and CHECK constraints tying `held` to a hold and `sold` to a booking. No separate `booking_seats` table.
- **Alternatives considered:** a `booking_seats` table with a partial unique index (two places that must agree);
  application-level checks only.
- **Consequences:** selling a seat twice would require two bookings on one row, which the single column makes
  impossible. Since Phase 2 (`0006_integrity_fixes.sql`), `booking_id` is also a foreign key to `bookings`.
- **Revisit when:** a seat needs history beyond its current state (the audit trail and bookings cover it today).

### D5. Holds lock seats with `FOR UPDATE SKIP LOCKED`, in seat-id order, all or nothing

- **Context:** at an on-sale, thousands of buyers want the same front-row seats at the same instant. With plain
  `FOR UPDATE`, each would queue behind the row lock, holding a connection, only to find the seat taken.
- **Decision:** lock the requested seat rows `FOR UPDATE ... SKIP LOCKED`, sorted by seat id. A seat locked by someone
  else right now counts as taken and the request fails fast with `409 hold.seats_unavailable`. Everything in a hold
  (seats and GA places) is taken in one transaction or not at all.
- **Alternatives considered:** `FOR UPDATE` with waiting (queues and connection exhaustion under a rush); `NOWAIT`
  (errors instead of an answer, and a mid-statement failure); a single conditional `UPDATE ... WHERE status =
  'available'` per seat (works for one seat, but multi-seat all-or-nothing then needs the same locking anyway).
- **Consequences:** a buyer can be told "taken" for a seat whose other buyer then fails; they retry. Sorting by seat id
  is belt and braces: with `SKIP LOCKED` nobody waits for a seat, but ordered locking keeps any future waiting path
  deadlock-free.
- **Revisit when:** buyers complain about false "taken" answers (unlikely at on-sale contention, where the seat is
  almost always really taken).

### D6. An expired hold is free by definition; no sweeper is needed for correctness

- **Context:** a sweeper that frees expired holds can lag, crash or be slow under load; correctness must not depend on
  it.
- **Decision:** every read and every hold treats a seat whose hold passed `hold_expires_at` as available
  (`isSeatFree`, and the availability query). A new hold simply overwrites the expired seat's `hold_id`. Old holds stay
  `active` in the table until released, reclaimed or (later) swept.
- **Alternatives considered:** a cron that flips expired seats back (correctness then depends on its timing).
- **Consequences:** stale `active` holds accumulate; GA places of expired holds stay counted as held until a reclaim
  (D7). Confirm must re-check that the seats are still its own (D9).
- **Revisit when:** the worker app exists (a sweeper for cleanup and notifications, PLAN.md section 3.1).

### D7. General admission capacity is split into buckets, with a fast and a slow path

- **Context:** a single counter row per GA section would serialize every buyer of that section on one row lock.
- **Decision:** `planBuckets` splits capacity into up to 64 rows of about 250 places with `CHECK held + sold <=
  capacity`. The fast path picks one random bucket that fits the whole quantity, skip-locked, so concurrent buyers
  spread over rows. Near sell-out, when no single unlocked bucket fits, the slow path locks every bucket of the section
  in id order, waits, and spreads the quantity across what is left. If the section looks sold out, the request reclaims
  expired holds (up to 100) in a separate transaction and retries, twice at most. Sections are always taken in the order of their ids (Phase 5.5).
- **Alternatives considered:** one row (hot row); Valkey counters (fast, but then Postgres is no longer the truth and
  the CHECK guarantee is lost); always spreading across buckets (every buyer would lock every bucket).
- **Consequences:** near sell-out the slow path serializes buyers of that section, which is acceptable because few
  places remain. Availability for GA counts expired holds until a reclaim runs (marked `ponytail:` in
  `inventory.service.ts`).
- **Revisit when:** buckets "rebalance as they drain" (PLAN.md 3.1) proves necessary under load, or the Phase 3 bitset
  and counter cache arrives.

### D8. Price the hold when it is placed, in integer minor units, exactly

- **Context:** a buyer must pay what they were shown, even if the organizer edits prices afterwards; money must never
  be rounded by floating point.
- **Decision:** the hold stores `total_minor` and `currency`. `holdTotal` sums `price × quantity` in BigInt, refuses
  mixed currencies, and refuses totals above `Number.MAX_SAFE_INTEGER` (`422 pricing.overflow`). Prices are read in
  the same queries that lock seats and find GA sections, so pricing costs no extra round trip.
- **Alternatives considered:** price at confirm (price can change between hold and pay); decimal strings (heavier,
  and minor units are what payment gateways use).
- **Consequences:** JSON carries numbers, safe up to 2^53 paise (about 90 trillion rupees).
- **Revisit when:** taxes or discounts join the total. The buyer's booking fee did not: it stands beside it in `booking_fee_minor`
  (`phase-5.md`, D36), so the total stays what the organizer sells for.

### D9. A hold remembers its seats, and confirm proves it still owns all of them

- **Context:** each API instance reads time from its own clock. If instance A's clock runs ahead, it can see a hold as
  expired and sell one of its seats to a new buyer, while instance B, with a correct clock, still lets the original
  buyer confirm. Without a check, B would create a booking whose seat belongs to someone else.
- **Decision:** holds store `seat_ids`. Confirm marks sold only seats that are in `seat_ids` and still carry this
  hold's id, and rolls back with `409 hold.expired` if the count is short. Confirm reads `now` only after it has the
  hold's row lock.
- **Alternatives considered:** database time (`now()`) for every decision (tests could no longer move time with the
  injected clock, and skew would move to the database host instead of disappearing); a seat count column (it was the
  first version, `seat_count`, replaced by `seat_ids` in D18 because the ids are also needed to find the seats).
- **Consequences:** a correctness check that does not depend on clocks agreeing. The test
  `clock skew between API instances` reproduces the scenario with the injected clock.
- **Revisit when:** never; it is the safety net for D6.

### D10. A small explicit lifecycle, with idempotent release

- **Context:** clients retry, and releases arrive after expiry.
- **Decision:** `active` to `confirmed`, `released` or `expired`, decided by pure functions (`assertConfirmable`,
  `releaseAction`) with `switch` statements over the status. Releasing twice is a no-op; releasing a confirmed hold is
  a conflict.
- **Alternatives considered:** booleans on the hold (`is_released`, `is_confirmed`) that can contradict each other.
- **Consequences:** every state is visible in one enum column; the model-based test checks the transitions.
- **Revisit when:** Phase 2 adds checkout states around payment (they wrap holds rather than change this machine).

### D11. Business rule errors carry stable codes: 422 for a broken rule, 409 for a state clash

- **Context:** API clients (organizer servers, later agents) need machine-readable reasons, and the two kinds of
  failure call for different client behavior.
- **Decision:** `DomainError` (`422`) for requests that can never succeed as sent; `ConflictError` (`409`) for valid
  requests that clash with current state and may succeed later or with other input. Codes are dotted
  (`hold.seats_unavailable`) and `details` carries ids. DTOs reject malformed input with `400` before any rule runs.
- **Alternatives considered:** Nest's built-in exceptions in domain code (couples rules to HTTP); one `400` for
  everything.
- **Consequences:** domain functions stay framework-free and unit-testable.
- **Revisit when:** an OpenAPI error schema is generated (Phase 5 SDK).

### D12. Lost races become `409 busy.retry`

- **Context:** even with ordered locks, Postgres can abort a transaction (deadlock, serialization failure, lock
  timeout). Those are not server bugs; the same request will likely succeed if retried.
- **Decision:** `TenantDb.withTenant` walks the error's `cause` chain for codes `40P01`, `40001`, `55P03` and throws
  `ConflictError('busy.retry')`.
- **Alternatives considered:** retrying inside the server (hides contention, multiplies load during a rush); a `500`
  (alerts on normal contention).
- **Consequences:** clients see a clear retryable answer. The idempotency layer lets go of the key after this
  `409`, so the same request may be sent again under the same key. The SDK does that by itself.
- **Revisit when:** lost races show up in metrics at on-sale volume.

### D13. Only owners, admins and the org's API keys change the catalog and inventory

- **Context:** the first review found that any member could place, confirm and release holds.
- **Decision:** `assertManager(principal)` at the start of every write: API keys pass (the org's own server), users
  pass with role `owner` or `admin` (`MANAGER_ROLES`, shared with API key management), members get `403`. Reads are
  open to every principal of the org.
- **Alternatives considered:** a policy library or per-route decorators (more machinery for one rule).
- **Consequences:** one switch statement to audit. Every key has full rights (`ponytail:` marker).
- **Revisit when:** scoped keys or custom roles are needed (Phase 5).

### D14. Time comes from an injected clock

- **Context:** expiry, skew and reclaim logic must be tested without sleeping.
- **Decision:** a `CLOCK` token (`apps/api/src/common/clock/clock.ts`) used by every service that decides on time;
  tests replace it with `TestClock`, which can `advance(seconds)`, also backwards.
- **Alternatives considered:** fake timers (do not move Postgres or the HTTP layer); `now()` in SQL (see D9).
- **Consequences:** the model-based test jumps 60, 300 or 500 seconds between commands.
- **Revisit when:** never.

### D15. Security headers and a per-IP request limit at the origin

- **Context:** the ASVS level 2 review asked for rate limits and safe response headers; the edge Gate (Phase 4) does
  not exist yet.
- **Decision:** Fastify hooks add strict headers to every response and limit each client address to
  `RATE_LIMIT_PER_MINUTE` requests per fixed 60 s window in Valkey; health checks are exempt; a Valkey failure lets
  traffic through.
- **Alternatives considered:** `@fastify/helmet` and `@fastify/rate-limit` (two dependencies for about 40 lines with
  the exact behavior we want); failing closed (a cache outage would take the API down).
- **Consequences:** behind a load balancer, Fastify's `trustProxy` must be set or every client shares the balancer's
  address. A limit for each API key came in Phase 5 (`phase-5.md`, D28).
- **Revisit when:** the API sits behind a proxy.

### D16. The auth library sees the client address only through a header the bridge controls

- **Context:** found in the API log during load tests: Better Auth could not determine a client IP and fell back to one
  shared bucket, so one attacker could lock every user out of sign-in. Worse, its default trusts `X-Forwarded-For`, so
  an attacker could send a new made-up address on every password guess and never be limited.
- **Decision:** the bridge always sets `x-kataar-client-ip` to Fastify's `request.ip`, overwriting any value the client
  sent, and Better Auth is configured to read only that header. Better Auth's own rate limit is on everywhere except
  the test environment.
- **Alternatives considered:** setting `X-Forwarded-For` ourselves (ambiguous with proxies that append to it);
  `trustedProxies` (needs a proxy in front, which local and the current setup do not have).
- **Consequences:** sign-in limits are per real client. Correct behind a proxy only once `trustProxy` is configured
  (same note as D15).
- **Revisit when:** the API runs behind a load balancer.

### D17. API keys are verified from a short in-process cache, without a write per request

- **Context:** the first throughput run showed every request of one organizer's key updating the same `apikey` row
  (`last_request`), so all of that key's traffic queued on one row lock.
- **Decision:** `ApiKeyVerifier` hashes the key with the library's hasher, looks it up by hash, checks `enabled` and
  `expires_at`, and caches the result for 10 seconds per key hash. Concurrent requests share one lookup. A miss is
  never cached (a key created a moment later must work). `last_request` is written only on a cache refresh. Revoking a
  key clears this instance's cache.
- **Alternatives considered:** Better Auth's `verifyApiKey` (the per-request write); a Valkey cache (another network
  hop on the hot path, and revocation still needs invalidation).
- **Consequences:** on other API instances a revoked key works for up to 10 seconds. Marked: `ponytail: the cache lives
  in this process, so on other instances a revoked key keeps working for up to 10 s; broadcast revocations over Valkey
  pub/sub once more than one API instance runs.` Per-key usage limits and permissions from the library are not used;
  if they ever are, this verifier must check them.
- **Revisit when:** more than one API instance runs in production.

### D18. `event_seats` keeps only its primary key; hot tables leave room on each page

- **Context:** two causes from the load test (`docs/benchmarks/phase-1.md`). First, an index on `hold_id` meant every
  hold and release changed an indexed column, which forbids Postgres's in-place (HOT) updates, so each update also
  wrote index entries. Second, right after publish the planner had no statistics for the new event, and with a second
  index starting with `event_id` (the section index) it chose that index and read all 50,000 seats of the event on
  each hold (1,131 buffers, 15 ms) instead of two rows by primary key (14 buffers, 0.2 ms).
- **Decision:** drop both secondary indexes; the primary key `(event_id, seat_id)` is the only index. Holds store
  `seat_ids`, so confirm, release and reclaim find their seats by primary key. `event_seats` gets fillfactor 70 and
  `ga_buckets` fillfactor 50, so an updated row usually fits on its own page.
- **Alternatives considered:** keep the indexes and `ANALYZE` after publish (fixes the plan but not the HOT problem,
  and adds a step to forget); hint the planner (Postgres has no hints without extensions).
- **Consequences:** 100% of seat updates were HOT during the runs. Section-wide reads (seat map, availability) scan the
  event's primary key range, which is fine for a cold read and is moving to Valkey anyway (Phase 3).
- **Revisit when:** a query needs seats by hold or by section on a hot path.

### D19. Venues are written in one transaction, in chunks of 5,000 seats

- **Context:** a venue is useless half-written; a 200,000-seat insert must stay under Postgres's 65,535 bind
  parameters per statement.
- **Decision:** one transaction per venue, 5,000 seats (4 columns each) per insert statement.
- **Alternatives considered:** a background import job (needed only for much larger venues); `COPY` (no typed builder,
  and not needed at this size).
- **Consequences:** a maximum venue takes a few seconds in one request. Marked: `ponytail: a whole venue is written in
  one transaction (up to 200k seats, a few seconds); move large imports to a background job when organizers upload
  venues bigger than that.`
- **Revisit when:** that trigger.

### D20. Names are trimmed before validation

- **Context:** the first review found that a name of spaces passed `@Length(1, ...)`.
- **Decision:** a `@Trim()` class-transformer decorator on every name and label field, applied before validation.
- **Alternatives considered:** a regex on every field (repetitive); trimming in services (validation would already have
  passed).
- **Consequences:** stored names never carry stray spaces; blank names are `400`.
- **Revisit when:** never.

### D21. Test strategy: rules first, then the real system, then models and load

- **Context:** the engineering bar requires a failing test before code, and the phase's promise (never oversell) is
  about interleavings that example tests rarely reach.
- **Decision:**
  - Pure domain rules (`*.spec.ts`) with examples and fast-check properties (for example: `planBuckets` always sums to
    the capacity and never exceeds 250 per bucket below the 64-bucket cap).
  - e2e tests through the real HTTP stack and Postgres for every route, error code, permission and tenancy rule.
  - Concurrency tests firing many requests at once at the real API.
  - A model-based test (`fc.commands`): random sequences of place, confirm, release and clock jumps against the real
    API, with a deliberately simple in-memory model predicting every answer and the full seat-by-seat and GA
    availability checked after each step. fast-check shrinks any failure to a minimal sequence.
  - k6 load tests for contention and throughput.
- **Alternatives considered:** only example-based tests (miss interleavings); a model test against the service layer
  with a mocked database (would not exercise locking or constraints).
- **Consequences:** the model test was checked against planted bugs: "expired seat holds never freed" shrank to
  "place one seat, advance 500 s", and "release does not return GA places" shrank to "place one standing place,
  release it".
- **Revisit when:** checkout (Phase 2) joins the model.

### D22. Load-test method: k6 in Docker, open model for throughput, closed model for contention

- **Context:** the DoD asks for two different things: correctness under a crowd, and the latency a given arrival rate
  produces.
- **Decision:** `load/contention.js` uses a closed model (`shared-iterations`, 1,000 virtual users sharing 20,000
  iterations, arrivals spread over 5 s) and asserts exactly 500 bookings and zero unexpected answers.
  `load/throughput.js` uses an open model (`constant-arrival-rate` steps), holds two random seats and releases them,
  and asserts per step p99 < 50 ms, zero failures and zero dropped iterations. Buyers pick from a 5,000-seat random
  sample (k6 copies setup data into every virtual user). `API_URLS` spreads buyers over several API processes.
  `pg_stat_statements` is enabled in the dev database for per-statement timings.
- **Alternatives considered:** a closed model for throughput (it slows its own arrival rate when the server slows, so
  it under-reports latency); load tests from the host through Docker Desktop's port forwarder for multi-process runs
  (the forwarder became the bottleneck: four processes stalled near 1,200 requests/s while each sat at 45% CPU).
- **Consequences:** numbers are a laptop baseline with k6, Postgres and the API sharing 12 cores. The 5k holds/s target
  is per event shard on real hardware (Phase 8).
- **Revisit when:** staging exists.

### D23. Keep the query builder for now, and record its cost

- **Context:** a CPU profile at 500 holds/s showed the API process 62% idle, and about 40% of its busy time in drizzle
  building SQL strings per call. Drizzle's prepared statements bind to the pool, not to our per-tenant transaction, so
  they do not help.
- **Decision:** keep drizzle for readability; scale with API processes (two processes reached 800 holds/s). Marked:
  `ponytail: drizzle builds every statement's SQL per call, about 40% of busy API CPU on the hold path
  (docs/benchmarks/phase-1.md); move hold and release to hand-written SQL once API CPU, not Postgres, limits a shard.`
- **Alternatives considered:** rewriting the hot path in raw `pg` now (less readable, and Postgres has headroom).
- **Consequences:** about 600 holds/s per process on the laptop.
- **Revisit when:** that trigger.

---

## 5. Concepts

### `SELECT ... FOR UPDATE SKIP LOCKED`

`FOR UPDATE` locks the selected rows until the transaction ends; another transaction that wants the same rows waits.
`SKIP LOCKED` changes that: rows already locked by someone else are silently left out of the result. It turns "wait in
line for this seat" into "this seat is being taken, move on", which is what a rush needs. It is also the standard way
to build job queues in Postgres: each worker grabs rows nobody else holds.

### Lock ordering and deadlocks

A deadlock needs two transactions each holding a lock the other wants. If every transaction that locks several rows
locks them in the same global order (here: seat id, bucket id), a cycle cannot form. Postgres still detects and aborts
deadlocks (`40P01`), which D12 turns into a retryable answer.

### Hot rows and sharded counters

A counter updated by every request (one GA row) becomes a queue: each update must wait for the previous transaction to
commit. Splitting the counter into N rows (buckets) and picking one at random divides the contention by N. The total is
the sum of the rows. The cost appears near exhaustion, when a request must look at several rows to find enough room.

### Check constraints as the second line of defense

A CHECK constraint runs inside the database for every insert and update, whatever code issued it. `held + sold <=
capacity` and "a sold seat has exactly one booking" hold even if a future change in the application is wrong. The
application check gives a good error message; the constraint guarantees the invariant.

### Lazy expiry

Instead of a job that flips expired rows, every reader interprets expired data as free. Correctness no longer depends
on when (or whether) cleanup runs; cleanup becomes housekeeping. The price is that stale rows exist and every reader
must apply the rule consistently (here, `isSeatFree` and the same predicate in SQL).

### Clock skew

Machines' clocks drift apart by milliseconds to seconds even with NTP, and badly configured ones by much more. Any
decision of the form "has this expired?" made on two machines can disagree near the boundary. Safe designs either take
time from one source or, as here, verify the outcome (did I still own every seat?) instead of trusting the clock.

### HOT updates and fillfactor

Postgres never updates a row in place; it writes a new version. Normally every index then gets a new entry pointing at
the new version. A **heap-only tuple (HOT)** update skips that: if no indexed column changed and the new version fits on
the same page, the indexes keep pointing at the old version, which links to the new one. That saves index writes and
index bloat. Two conditions make HOT likely: do not index columns that change often, and leave free space on each page
(`fillfactor` below 100 reserves it). Check with `n_tup_hot_upd` versus `n_tup_upd` in `pg_stat_user_tables`.

### Planner statistics on fresh data

The query planner chooses indexes from table statistics gathered by `ANALYZE` (autovacuum runs it periodically). Rows
inserted since the last analyze are invisible to those statistics, so for a brand-new `event_id` the planner may
believe there are almost no matching rows and pick an index that is cheap only under that belief. Fewer indexes mean
fewer wrong choices; the primary key lookup by `(event_id, seat_id)` is correct whatever the statistics say.

### Composite foreign keys for tenant integrity

A foreign key on `(org_id, venue_id)` referencing `venues (org_id, id)` can only be satisfied by a venue of the same
organization. RLS controls what a session sees; the composite key controls what rows may point at, which RLS does not.

### Property-based and model-based testing

A property test states something true for all inputs ("buckets always sum to the capacity") and lets a generator
search for a counterexample; when it finds one it **shrinks** it to the smallest failing input. A model-based test
extends this to stateful systems: generate a random sequence of commands, run each against the real system and against
a trivially simple model, and compare after every step. It finds ordering bugs (release after expiry after confirm)
that nobody thinks to write by hand.

### Open versus closed workload models

A **closed** model has a fixed number of users, each sending the next request when the previous one returns; when the
server slows, the offered load drops, hiding latency (coordinated omission). An **open** model sends requests at a fixed
arrival rate regardless of responses, like real crowds; if the server falls behind, requests queue or are dropped, which
the test reports. Throughput and latency targets need an open model; a fixed population fighting over seats is a
closed one.

### Reading a performance problem

The method used here: measure statement times in the database (`pg_stat_statements`), sample what backends are waiting
on (`pg_stat_activity`), compare CPU of each process, and profile the application (V8 CPU profile through the
inspector). Postgres idle in `ClientRead` with sub-millisecond statements means the time is spent outside it.

---

## 6. How it is proven

| Promise | Proof |
|---|---|
| Layout, event, hold, bucket, pricing and lifecycle rules | Unit and property tests in `apps/api/src/modules/catalog/domain/__test__/*.spec.ts` and `apps/api/src/modules/inventory/domain/__test__/*.spec.ts` |
| Every route, error code, permission and tenancy rule | `apps/api/test/catalog.e2e.test.ts`, `apps/api/test/inventory.e2e.test.ts` (stocking, holding, conflicts, sold out, 422 and 400 cases, idempotent replay, confirm, audit, release, expiry and reclaim, clock skew, member permissions, tenancy) |
| No seat sold twice, no GA oversold, confirm once | `apps/api/test/inventory-concurrency.test.ts`: 60 buyers for one pair of seats, exactly 1 wins; 200 buyers grabbing random pairs of 10 seats never share a seat; 400 buyers wanting 1 to 4 of 300 standing places never oversell (more than 290 sold); 20 concurrent confirms of one hold, exactly 1 succeeds |
| Any sequence of operations agrees with a simple model | `apps/api/test/inventory.property.test.ts`: up to 30 commands, 40 runs, a 6-seat, 8-place venue |
| Lost races are retryable | `apps/api/src/common/db/__test__/tenant-db.service.spec.ts` |
| Error mapping | `apps/api/src/common/errors/__test__/domain-error.filter.spec.ts` |
| Headers and per-IP limit | `apps/api/src/common/http/__test__/http-protections.spec.ts`, `apps/api/test/http-protections.e2e.test.ts` |
| Sign-in limits per client, not dodgeable | `apps/api/src/modules/auth/helpers/__test__/fastify-bridge.spec.ts`, `apps/api/test/auth-rate-limit.e2e.test.ts` |
| No write per API key request; expired and disabled keys refused | `apps/api/test/api-key-verification.test.ts` |
| Contention at scale | `load/contention.js`: 20,000 buyers for 500 seats, 500 bookings, 0 unexpected answers, 2,431 requests/s |
| Throughput at scale | `load/throughput.js`: 600 holds/s per process at p99 16.2 ms; 800 holds/s with two processes at p99 48.5 ms; 0 failed requests |

172 tests (22 files) at `701e88c`. Load results with method and caveats: `docs/benchmarks/phase-1.md`.

---

## 7. Known limits and deferred work

`ponytail:` markers from Phase 1:

| Where | Ceiling | Upgrade trigger |
|---|---|---|
| `apps/api/src/modules/inventory/services/bookings.service.ts` | Confirm sells without payment | Phase 2: only the checkout workflow confirms, after the payment webhook |
| `apps/api/src/modules/inventory/services/holds.service.ts` | Drizzle builds SQL per call, about 40% of busy API CPU on the hold path | Hand-written SQL once API CPU, not Postgres, limits a shard |
| `apps/api/src/modules/inventory/services/inventory.service.ts` | Availability counted in Postgres per call; GA counts include expired holds until a reclaim | Valkey bitsets (PLAN.md 3.3) before on-sale traffic hits this endpoint |
| `apps/api/src/common/http/http-protections.ts` | One fixed 60 s window per client address | Edge Gate (Phase 4); set `trustProxy` behind a load balancer |
| `apps/api/src/modules/auth/services/api-key-verifier.ts` | A revoked key works up to 10 s on other instances | Valkey pub/sub revocation once more than one API instance runs |
| `apps/api/src/modules/auth/helpers/permissions.ts` | Every org API key has full rights | Scoped keys when an organizer hands a key to a third party |
| `apps/api/src/modules/catalog/services/venues.service.ts` | A venue written in one transaction (up to 200k seats) | Background import for bigger venues |

Open questions:

- Fixed in Phase 2: `event_seats.booking_id` had no foreign key to `bookings` (the CHECK constraint only required a
  non-null id). It now references `bookings(id)`.
- Stale `active` holds accumulate until released or reclaimed; a sweeper belongs in the worker app.
- `placeOnce` reads `now` before the transaction; when the GA slow path waits for bucket locks, the hold's expiry is
  measured from before the wait (a slightly shorter hold, never a longer one).
- Fixed in Phase 2: the per-IP limit's exemption matched `request.url` exactly, so `/healthz?x=1` was limited; it
  now compares the path without the query string.
- The event `closed` status is defined but unused until Phase 5.

---

## 8. References

- Postgres explicit locking and `SKIP LOCKED`: https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE
- Postgres HOT updates: https://www.postgresql.org/docs/current/storage-hot.html
- Postgres `fillfactor`: https://www.postgresql.org/docs/current/sql-createtable.html#RELOPTION-FILLFACTOR
- Postgres planner statistics: https://www.postgresql.org/docs/current/planner-stats.html
- `pg_stat_statements`: https://www.postgresql.org/docs/current/pgstatstatements.html
- How Ticketmaster avoids double-selling: https://dev.to/roni_das_b1b76c5ee6583027/how-ticketmaster-sells-seats-without-double-selling-them-l07
- Stanford CS145, the Taylor Swift on-sale: https://cs145.stanford.edu/Module4C-End-to-End-TM/problem-solving.html
- TigerFans, 977 tickets per second: https://renerocks.ai/blog/2025-11-02--tigerfans
- fast-check model-based testing: https://fast-check.dev/docs/advanced/model-based-testing/
- k6 open and closed models: https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/
- Gil Tene on coordinated omission: https://www.youtube.com/watch?v=lJ8ydIuPFeU
- Better Auth IP address and rate limit options: https://www.better-auth.com/docs/concepts/rate-limit
