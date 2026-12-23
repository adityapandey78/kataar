# Phase 5 decisions: waiting room and bot protection

Started 2026-12-23. Part 1, the queue, is built and has no screens yet: the switch can be set through the API, but our store pages cannot sell an
event that has it on until part 2.

## 1. Scope

| Part | Delivers | State |
|---|---|---|
| 1. Queue | Sales that open at a set time, the waiting room, admission that follows how fast the API can hold seats | Built |
| 2. Screens | The buyer's waiting page; the organizer's switch, opening time and live view of the queue | Designed |
| 3. Shield | Tickets per person, a challenge for browsers, speed rules, a risk score, bots of our own that attack it, a fairness report | Outlined |
| 4. Proof | 1M people in one queue and 250k buyers past it, on this laptop as far as it goes | Outlined |

Each part is one pull request.

**Chosen by the owner on 2026-12-23:** a switch per event, sign-in before joining, and our own small Node service instead of
Cloudflare Workers for now.

**Left out, on purpose:**

| Not built | Why, and when |
|---|---|
| Running at the edge | Needs a Cloudflare account and a domain. The service keeps no state of its own, so it can move (Phase 8) |
| Selling the waiting room to other platforms | Ours has to hold first |
| Rate limits per API key | `PLAN.md` gave them to an edge in front of the API. This gate stands beside the API, so they come with the speed rules of part 3 |
| 15M people | A laptop cannot show it. The design is counted for it below, the test runs in staging (Phase 8) |

## 2. High-level design

```mermaid
flowchart LR
  Buyer -->|"1. who am I (signed in)"| API
  API -->|pass| Buyer
  Buyer -->|"2. pass, for a place"| Gate[gate, small Node service]
  Buyer -->|"3. the room's state, same answer for everyone"| Cache[CDN] --> Gate
  Buyer -->|"4. place, when its number is called"| Gate
  Gate -->|admission| Buyer
  Buyer -->|"5. hold seats, with the admission"| API
  Gate <--> Valkey[(Valkey)]
  API -->|"how fast holds are"| Valkey
  API --> Postgres[(Postgres)]
```

The idea that makes it cheap: **a waiting person costs nothing.** The gate does not know or tell each person's position. It publishes
one small answer per event, the same for everybody, and each browser works out its own position from it. One answer can be kept by a CDN for a
second, so 15M people waiting reach us as a few requests a second.

**What a buyer goes through**

| Room | Page says | Behind it |
|---|---|---|
| Not open yet | "Sales open at 12:00. Everyone here by then gets a random place" | Joining gives a number: 1, 2, 3 |
| Opens | "You are number 48,210" | The numbers so far are shuffled, once, for everyone |
| Open, joined later | "You are number 912,004" | Behind everyone who was there, in order of arrival |
| Called | The seat map | The browser trades its place for an admission, valid for 10 minutes |
| Sold out | "Sold out" | Nobody else is called |

## 3. Low-level design

**Event, two new columns**

| Column | Means |
|---|---|
| `sales_open_at` | Null: on sale as soon as it is published, as today. Otherwise no online holds before it, with or without a waiting room |
| `waiting_room` | Off unless switched on |

Both are part of the draft, like the date. Moving the opening of a published event comes with the screens.

**Three signed notes, one format** (`packages/shared/src/helpers/signed-note.ts`): what it is for, event, person, number or nothing, end time, HMAC-SHA256.

| Note | Made by | Read by | Lives | Proves |
|---|---|---|---|---|
| Pass | API, for a signed-in buyer | gate | 10 minutes | This person may join this room |
| Place | gate | gate, and the browser for its number | Until the event starts | This number is theirs |
| Admission | gate | API, on every hold | 10 minutes, or until they have bought | They were called |

A note for one purpose is refused for another. The API also checks that the admission names the signed-in buyer, so a copied one is useless. An event id has one spelling
everywhere (`UuidPipe` in the API): Postgres takes capitals for the same id, Valkey and the notes would not, and every other spelling would be an empty queue of its own.

**Gate** (`apps/gate`: Fastify and Valkey, no framework above it, no database)

| Route | Answers |
|---|---|
| `POST /rooms/:eventId/places` | The buyer's place. Asking again gives the same one |
| `GET /rooms/:eventId` | State, opening time, highest number called, and after opening the seed and size of the draw. `cache-control: public, max-age=1`. From the process's memory, also for ids that are no room |
| `POST /rooms/:eventId/admissions` | An admission, or 409 when the number has not been called |

