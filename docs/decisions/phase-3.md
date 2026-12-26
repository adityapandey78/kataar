# Phase 3 decisions: storefront, seat map, tickets

Started 2026-12-22. **In progress.** Built: buyer accounts and the store API, tickets
with rotating codes, the outbox, Kafka and email worker, live availability, the Next.js storefront, and the seat map for
50,000 seats. Still open: 100,000 live viewers, which needs staging.

## 1. Scope

**Delivers:** a buyer goes from an organizer's store page to a ticket on their phone.

| Module | State |
|---|---|
| Buyer accounts: sign in with an emailed code, hold, pay, see only your own purchases | Built |
| Tickets: issued with the sale, wallet, rotating QR codes | Built |
| Outbox, Kafka, worker, booking emails | Built |
| Live availability (Valkey bitsets, SSE) | Built |
| Next.js storefront and checkout, passkeys | Built |
| PixiJS seat map, 50,000 seats at 60 fps | Built and measured |
| Landing page, and `pnpm demo` with a filled store | Built |
| Playwright browse-to-ticket | Built |
| 100k viewers on one event | 14,000 per process measured; 100k needs staging |

**Leaves out:** ticket transfer, resale and the gate scanner (Phase 6); fairness caps and bot scoring (Phase 4).

## 2. High-level design

```mermaid
flowchart LR
  Buyer -->|pages| Web[storefront, Next.js]
  Web -->|"public data for the first render"| API
  Buyer -->|"/v1/store/:store, straight from the browser"| API
  API -->|"one transaction: booking, ledger, tickets, outbox row"| PG[(Postgres)]
  Relay -->|reads and deletes| PG
  subgraph Worker [worker process]
    Relay[outbox relay]
    Emails[booking emails]
  end
  Relay --> Kafka[(Kafka)]
  Kafka --> Emails
  Emails -->|SMTP| Buyer
  API -->|"a hold or release flips seat bits"| VK[(Valkey)]
  VK -->|"every 500 ms, in each API process"| Live[live availability]
  PG -->|"rebuilt every 5 s"| VK
  Live -->|"SSE: snapshot, then deltas"| Viewers
```

## 3. Low-level design

**Tables**

| Table or column | Holds | Key rule |
|---|---|---|
| `holds.buyer_id` | Who holds it; null when the organizer placed it | Partial unique `(event_id, buyer_id)` while `active` |
| `tickets` | One row per seat or standing place | Partial unique `(event_id, seat_id)` while not cancelled; the API role cannot delete |
| `event_seats.seat_index` | The seat's position in the event, from 0 | Set at publish, never changes; its bit in the live map |
| `outbox_events` | Events not yet published (ids only) | Written in the transaction that made them true |
| `processed_events` | Events each consumer has finished | Primary key `(consumer, event_id)` |

**Seat map**

| Piece | Job |
|---|---|
| `venue_sections.placement`, `venues.stage` (jsonb) | Where the organizer put each section: middle of the front row, turn, and bend. One unit is one seat's width |
| `GET /v1/store/:store/events/:id/seatmap` | Rows and placement per section, a few KB for a stadium; no seat positions |
| `common/helpers/seat-geometry.ts` | Seat positions from those numbers, and the opposite: which seat is under a point |
| `common/helpers/camera.ts` | Fit, zoom at a point, and staying inside the venue |
| `venue-map-scene.ts` | Draws with PixiJS: one particle container per section, one sprite sheet, name tags |
| `venue-map.tsx` | Fingers, mouse, wheel and buttons; decides when to draw |

**Ticket code** (101 bytes, base64url, shown as a QR): version (1), ticket id (16), event id (16), 30-second step
number (4), Ed25519 signature (64). A scanner accepts the current step and one either side.

**Live availability**

