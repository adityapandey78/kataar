# Phase 4 decisions: organizer web app

Started 2026-12-23. All three parts are built. The SDK is not published yet.

Phases 4 and 5 swapped places on 2026-12-23. Records written before then call the waiting room Phase 4 and the
organizer app Phase 5.

## 1. Scope

| Part | Delivers | State |
|---|---|---|
| 1. Accounts and access | Sign-up, login, password reset, organizations, invitations, roles, profile, security, preferences | Built |
| 2. Running events | Shows, live sales, orders, refunds and money for organizers; one home for a buyer's tickets | Built |
| | One first page with two ways in, Explore with search and filters, creating events and changing drafts in the browser | Built |
| | Closing and reopening sales, no online sales after the start, a new description, retrying a refused refund | Built |
| | Venues with a visual map editor, and rows of different lengths | Built |
| 3. Business tools | Payouts, and refunds the buyer's bank sends back | Built |
| | Sales report, API keys, webhooks, activity | Built |
| | Public API docs at `/docs`, and a TypeScript SDK | Built. The SDK is not published yet |

**Left out of part 1, on purpose:**

| Not built | Why, and when |
|---|---|
| Changing an email address | Tickets and invitations follow the address, so it needs its own proof of both mailboxes |
| Deleting an organization | Bookings and the ledger must outlive it. Comes with data export (Phase 8) |
| Authenticator-app codes | Passkeys are stronger and already built. Add when an organizer's policy asks for it |
| Roles an organizer defines | Six fixed roles first. Add when one of them does not fit a real team |
| Email preferences | We send organizers no optional email yet, and a switch that does nothing is a lie |

## 2. High-level design

```mermaid
flowchart LR
  Person -->|pages| Web[organizer app, Next.js]
  Web -->|"/v1/auth/*: change something"| Library[auth library, only the routes we list]
  Web -->|"/v1/account, /v1/team: read"| Account[account module]
  Library -->|"hooks: our roles, our limits"| Rules[role table in packages/shared]
  Account --> Rules
  Other[every other module] -->|assertCan| Rules
  Library --> PG[(Postgres)]
  Account --> PG
  Library -->|audit event| PG
```

The browser holds one session cookie. The session names the organization it acts in, and every request looks the
person's role up again, so a changed role or a removal counts from the next request.

## 3. Low-level design

**Who may do what** (`packages/shared/src/constants/access.ts`)

| Permission | Owner | Admin | Event manager | Finance | Support | Gate staff |
|---|---|---|---|---|---|---|
| See venues and events | yes | yes | yes | yes | yes | yes |
| `catalog.write`: venues, events, prices | yes | yes | yes | | | |
| `sale.operate`: hold and sell for a buyer | yes | yes | yes | | | |
| `order.read`: any buyer's orders | yes | yes | yes | yes | yes | |
| `order.refund` | yes | yes | | yes | yes | |
| `team.manage`, `api_key.manage`, `webhook.manage`, `audit.read`, `organization.update` | yes | yes | | | | |
| Make or remove an owner | yes | | | | | |
| `payout.read` | yes | yes | | yes | | |
| `payout_account.manage`: where the money goes | yes | | | | | |

API keys have everything except `team.manage`, `api_key.manage`, `webhook.manage`, `audit.read`, `organization.update` and `payout_account.manage`. Buyers have none of it.
Scanning gets its permission with its feature (Phase 6).

**Routes added**

| Route | Who | Answers |
|---|---|---|
| `GET /v1/account` | Anyone signed in | The person, their preferences, their organizations, and what they may do in the active one |
| `PUT /v1/account/preferences` | Anyone signed in | The saved preferences |
| `GET /v1/team` | `team.manage` | Members and open invitations |

**Table added:** `user_preferences`, one row per person, written on the first save. Defaults live in code. It has no
`org_id` and no row-level security because it belongs to a person; every query names the user from the session.

**Mail limits:** five of each kind (code, password reset, invitation) per address in 10 minutes.

## 4. Decisions

### D1. Permissions, not roles, in the code
- **Decision:** code asks "may this caller refund?" (`assertCan(principal, 'order.refund')`), never "is this an admin?".
  One table in `packages/shared` maps roles to permissions. The API enforces it and screens read the same one.