**Valkey, per event** (all keys share the `{eventId}` tag, so they live on one shard)

| Key | Holds |
|---|---|
| `room:{eventId}:event` | From the API: status, opening, start, places left. Every 2 s while sales are open, once a minute before that and when closed. Gone 8 s after the next one was due |
| `room:{eventId}:hold-speed` | Each API process's hold p99 for this event, of the last seconds |
| `room:{eventId}:last` | Highest number given |
| `room:{eventId}:places` | Person to number, so nobody gets two |
| `room:{eventId}:queue` | Seed and size of the draw, highest position called, how many came, the rate |
| `room:{eventId}:admitted` | Until when each person let in may choose |
| `room:{eventId}:inside` | The same for those still choosing. The API takes a buyer out when they hold seats |
| `room:{eventId}:calls` | The last 30 s, to know who was called and is not here yet |
| `room:{eventId}:caller`, `room:{eventId}:reporter` | Which gate calls in this second, and which API process reports until the next report is due |
| `rooms` | Which events have a room, and whose they are. From the first pass until the event starts |

All of a room is gone a day after its event starts.

**The draw.** The numbers 1 to N given before opening go through a shuffle that can be computed for one number at a time: a Feistel network keyed by a
random seed, repeated until the result is at most N. Every number lands on its own position, and nothing is sorted or stored. The hash of the seed is
published before the sale and the seed at opening, so anyone can check that the draw was not changed afterwards.

**Calling people.** Once a second one gate process, whoever gets the lock, does:

```
room   = min(20,000, places left) - inside - called in the last 30 s and not here yet
called = called + min(room, rate for one second, how many wait)
```

`rate` grows by a fixed step when it is what holds people back and holds are quick, and is halved when they are slow: every API process writes the p99 of its
last holds to Valkey, and the target is the 50 ms of `PLAN.md`. When no API process reports the event, nobody is called.

**The API's side** (`apps/api/src/modules/rooms`) hands out passes and reports the event. The gate never asks the API anything, and a pass for an event
it already knows comes from Valkey.

## 4. Decisions

### D1. Every event can open its sales at a set time
- **Problem:** today an event is on sale the moment it is published. A queue needs a moment everybody waits for.
- **Decision:** `sales_open_at` on the event, checked where a hold is placed. It is worth having without a waiting room too.
- **Alternative:** a time only for events with a waiting room. The same work for less.

### D2. Browsers compute their own position, nobody is told
- **Problem:** 15M people who each want to know their position.
- **Alternatives:** a live connection each, as `PLAN.md` says. One of our processes held 14,000 (`docs/benchmarks/phase-3.md`), so 15M would need more than
  1,000 processes doing nothing but waiting. Or a question each every 5 s: 3M requests a second to Valkey.
- **Decision:** one public answer per event that a CDN can keep for a second.
- **Cost:** a position is a second or two old, and the page has to ask again. Nobody can tell in a queue.

### D3. A shuffle that is computed, not a sorted list
- **Alternatives:** a sorted set with a random score, as `PLAN.md` says. It holds 15M entries in one key, and "who is number 48,210" is a question to Valkey for each person.
- **Decision:** two counters and a keyed shuffle. The person to number list is still needed so that nobody has two places, but it is touched once a person.
- **Why it is fair:** arriving first gives nothing, and arriving with ten browsers gives one place, because the place belongs to the account.
- **Cost:** people who left before opening still have a position. They are called and do not come, so the next ones are called 30 s later.

### D4. One shared secret between API and gate
- **Alternatives:** Ed25519 key pairs, as `PLAN.md` says and as tickets have. They matter when whoever checks must not be able to sign: a scanner at the door. Here
  both sides are ours, and HMAC is far cheaper to check on every hold.
- **Decision:** `GATE_SECRET`, HMAC-SHA256.
- **Revisit when:** another platform checks our admissions itself.

### D5. Only taking seats needs an admission
- **Decision:** the API asks for an admission when a hold is placed online, and nowhere else. A checkout needs a hold, so it is covered. The seat map stays open to look
  at, because it is served from a cache.