| Route (public) | Answers |
|---|---|
| `GET .../events/:id/seatmap` | Sections and rows with their first seat index. Cached for 5 minutes: an organizer may move sections on the map (Phase 4, D37) |
| `GET .../sections/:id/seats` | Seat ids of one section in index order, fetched when a buyer opens it. Cached too |
| `GET .../events/:id/live` | SSE: `snapshot` (one bit per seat, about 8 KB for 50,000 seats), then `delta` (`taken`, `freed`, `places`). Both name `fullBatches`, the batches without a ticket left, for an event that has some (Phase 5.5, D2) |

**Storefront** (`apps/web`)

| Layer | Owns |
|---|---|
| `src/app/**` | Routes: read the address, fetch public data, render a module's page |
| `src/modules/<area>/pages` | Data, session, timers, navigation |
| `src/modules/<area>/components` | How it looks: no fetching, no session. `types.ts` is the contract |
| `src/modules/<area>/{helpers,hooks,services}` | Selection, checkout state, live availability, API calls |
| `src/common/**` | API client, clock, QR, geometry; poster, ticket, queue, button |

| Checkout page shows | When |
|---|---|
| `ready` | The hold is active and no payment window is open |
| `paying` | Razorpay's window is open, or said "paid" and the webhook has not arrived |
| `confirmed` | The API says so, never the browser |
| `expired` | The hold ran out. Still polled, because a late payment turns it into `refunding` |
| `refunding` | The money arrived too late and is on its way back |

**Delivery guarantees, step by step**

| Crash point | Result |
|---|---|
| Before the sale commits | No sale and no event |
| After the commit, before publishing | The row is still in the outbox and is published later |
| After publishing, before the row is deleted | Published twice; the consumer skips the repeat |
| After the mail server accepts, before the consumer commits | The one case that emails twice |

## 4. Decisions