- **Alternatives considered:** checks on role names (the old `assertManager`: each new role means finding every check);
  permissions stored per organization (a table and an editor nobody has asked for).
- **How it stays true:** a test makes one real request per permission as every role and compares with the table.

### D2. One role per person and organization
- **Context:** the auth library also accepts its own `member` role and lists such as `finance,admin`.
- **Decision:** hooks refuse anything but one of our six. A stored role we do not know gets no access at all.
- **Why:** "what can Ravi do?" has one answer, and a mistake locks someone out instead of letting them in.

### D3. The auth library's routes are closed unless listed
- **Context:** before this phase, any member could call its routes to delete an organization (with an owner's session)
  or read everyone's email address. An upgrade could add more.
- **Decision:** `apps/api/src/modules/auth/helpers/open-routes.ts` lists what is reachable. The rest answers 404.

### D4. We read, the library writes
- **Decision:** changes to members, invitations and passwords go through the library's routes, which already handle
  tokens, expiry and "the last owner cannot leave". Reading goes through our own routes, which follow our permission
  table and send one typed answer instead of five calls.

### D5. The active organization is in the session, not in the address
- **Alternatives considered:** `/dashboard/<organization>/...`, which lets two tabs act for two organizations.
- **Why not:** every API route would need the organization as well. Most people belong to one.
- **Cost:** switching in one tab switches the others. The name is always on screen.
- **Revisit when:** agencies run several organizers side by side.

### D6. Password, code or passkey
- **Decision:** every account starts with an emailed code. An organizer can then add a passkey, or a password (12
  characters or more, no rules about symbols) through a mailed link. There is no sign-up with a password.
- **Why not a password at sign-up:** the first version had one, and the security review broke it. An attacker signs up
  with the address of someone who was just invited. That person signs up too, confirms the mail, and has activated the
  attacker's password along with the account. With a code there is no password to choose before the address is proven.
- **Password reset** ends every session and mails the owner. The token travels after a `#`, so it never reaches a
  server log or a `Referer` header. Asking for a reset answers the same, and as fast, whether or not the address has an
  account: mail goes out after the answer. The cost is that a mail which fails is only seen in our logs.

### D7. A store's address is chosen once
- **Decision:** 3 to 40 lowercase letters, digits and dashes, and never the name of one of our own pages
  (`packages/shared/src/helpers/store-slug.ts`). The organization can be renamed; the address stays.
- **Why:** buyers have links to it, on posters too. A test compares the reserved words with the app's routes.

### D8. Mail limits count the receiver
- **Context:** codes, resets and invitations let anyone make us write to any address, with a name they choose in it.
- **Decision:** each kind of mail has its own count per address, so using up one does not block another. Names have a
  maximum length.
- **Limit:** someone can use up a victim's five reset mails and delay their reset by 10 minutes. Codes and passkeys
  still work.

### D9. The audit log names the person
- **Context:** removing a member or changing a role was recorded as done by "system", because the library's hooks do
  not say who asked. Joining and leaving were not recorded at all, because the library calls other hooks for them, or none.
- **Decision:** read the caller from the library's request context (`@better-auth/core`, already installed with it), and
  record joining and leaving where they happen.

### D10. The organizer's side looks like the store
- **Context:** the first version was light, plain sheets for people who read lists all day. Next to the store it looked
  like another product, and the owner turned it down.
- **Decision:** both sides share one look: near-black, large serif type, posters, printed tickets and the strokes of the
  queue. The organizer app is dark unless someone chooses light in their preferences.
- **How:** `workspace.css` gives the same colour names other values inside `.workspace`, each written once with
  `light-dark()`. Shared components need no second version.
- **What goes where:** `docs/product-flows.md`.

### D11. Screens hide, the API refuses
- **Decision:** the dashboard asks `GET /v1/account` once and hides what the permissions in it do not cover. A page
  opened by its address says why it is empty. Neither protects anything: the API checks every request.
- **Changes reload:** switching organization, logging in and logging out load the page afresh, so nothing of the
  previous person or organization can stay on screen.

### D12. Links by mail land where the person was going
- **Decision:** `?next=` carries the way back through login and sign-up, and only our own organizer pages are accepted
  in it (`apps/web/src/common/helpers/sign-in-path.ts`). An invited person without an account signs up, opens the link
  in the mail and is back at the invitation.

### D13. An invitation is worth what its sender may still give
- **Context:** the library checks the sender when an invitation is opened, not when it is accepted. Someone about to be
  removed could invite a second address of their own and come back.
- **Decision:** accepting checks that the sender is still a member who may invite, and an owner if the role is owner.

### D14. Reads for organizers are a module of their own, and it writes nothing
- **Decision:** `sales` answers how shows sell, what became of an order and what the money adds up to. It reads the
  tables of catalog, inventory, checkout and ledger. Those modules stay about changing things safely.
- **An order is a hold that was sold or that took money.** A hold has at most one booking, so its id serves as the
  order's. A payment that came too late is an order too: someone will call about it.
- **Counted live:** places come from holds and bookings in one statement, so a hold turning into a booking is never
  counted twice. A hold that ran out stops counting at once, whether or not it was cleaned up.
- **Money comes from the ledger**, so sales less refunds, fee and GST is always the organizer's share. Box office
  sales are not in the ledger and stand beside it.
- **Cost:** every read adds up a show's bookings again. Counters kept per show replace that when it slows a sale down.

### D15. A buyer's tickets in every store
- **Context:** row-level security shows a transaction one organization. A buyer's page needs all of theirs.
- **Decision:** one more policy, on `holds` only and for reading only: a transaction that names a buyer and no
  organization sees that buyer's holds. They name the stores, and everything else is read store by store as before.
- **Why not switch the check off for this query:** a forgotten filter would then show everyone's tickets. With the policy
  it shows nothing.
- **Cost:** one more index on `holds`, for holds with a buyer. Timed alone in Postgres, a hold and
  its release took 41 to 60 microseconds with it and 34 without. The full load test sells through an API key, without a
  buyer, so it does not show this.

### D16. Two sides that do not mix
- **Context:** the first page tried to sell to organizers and let buyers in at the same time, and nobody knew which door
  was theirs.
- **Decision:** `/` asks one question, tickets or events. Each side then has its own header, menu and way of signing in,
  and one link back to that question. Selling to organizers moved to `/organizers`.

### D17. Explore reads across stores through one more policy
- **Context:** row-level security shows a transaction one organization, and Explore needs what every store has on sale.
- **Decision:** a read-only transaction that names the audience `public` (`TenantDb.asPublic`) sees published events, their
  venues and their prices. The policy is on those three tables only. Drafts, buyers, holds and sales stay closed to it.
- **Why not switch the check off for this query:** as in D15, a forgotten filter would then show drafts.
- **How it stays true:** `rls.test.ts` checks what it sees, what it does not, and that it cannot write.
- **Limit:** each search reads every event still to come that matches, and compares text without an index. Fine for tens
  of thousands. A search index replaces it after that.

### D18. "Few left" is a word, not a number
- **Decision:** Explore and store pages say `many`, `few` (10% of the house or less) or `none`, and may be 30 seconds late.
- **Why:** how much was sold is the organizer's business. The word is counted inside each organization, because holds are
  not public, and remembered in Valkey so that a crowd looking at the list does not count again for each visitor. The seat
  map stays exact.
- **Without Valkey** the word is counted for each visitor. A store's name must not depend on a cache.

### D19. A draft can be changed, an event on sale cannot
- **Decision:** `PUT /v1/events/:id` replaces a draft whole, ticket types included. The row is locked as in publishing, so a
  change and a publish cannot pass each other. Once on sale it answers 409, because people bought at that date and price.
- **Two people, one draft:** every answer carries a `version`, a hash of the event and its prices. The form sends back the
  one it opened with, and a change or a publish meant for an older state is refused (409 `event.changed`). Otherwise
  someone could put prices on sale that they never saw. API clients may leave it out.
- **Its start:** a draft may wait longer than its own date, so publishing checks the start again.
- **Limit:** "Put on sale" on a draft's own page sends no version, so it publishes what is saved at that moment.
- **Its description** can be changed at any time (`PUT /v1/events/:id/description`): nobody buys at a wording. The name
  stays, because it is on tickets already sold. What it is can be changed too since Phase 5.5 (D11 there).
- **Later:** moving the date of an event on sale, with a message to every buyer.

### D20. Our own select, date, time and question
- **Context:** the browser's versions look different on every system and like none of ours.
- **Decision:** four components in `apps/web/src/common/components`, built on the native `<dialog>` and popover, without a
  new dependency. They must work by keyboard alone and name themselves to a screen reader, as the native ones do.
- **Cost:** what the browser gave for free is now ours to keep working.

### D21. Text that Postgres cannot store is refused at the door
- **Context:** the security review sent a NUL character to the public search and got a 500. Every text field had the same hole.
- **Decision:** one global pipe answers 400, before validation, however deep in the body it is.

### D22. Browsing cannot take the connections that selling needs
- **Decision:** `asPublic` has a pool of its own: 4 connections, two seconds to get one and two seconds a query, then 503.
  Holds and checkouts keep the other 20. An event's places are counted once for everyone who asks at the same moment.
- **Why:** Explore is open to anyone and searches without an index, and it is busiest exactly when a sale starts.

### D23. Closing sales stops new holds, not payments
- **Decision:** `POST /v1/events/:id/close` and `/reopen` move a published event between `on_sale` and `closed`. Only
  placing a hold asks for that status. Whoever already holds tickets can still pay. It stops the box office too, and can
  be undone until the event is over.
- **Why:** a buyer may be at the bank at that moment. Refusing their money would mean a refund for nothing.
- **Asking twice** changes nothing and is written to the audit log once.

### D24. Buyers stop at the start, the box office does not
- **Changed on 2026-12-24** (D15 of phase 5.5): they stop when sales end, which is the start unless the organizer says otherwise.
- **Decision:** from `startsAt` on, a buyer's hold is refused (`hold.event_started`) and the public page reads as closed.
  Holds the organizer places, by a team member or an API key, still work.
- **Why:** nobody should pay online for a show that is already playing, but tickets are sold at the door.
- **No job closes events:** the start is compared with the clock on each hold, so nothing can run late.

### D25. A refused refund is tried again as a new attempt
- **Context:** the provider refused, the money is still owed. Asking again under the same name gets the same refusal:
  Stripe repeats its first answer for a key, and we find Razorpay's failed refund by our own note.
- **Decision:** the refund stays one row with one ledger history, and counts its `attempt`. Each attempt has its own name at
  the provider (`<refund id>:2`) and its own durable workflow. `POST /v1/refunds/:id/retry` needs `order.refund`.
- **Late webhooks:** a refusal counts only for the attempt under way. Money that arrived counts from any attempt.
- **Never twice:** the refund is locked while it is counted up, so three clicks send one. Refunds are always for the whole
  payment, and a provider refuses to give back more than was paid.
- **Limit:** a refund someone made by hand at the provider cannot be marked as paid here yet.

### D26. Organizers are paid through Razorpay, two days after each event starts
- **Changed on 2026-12-24** (D15 of phase 5.5): two days after it ends. For an event that does not say when it ends, that is its start.
- **Problem:** the ledger says what we owe organizers, and nothing pays it.
- **Decision:** every morning at 10 (India), each organization with a checked bank account gets one transfer for all its events
  that started at least two days ago. What is due comes from the ledger: the organizer's share of each event, less what
  earlier payouts covered. A refund given after a payout makes its event negative, and the next payout is that much smaller.
- **Why after the event:** when an event falls through, the buyers' money is still with us.
- **Why Razorpay only:** India is not in the list of regions where Stripe lets a platform collect payments and pay sellers later.
  Money taken through Stripe is shown apart.
- **Paying once:** the payout, its lines and its ledger entry are one transaction behind a lock on the account. A workflow named
  after the payout sends it. Each try first looks for a transfer that carries the payout's id, then asks with that id as
  Razorpay's idempotency key: Razorpay does not document how long it remembers a key. Only a clear refusal ends a payout.
  An answer that is lost, late or unreadable is asked for again, because the money may have moved.
- **Refused:** the ledger entry is reversed and the money is due again, so the next morning makes a new payout.
- **Reached the bank:** asked once a day, because Razorpay documents no webhook for it. The bank's reference (UTR) is kept.
- **Revisit when:** a second provider pays organizers (then it gets an interface), or one organization's ledger is slow to add up.

### D27. Bank details pass through, and only an owner can change them
- **Decision:** PAN and account number go to Razorpay and are never written down: not in a table, the audit log, an
  idempotency record or a log line. We keep the holder's name and the last 4 digits. A test searches every table for them.
- **Against a stolen login:** only owners may change the account, API keys may not, every owner gets a mail before the change is
  sent, and nothing is paid out for 24 hours. That holds back a payout that was already written down too, because a
  transfer goes to whichever bank account Razorpay has when it is made.
- **Why not a page of Razorpay's:** its documents describe none that a platform can send organizers to.

### D28. A refund can come back
- **Problem:** a buyer's bank can return a refund days after the provider reported it as paid.
- **Decision:** the refund remembers which attempt was paid. A failure of that attempt posts a `refund_returned` entry, and
  the order is "Refund refused" again, with its button. Old news of that attempt then changes nothing.
- **Ledger:** entries are unique per kind, reference and attempt, so the same refund can be paid, come back and be paid again.

### D29. The sales report counts days in India
- **Problem:** "yesterday" differs by timezone, and one organizer can have venues in several.
- **Decision:** a day is a day in India, for every store. A sale counts on the day it was made and a refund on the day it was
  given, so a finished day never changes. Figures come from the ledger, as on the Money page, so the two always agree.
- **Limits by design:** at most a year at once. The CSV is streamed in pages, so a large one does not fill the memory, and
  every download is written in the activity because it holds buyers' addresses.

### D30. The activity shows names, and leaves sales out
- **Problem:** the audit log held ids, and one flash sale writes ten thousand lines between two role changes.
- **Decision:** names are looked up when the log is read, so a renamed event shows its present name. What will be gone (a
  revoked key) has its name written down. Sales are hidden until someone asks for them.
- **One list of actions** in `packages/shared` types what may be recorded, sorts it into kinds, and makes the screen fail the
  typecheck when an action has no sentence.

### D31. Webhooks: Kafka decides what to send, a table in Postgres decides when
- **Flow:** outbox, then Kafka, then `WebhookFanOut` writes one delivery per address, then `WebhookSender` sends it.
- **Why not send from the Kafka consumer:** one address that hangs would hold up every other organizer's messages, and
  Kafka has no "again in five hours". A queue table has both: rows are taken by making them due a minute later, so two
  workers never take the same one, and a crash only delays it.
- **Fairness:** each worker has 400 messages on their way at most, about 60 of one organization and 20 to one address. At most 20 tests
  and repeats wait for one address.
- **Retries:** after 5 seconds, then four times longer each time up to 12 hours, with some randomness, until three days have passed.
  What failed for good stays listed and can be sent again, which is our dead letter queue.
- **The queue table has no row-level security,** like the outbox: the worker reads it for every organization, and it holds ids only.
- **At least once:** a message can arrive twice and out of order. Its id stays the same, also for "Send again".
- **An address that is off** gets nothing later: what happened before it was turned on is compared by time and left out.

### D32. Signing secrets are computed, not stored
- **Decision:** each secret is an HMAC of the address's id under `WEBHOOK_SIGNING_KEY`. A copy of the database holds none.
  It has a key of its own, so that changing the login secret after an incident does not break every organizer's check.
- **Format:** Standard Webhooks, which has ready-made checks in most languages.
- **Price:** one secret cannot be replaced without removing its address, and changing the address keeps it. The form says so. That needs a number per address, and comes when someone asks.

### D33. Calling addresses that strangers choose
- **Risk:** an address could lead into our own network, such as a cloud's metadata service.
- **Decision:** https only, never a private or special range, and no redirects. The check is made on the resolved address at the
  connection itself, so a name that changes in between does not get past. Names are resolved without the process's few
  lookup threads, so a name server that hangs holds up nobody else. The address stays out of traces, since it may hold a token. An answer is cut off at 64 KB and 10 seconds.
- **A message holds ids and amounts**, nothing about the buyer. Software that needs more asks the API with its key.

### D34. The API description is checked by the compiler
- **Problem:** a description written by hand drifts, and one generated from decorators says nothing about answers.
- **Decision:** `apps/api/src/openapi` describes each route with schemas that carry their TypeScript type. The answer must be
  exactly what the controller returns, or the typecheck fails. Address, method and status are read from the controller. A
  test fails for a route that is neither described nor listed as private.
- **Not checked:** limits such as the longest name are typed twice, here and in the request class.
- **From it:** `GET /v1/openapi.json`, the page at `/docs`, and `packages/sdk`. No new dependency.
- **The SDK** gives every change an idempotency key and tries again by itself, so a lost answer does not sell twice.

### D35. Reports have database connections of their own
- **Problem:** a year of orders takes seconds to read, and twenty downloads at once would leave sales without a connection.
- **Decision:** reports read through `TenantDb.forReport`: four connections, read only, 20 seconds a query. When all are taken for
  ten seconds the answer is 503. One organization can keep others' reports waiting, but never a sale.

### D36. API keys cannot read the activity
- **Reason:** it names the team, with addresses. A key at a till that leaks should not give those away.

### D37. The map can change at any time, the seats never
- **Problem:** published events hold stock for each seat, so a venue in use cannot get other rows. But a map drawn wrong, or
  drawn after sales began, should not need a new venue.
- **Decision:** `PUT /v1/venues/:id/map` replaces the placement of every section and the stage, and nothing else. A placement
  only says where a section is drawn; tickets, holds and live availability go by seat. Of two changes at
  the same moment one is refused with 409 `busy.retry`: waiting would keep database connections from the sales.
- **Cost:** the public seat map may now be kept for 5 minutes instead of an hour. The lists of seat ids, which are larger, still
  keep for an hour.

### D38. The editor draws with SVG and shares the buyer's geometry
- **Decision:** where a section lies comes from `seat-geometry.ts`, the same code that draws the buyer's map, so both agree. The
  drawing itself is SVG and not the buyer's PixiJS: a section is one shape and one dashed line per row, where the dashes
  are the seats. A ground of 50,000 seats is 72 sections, and only the dragged one is drawn again.
- **Everything has a field.** Dragging is quick, but the sliders and numbers beside the map can do all of it, exactly and without a pointer.
- **Bend is an angle,** how much of a circle the longest row covers. The API keeps a radius, which nobody can picture.
- **Overlaps are a warning, not an error.** A balcony over the stalls is real, and only the organizer knows.

## 5. How it is proven

| Promise | Proof |
|---|---|
| Each role can do exactly what the table says | `apps/api/test/access.e2e.test.ts`: every role against every permission, over HTTP |
| Nobody reaches another organization's people | The same file: an owner of one organization cannot list, change or remove the other's |
| A removal or new role counts at once | The same file |
| No password exists before its address is proven | `apps/api/test/account.e2e.test.ts` |
| An invitation ends with its sender's rights | `apps/api/test/access.e2e.test.ts` |
| Sold, held and free add up, and money balances after refunds | `apps/api/test/sales.e2e.test.ts` |
| A buyer sees their own rows in every store and nobody else's | `apps/api/test/rls.test.ts`, `apps/api/test/sales.e2e.test.ts` |
| Explore shows only what is on sale, and finds it by every filter | `apps/api/test/discover.e2e.test.ts` |
| The public read sees no draft, buyer or sale, and cannot write | `apps/api/test/rls.test.ts` |
| Only a draft can be changed, by its own organization, completely or not at all | `apps/api/test/catalog.e2e.test.ts` |
| A map changes under an event on sale without changing a seat, only by its own organization, whole or not at all | The same file |
| Overlaps are found, also where rows line up exactly, and a stadium of touching blocks has none | `apps/web/src/modules/shows/helpers/__test__/venue-map.spec.ts` |
| An organizer adds a venue, draws its map, takes a step back, saves and removes it | `apps/web/e2e/organizer.spec.ts` |
| Closed or started events sell nothing online, and open payments still finish | `apps/api/test/store.e2e.test.ts` |
| A payout is sent once: two runs at once, a crash, a lost answer, a forgotten key | `apps/api/test/payouts.e2e.test.ts`, `apps/api/test/razorpay-route.test.ts` |
| A refund the bank sends back is owed again, and all accounts end at zero | `apps/api/test/checkout.e2e.test.ts` |
| A day's figures are the same on the report, the CSV and the Money page | `apps/api/test/sales.e2e.test.ts` |
| The activity names who, what and whom, only within one organization | The same file |
| Webhooks arrive signed, are tried again, given up, and sent again by hand | `apps/api/test/worker.test.ts` |
| Nothing connects to a private address, also not through a public name | `apps/api/src/worker/services/__test__/webhook-transport.spec.ts` |
| Our signature is the one other libraries check | `apps/api/src/common/webhooks/__test__/signature.spec.ts`, `packages/sdk/src/__test__/sdk.spec.ts`: the published example |
| The API description is complete, and the SDK is made from it | `apps/api/src/openapi/__test__/openapi.spec.ts`, `packages/sdk/src/__test__/sdk.spec.ts` |
| No table holds a PAN or account number | `apps/api/test/payouts.e2e.test.ts` |
| A refused refund is sent once per retry, and an old refusal cannot stop a new one | `apps/api/test/checkout.e2e.test.ts` |
| A reset link works once and ends every session | `apps/api/test/account.e2e.test.ts` |
| Mail cannot be used to flood or to find accounts | The same file |
| Browsers may send every method the web app uses | The same file. Phase 3 allowed only GET and POST, so "Let these tickets go" never reached the API from a browser |
| Sign-up to dashboard, invite and join, reset, settings, passkey login | `apps/web/e2e/organizer.spec.ts`, on a phone and a desktop screen |
| A sale shows up for the organizer, and a refund undoes it for both sides | `apps/web/e2e/organizer.spec.ts`: one browser buys, another refunds |
| No store can take the address of one of our pages | `apps/web/src/app/__test__/reserved-addresses.spec.ts` |

## 6. Known limits

- Two owners who demote each other in the same instant can leave an organization without an owner. Its admins keep
  working; giving it an owner again is a support task until there is a platform admin.
- Audit events for members are written after the library's change, not in its transaction. A crash between the two loses the event.
- Someone who chose the light theme sees a dark page while their account loads.
- Pages the web server renders (Explore, stores) reach the API from the web server's address, so all visitors share one
  rate limit of 1,200 requests a minute there. Before launch the web server has to pass on each visitor's address in a
  way nobody else can, which depends on what stands in front of it.
- When two people draw the same map at once, the last one to save wins. The activity shows both.
- A venue's name, city, timezone, sections and seats cannot be changed, and a venue cannot be deleted. Add another one instead.
- The browser's form makes venues in India's timezone, with rows named A, B, C. The API takes others.
- Anyone can open a store and be listed on Explore, under any name, also one that looks like another organizer's.
- Explore's city list names the 100 cities with the most events; the search finds the others.
- Explore compares prices as numbers, which is right while every store sells in one currency.
- Payouts have only met a fake Razorpay. Before launch: Route has to be switched on for our account by Razorpay, its
  eligibility rules checked, and one real transfer made in test mode.
- Transfers come out of our Razorpay balance, and Razorpay normally settles that to our own bank after a few days. Before
  launch, settle with them how the money for tickets sold weeks ahead stays available, or payouts will be refused.
- A payout that Razorpay has but has not settled may follow a bank change. Ask Razorpay.
- When Razorpay takes a new bank account and its answer is lost, the page shows the old last 4 digits until it is sent again.
- A wrong PAN or legal name cannot be corrected in Kataar, only the bank account. It takes the Razorpay dashboard.
- If Razorpay creates an account and our answer or write is lost, sending the same details again finds it. Sending different
  ones is refused, and needs the dashboard.
- A transfer someone reverses in the Razorpay dashboard is not noticed.
- An event that did not take place is still paid out two days after its end, unless its orders were refunded by then.
- Refunds after a payout come out of the next one. An organizer who never sells again leaves Kataar with that loss.
- An organizer's money taken through Stripe is shown, but has no way out yet.
- A refund on its way whose last webhook is lost stays "Refund on its way": reconciliation asks the provider about payments only.
- A refused refund that was then paid by hand outside Kataar stays "owed" in the ledger: nothing can mark it as paid.
- Many webhook addresses that hang at the same time can still delay the others. More workers help; pausing such an address is the real fix.
- Webhook deliveries are kept forever. Delete those older than a month once the table is large.
- Every API key may do everything a key can. Keys for one purpose come when an organizer hands one to somebody else.
- The SDK is private. Publishing it needs the final product name, an npm account, and a build to JavaScript with type declarations.
- An idempotency key is remembered for 24 hours. The same sale sent again after that is a new sale.
- The target of 99.9% of webhooks within 5 seconds is not measured yet: the development machine was too busy for a fair number.
- A person in several organizations starts each session in the one they joined first.