- **Selling at the box office** goes through the organizer's own access and skips the room, as it skips the opening time.

### D6. The number of people let in follows the API, not a setting
- **Alternatives:** a number per minute the organizer types in. Too low wastes the sale, too high brings it down, and nobody knows it beforehand.
- **Decision:** the rule in section 3, event by event, measured only on buyers the gate let in. One number for the whole API would let one organizer's slow sale, or a
  crowd that is refused at the door, decide how fast everybody else's queue moves. It is how TCP finds the speed of a line: a little more while it goes well, half when it does not.

### D7. The API writes what the gate needs to Valkey, the gate asks nobody
- **Alternatives:** the gate asks the API over HTTP: an address, a secret and a rate limit more, and a second way to notice that the API is down. Or the API writes
  when an event changes: the write to Valkey can fail after Postgres has committed, and then the gate is wrong for good.
- **Decision:** the API writes the state of every open room every 2 s, one process for each room, and what it wrote ends by itself. A missed write is repaired by the
  next, and silence means that the API is down. Organizations are served side by side, so one with too many rooms delays only its own.

### D8. No more people inside than there are places left
- **Problem:** 300 places and 5,000 people let in is a queue that ends in "taken" for most of them.
- **Decision:** the places left limit how many choose at the same time, both when people are called and when they come. When people do not buy, the next ones are called.
- **Cost:** the last places sell a little slower. Expired holds are taken back before counting, or a room with nobody inside would stay sold out for good.

### D9. A place lets its buyer in once
- **Decision:** after 10 minutes without a purchase the buyer queues again, at the end. Asking again within the 10 minutes gives the same end time, so a reload costs nothing and gains nothing.
- **One purchase.** Within the turn a buyer can release seats and choose others, but once they have bought, the admission is used up. Otherwise the first one called could
  buy again and again for 10 minutes.

## 5. How it is proven

| Claim | Test |
|---|---|
| Every number gets one position, and all positions are used | Property test over random sizes and seeds (`packages/shared`) |
| The first to arrive have no advantage, and those who come together are separated | Unit tests: the average position over many seeds, and neighbours after the draw |
| One account, one place, also when asked 50 times at once | Integration test on real Valkey (`apps/gate/test/gate.test.ts`) |
| Several gates draw once and call each number once | Same file |
| No hold without an admission, or with someone else's, an old one or one for another event | Integration test on the API (`apps/api/test/waiting-room.e2e.test.ts`) |
| One admission buys once, and another spelling of the event id opens no second queue | Same file |
| Too slow an API lets fewer people in, a dead one nobody | Unit test on the rule, integration tests on both sides of Valkey |
| A buyer waits, is called and buys | Not yet: browser test, phone and desktop, with part 2 |
| 1M people in one queue with a flat load on the API | Not yet: `load/`, on a quiet laptop, part 4 |

## 6. What `PLAN.md` said before

| Plan until 2026-12-23 | Here | Why |
|---|---|---|
| Cloudflare Workers | A Node service | Chosen by the owner |
| Position over a live connection | One public answer, asked for every few seconds | D2 |
| Sorted sets in Valkey | Two counters and a computed shuffle | D3 |
| Ed25519 admission tokens | HMAC with one secret | D4 |
| Bound to passkey and device | Bound to the signed-in account | Buyers may also sign in with a mailed code. Shield weighs which one it was |

## 7. Known limits

- Accounts are free, so one person can make several. That is what part 3 is for: until then the queue is fair between accounts, not between people.
- If Valkey loses its data, the queue starts again and everyone joins anew. It needs saving to disk and a replica in production.
- Our store pages cannot sell an event with the switch on until part 2. The API's description says so.
- Every pass still costs one small Postgres query, for the store's name in the address. The crowd that joins at the opening is what part 4 has to measure.
- An organization's open rooms are reported one after the other. With hundreds open at the same time, its own queues slow down; others do not.
- With few holds in two seconds, one slow one counts as slow for all of them, and that queue takes some seconds to get its speed back. Part 4 tunes the numbers.
- The gate writes no traces yet, and does not limit requests by address. What it answers without a signed note comes from memory and is
  meant for a CDN; asking for an admission again and again costs about half a millisecond each, and speed rules for that come with part 3.
- We know the seed before opening. The published hash shows that it did not change, not that nobody of ours looked at it.