### D1. Buyers sign in before holding seats
- **Context:** Phase 2 had no buyers: the organizer's server held seats and opened payments.
- **Decision (the user's):** a buyer has an account before the first hold.
- **Alternatives considered:** a code at checkout (fewer steps before picking seats); guest checkout with a secret link.
- **Consequences:** every hold has an owner, so per-person limits and wallets are simple. The cost is one more step
  before seats, which hurts most in the first minute of an on-sale. The storefront should ask people to sign in early.
- **Revisit when:** on-sale data shows buyers dropping off at sign-in.
- **Changed by `phase-6.5.md`, B13:** picking needs no account any more. Signing in comes at "Hold tickets", still before the first hold.

### D2. Sign-in is a code by email, not a password
- **Decision:** eight digits, 10 minutes, one use, 3 guesses, stored hashed. The first sign-in creates the account.
- **Security:** at most 5 codes per address per 10 minutes, on top of the auth library's limit per client address, so
  an attacker with many addresses gets 2,160 guesses a day at one mailbox: 1 chance in 46,000. The first version
  used six digits, which made that 1 in 460, too weak because organizers can sign in this way too. The library's other
  code routes (password reset, email change) answer 404: they would let a code replace an organizer's password.
- **Per client address:** 60 requests a minute. The library's default of 3 would lock out buyers who share a campus or
  mobile network address.
- **Consequences:** someone can use up a victim's 5 codes and delay their sign-in by up to 10 minutes. Passkeys, which
  come with the storefront, remove that dependency for returning buyers.

### D3. A buyer is a third kind of caller, not a member of the organization
- **Decision:** `Principal` gains `buyer`. `BuyerGuard` resolves the store from the URL. Even an organizer's owner acts
  only for themselves there. Another buyer's hold, checkout or ticket is "not found", never "forbidden".
- **Alternatives considered:** a `buyer` role in the organization (every buyer would then pass the member checks that
  guard organizer reads).

### D4. Idempotency keys are separate per buyer
- **Context:** keys were stored per organization. Two buyers of one organizer sending the same key and body would have
  shared one response: the second would have been sent the first one's hold.
- **Decision:** a buyer's key is stored under their user id.

### D5. One live hold per buyer and event
- **Decision:** enforced by a partial unique index, so simultaneous requests cannot pass it. A second hold gets 409 with
  the first one's id. The buyer's own expired hold is taken back on the way.
- **Consequences:** one account cannot fence off a section. One person with many mailboxes still can; that is Phase 4.

### D6. Tickets are issued inside the sale's transaction
- **Alternatives considered:** issuing from a Kafka consumer, as PLAN.md first drew it. That leaves a time when a buyer
  has paid and has no ticket, and needs its own repair job.
- **Consequences:** one more insert per checkout. "Paid without a ticket" cannot happen.

### D7. Ticket codes are signed by the server and rotate every 30 seconds
- **Decision:** Ed25519, so scanners hold only the public key and work offline. Each request returns five minutes of
  codes, so losing signal in the queue is fine.
- **Alternatives considered:** a static QR (a screenshot can be resold many times); TOTP with a shared secret (every
  scanner would hold the secret that forges tickets).
- **Limit:** the code proves the ticket is genuine and fresh. Cancelled and already-used tickets need the scanner's own
  list (Phase 6). Changing `TICKET_SIGNING_KEY` means giving scanners the new public key first.

### D8. Outbox and Kafka now
- **Decision (the user's):** follow PLAN.md rather than letting the worker read the outbox directly.
- **Why an outbox at all:** Postgres and Kafka cannot commit together. Publishing from the request either loses events
  (crash after commit) or invents them (publish, then roll back).
- **Details:** events carry ids only, so no personal data sits in Kafka. The key is the booking id, and one relay
  publishes at a time (advisory lock), so a booking's events stay in order.

### D9. The worker is a second entry point of `apps/api`, not a separate package
- **Decision:** `dist/worker.js` runs as its own process and shares the schema, tenancy and mail code.
- **Alternatives considered:** `apps/worker` with the schema in its own package (a workspace split with no gain yet).
- **Revisit when:** the worker needs different dependencies or its own release cycle.

### D10. Email retries: wait out an outage, skip a refusal
- **Decision:** an outage is retried for as long as it lasts, since it would fail every other email too. That includes
  a refused login or sender. Only a refusal of this message (its recipient or content) is skipped: at once when
  permanent (5xx), after 4 tries when temporary (a full mailbox), so one address cannot hold up everyone behind it.
- **Consequences:** a bug that always throws would hold up its partition, loudly, and lose nothing.

### D11. The Kafka client is `@platformatic/kafka`
- **Reason:** plain JavaScript, typed, maintained, promise based. KafkaJS has had no release in years; Confluent's client
  needs a native build.

### D12. Live availability compares states instead of passing messages
- **Decision:** holds and releases flip a bit per seat in Valkey after they commit. Every 500 ms each API process reads
  the bits, compares them with what it last sent, and streams the difference to its viewers.
- **Alternatives considered:** publishing each change (Valkey pub/sub or Kafka) to every process. A lost message leaves a
  wrong seat until reload, and a burst of holds becomes a burst of messages. Comparing states cannot drift, and any
  number of changes in one tick is one message.
- **Why 500 ms and not PLAN.md's 250:** it meets the one-second promise with 300 ms to spare at half the work.

### D13. The live copy is allowed to be wrong for a few seconds
- **Decision:** Postgres alone decides who gets a seat. The Valkey copy is rebuilt from it every 5 seconds by one process
  at a time, and changes made during a rebuild are replayed on top, so a lost update or an emptied Valkey heals itself.
- **Also there:** expired holds are taken back in the same pass, so their seats reappear without anyone asking for them.
- **Consequences:** a viewer may tap a seat that has just gone and gets "no longer available". That is normal in a rush.

### D14. SSE, not WebSockets
- **Reason:** data flows one way. SSE is plain HTTP, reconnects by itself and starts again from a snapshot, so there is no
  replay log. Reconnects are spread over 1 to 5 seconds, so a restarted process is not hit by all its viewers at once.
- **Limits:** 20,000 viewers per process, then 503. A viewer who stops reading is dropped at 256 KB of unsent data.

### D15. Free tickets are claimed, not checked out
- **Context:** a price of 0 was allowed, but the only way to finish a hold was a payment, which cannot be for nothing.
- **Decision:** `POST .../holds/:id/claim` confirms a buyer's hold when its total is 0.

### D16. The browser talks to the API directly
- **Decision:** Next.js renders the public pages with data; everything personal goes from the browser to the API with the
  session cookie. Next.js holds no session and proxies nothing.
- **Why:** in a sale the traffic is holds, polling and SSE. A proxy would be one more thing to scale and to fail.
- **Cost:** CORS, and a cookie that needs both hosts under one site in production (`kataar.in` and `api.kataar.in`).
- `API_URL` is read per request, not at build time, so the image tested is the image deployed.

### D17. Screens are separate from data
- **Decision:** a screen component gets typed props and callbacks; the module's page (`pages/`) does the rest.
- **Why:** the design could be built and judged in every state (sold out, last minute, refunding) without a backend, and
  can change again without touching payment code.

### D18. The look: posters and a ticket, no images needed
- **Context:** the bar is the best consumer apps in India. Most organizers will not upload good artwork.
- **Decision:** every event gets a poster drawn in SVG from its id: seven compositions, seven ink palettes, the same on
  server and client. The ticket is the main object: blank while held, printed in colour once paid.
- **Why:** a store looks finished on its first day, with no image upload, moderation or CDN, and little to download.
- **Accessibility:** seats are a keyboard grid with names, states never rely on colour alone, the clock announces itself
  three times and not every second, and a test keeps poster lettering readable in every palette.

### D19. Passkeys after the first sign-in, never instead of email
- **Decision:** offered on the tickets page once someone is signed in. Email codes always keep working.
- **Why:** no password and no wait for an email when the next sale opens, and a passkey cannot be phished because it is
  bound to the storefront's host. A lost phone must not mean lost tickets, so it is never the only way in.
- **Cost:** passkeys are tied to the `WEB_URL` host. Changing the domain means adding them again.

### D20. The server's clock decides
- **Decision:** holds and ticket codes come with the server's `now`; the page counts from that.
- **Why:** a phone five minutes off would show the wrong time to pay, and an entry code the gate refuses.

### D21. Leave the sign-in page only when the session has loaded
- **Context:** the browser tests found that moving on right after a correct code could reach the next page before the
  session did. That page saw nobody signed in and sent the buyer back, where they stayed.
- **Decision:** the page reacts to the session, not to the answer of the sign-in call. This also sends people who are
  already signed in straight on.

### D22. Browser tests run on what ships
- **Decision:** Playwright runs the built API and storefront against throwaway Postgres, Valkey and Mailpit containers.
  Only the payment provider is fake, and it still signs its webhooks. Passkeys use Chrome's virtual authenticator.
- **Exception:** the test API runs without the sign-up rate limit, because every test signs up an organizer from one address.

### D23. Organizers place sections; the store never guesses
- **Decision:** a venue has a map when every section has a placement. With none, buyers get the section list alone. With
  some but not all, the API refuses the venue.
- **Why:** a guessed map would show buyers a view they are not getting. Half a map would hide sections on sale.
- **Closes:** the seat geometry phase 1 left for later (its D1).

### D24. Seat positions are worked out in the browser, not stored
- **Decision:** the server stores up to seven numbers per section. The browser derives every seat from its row and number.
- **Why:** 50,000 stored positions would be a large download that repeats one formula. The same formula run backwards finds
  the seat under a finger with no search.
- **Cost:** a row with a gap or an uneven bend cannot be described yet. The map editor (Phase 4) does without it.

### D25. PixiJS, one particle container per section
- **Decision:** moving the map changes a position and a scale. A seat that changes hands sends its own section to the
  graphics card again and no other. Nothing is drawn while nothing changes.
- **Alternatives:** SVG or DOM (50,000 elements); plain canvas (every seat redrawn on every frame); one container for the
  venue (one sold seat uploads 50,000).
- **Cost:** 85 KB compressed, so only events with a map load it.
- **Found by testing:** PixiJS does not upload particles handed to a container's constructor until told to. A phone may
  take back graphics memory from a background tab, so the map draws again when it returns.

### D26. The section list stays the complete way to buy
- **Decision:** a canvas cannot be read by a screen reader or used by keyboard. Everything the map does can be done from the
  list and seat sheet. Without WebGL the map goes away and sales continue. Lists over 12 sections fold under a map.

### D27. The page keeps its scroll
- **Decision:** with the whole venue in view, one finger or a plain wheel scrolls the page. Two fingers, a pinch, a tap or
  the buttons zoom. Once closer, one finger moves the map. A tap on a seat too small to hit goes closer instead.
- **Why:** a map that takes every touch traps people halfway down the page. A mistaken tap must not choose a seat.

### D28. Seats are coloured by price
- **Decision:** the same colour on the map, its legend, the list and the seat sheet. Pink is only ever the buyer's own.
  Taken is a cross and chosen is a tick, so no state depends on colour. More than five prices share the last colour.

### D29. A demo without provider keys
- **Decision:** `pnpm demo` runs the real stack with a filled store and a test payment window. The API still opens orders
  and trusts only signed webhooks; the provider behind it is the tests' fake one.
- **Safety:** the storefront loads another payment script only when `NEXT_PUBLIC_RAZORPAY_SCRIPT_URL` is set at build time.
  Never set it in a real deployment.

### D30. The landing page is a working example, not a list of features
- **Decision:** a visitor names a show, sees its poster, races made-up buyers for a seat and holds the ticket. It reuses
  the store's poster, ticket and seat geometry, and runs in the browser without the API.
- **Honesty:** made-up buyers are called made up, and nothing unbuilt is claimed. There was no organizer sign-up in this phase (Phase 4 added it)
  (Phase 5), so the page links to a demo store when `NEXT_PUBLIC_DEMO_STORE` is set and offers no form that leads nowhere.

### D31. Structure by business area, with the import rules checked

- **Problem:** `common` imported modules, `auth` and `audit` imported each other, as did `catalog` and `inventory`, one
  532-line service did holds and bookings, and the storefront was split by kind of file instead of by feature.
- **Decision:** the structure in `docs/architecture.md`, enforced by `scripts/check-boundaries.ts` as part of `pnpm lint`.
- **Why a script:** the linter finds loops between files, not between modules, and a small script needs no new dependency.
- **Table access:** Phase 0 said modules never touch each other's tables. The code never did that: a module changes only its own tables, and may read others' in its queries,
  because one join is cheaper and simpler than a call per row. The documents now say so. `pnpm lint` checks it.
- **Cost:** a rule that is too strict one day has to be changed on purpose, in `scripts/boundaries.ts`.

### D32. One package for what the API and storefront must agree on

- **Problem:** the storefront had its own copies of statuses, response types, the ticket code's 30 seconds, the sign-in
  code's length and the seat bit layout. A change in the API compiled and failed in the browser.
- **Decision:** `packages/shared`, a workspace package in this repository. The API's store services declare its types as
  their return types and the storefront reads the same ones as `Json<T>` (dates become strings), so a mismatch fails
  `pnpm typecheck` on either side.
- **Alternatives considered:** a git submodule in its own repository (two pull requests per change, and each side can pin
  a different commit, which is the drift to avoid); types generated from OpenAPI (right for outside developers, and
  planned with the public SDK, but a build step and no shared functions).
- **What goes in:** only what both sides need. Ledger accounts and seat statuses stay in the API.
- **Cost:** a change there touches both apps, so lint keeps the package free of any import but its own.

### D33. The checkout service split by who acts

- **Decision:** `CheckoutService` is the buyer opening a payment, `PaymentEventsService` is what the provider reports (webhooks and
  reconciliation), `RefundsService` is all money going back. Who asked for it is written down by `RefundRequestsService`, which was split off later.
- **Why:** they change for different reasons, and reconciliation needed only the middle one. Behaviour is unchanged.

### D34. Rules a machine checks, and reviewers for the rest

- **Decision:** `CLAUDE.md` holds the working rules, `.claude/rules` those for one part of the code, `.claude/agents` three
  read-only reviewers (architecture, security, tests). Hooks run the import rules after each edit, and lint and typecheck before work is called done.
- **Documents too:** `scripts/check-docs.ts` fails lint when a document names a file that is gone, or the module diagram differs
  from the imports.
- **Limit:** hooks help whoever uses Claude Code; CI runs the same lint for everyone.

## 5. How it is proven

| Promise | Proof |
|---|---|
| Codes work once, stop after 3 wrong guesses, are limited per mailbox; a squatter's password stops working | `apps/api/test/store.e2e.test.ts` |
| One buyer cannot see, release, pay for or be sent another's hold | Same file |
| One live hold per buyer, under 5 simultaneous requests | Same file |
| A ticket per seat and place, once, however often the payment is reported; refunds cancel them | `apps/api/test/tickets.e2e.test.ts` |
| Forged, altered, stale or wrong-event codes are refused (property tests) | `apps/api/src/modules/tickets/domain/__test__/ticket-code.spec.ts` |
| A sale made with no worker running is emailed once, with two workers up; repeats, outages, refusals, full mailboxes and rolled-back sales behave | `apps/api/test/worker.test.ts` (real Kafka) |
| A seat taken or freed reaches a viewer within a second; expiry, a lost Valkey and changes during a rebuild all heal | `apps/api/test/live-availability.e2e.test.ts` |
| Browse to ticket on phone and desktop: sign in, pick a seat, close and reopen payment, pay, see the code change | `apps/web/e2e/buy-tickets.spec.ts` |
| A seat bought by one person disappears for another without a reload; a second hold leads back to the first | Same file |
| A passkey signs in without a code; a sign-in link cannot send anyone to another site | Same file |
| Seats land where the placement says, and the seat under a point is found again; zoom keeps its point | `apps/web/src/common/helpers/__test__/seat-geometry.spec.ts`, `camera.spec.ts` |
| Pick on the map and hold; pinch, scroll and tap; another buyer's seat; no WebGL; graphics memory lost and returned | `apps/web/e2e/venue-map.spec.ts` |
| A paid order is confirmed even if the API briefly answers 429 | `apps/web/e2e/buy-tickets.spec.ts` |
| The landing page's example works from name to ticket | `apps/web/e2e/landing.spec.ts` |
| 50,544 seats move at 60 fps while seats change hands | `apps/web/e2e/venue-map.speed.ts`, `docs/benchmarks/phase-3.md` |
| 14,000 viewers on one process see every change within 701 ms | `docs/benchmarks/phase-3.md` |

## 6. Known limits

- The API takes sections that overlap. The map editor warns about them (Phase 4, D38).
- The 60 fps run slows the processor to stand in for a mid-range laptop but uses this machine's graphics card.
- A Content-Security-Policy that forbids `eval` needs PixiJS's `pixi.js/unsafe-eval` import (Phase 8).
- The storefront pays through Razorpay only. Stripe works in the API, but its browser script needs a publishable key the
  API does not send yet.
- Shared types stop the API and storefront drifting apart in the code, not across a release: a page opened before a deploy still
  runs the old storefront. Fields are removed in two releases.
- `packages/shared` is TypeScript that Node runs as it is, which it refuses inside `node_modules`. A container image must keep
  the workspace layout, or build the package first (Phase 8).
- The Content-Security-Policy blocks framing and foreign form targets but does not restrict scripts yet; that needs a
  nonce per request (Phase 8).
- Checked in Chrome only. Safari, a screen reader and a real gate scanner are still to be tried by hand.
- A payment that arrives too late is refunded without an email, because no booking exists to announce.
- 200 checkouts/s per process has not been shown again since Phase 3's additions; side by side at 100/s the old and new
  code cost the same (`docs/benchmarks/phase-3.md`).
- One client address may open any number of live maps, up to the process limit. The edge gate of Phase 4 handles that.
- Behind a load balancer the API needs Fastify's `trustProxy`, or all buyers share one sign-in limit (Phase 8).
- `processed_events` is never swept (marked `ponytail:`).
- The topic is created with one replica, for the single local broker.
