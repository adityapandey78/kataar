# The live seat map

When somebody takes a seat, everybody who looks at the same map sees it go, within about a second. Nobody has to reload the page.
This chapter is about the server: how it knows which seats are free, and how it tells thousands of browsers at once. How the browser draws the map is in [the buyer's pages](./16-buyer-pages.md).

A few words first:

- **Valkey:** a very fast store that keeps its data in memory. It is the open version of Redis.
- **Bit:** the smallest piece of data, 0 or 1. Eight bits are one byte.
- **SSE (server-sent events):** a normal HTTP answer that never ends. The server keeps writing into it, and the browser reads each piece as it comes. `EventSource` is the browser's built-in reader for it.
- **Tick:** one round of a job that repeats after a fixed time.

## What people see

1. Asha opens the page of a play at Rang Bhavan. The map shows free and taken seats.
2. Ravi, on another phone, holds seat B12 for ₹500. On Asha's map B12 turns grey, about half a second later.
3. Ravi does not pay. After some minutes his hold runs out, and B12 becomes free again on Asha's map.
4. Asha's train goes through a tunnel. Her connection breaks. When it comes back, the map is right again by itself.
5. Now and then Asha taps a seat that is gone already, because her map was a second old. She reads that the seat is no longer available, and picks another one.

Step 5 is allowed on purpose. The map may be a little late. The sale may never be wrong.

## The idea in one picture

```mermaid
flowchart LR
  ravi["Ravi holds B12"] --> hold["HoldsService"]
  hold -->|"1. decides, in a transaction"| pg[("Postgres")]
  hold -->|"2. after the commit: the bit of B12 = 0"| vk[("Valkey: one bit for each seat")]
  pg -->|"every 5 s: rebuild all bits"| vk
  vk -->|"every 0.5 s: read all bits"| live["LiveAvailabilityService in each API process"]
  pg -->|"every 0.5 s: standing places"| live
  live -->|"only what changed"| asha["Asha and thousands more, over SSE"]
```

**Postgres decides, Valkey remembers, the API compares.** Twice a second each API process looks at the whole state of an event, compares it with what it saw before, and sends the difference. There are no messages like "seat B12 was taken" between the servers, so no such message can get lost.

## How it works, step by step

### 1. Every seat gets a number

When an event is published, each seat gets a `seat_index`: 0, 1, 2 and so on. The number never changes. It is also the position of the seat's bit in Valkey: 1 means free, 0 means taken.

A stadium with 50,000 seats needs 50,000 bits. That is about 6 KB, less than a small picture. To read the state of the whole stadium is one `GET`.

Bit 0 is the **highest** bit of the first byte, because Valkey's command `SETBIT` counts like that. The browser has to count the same way, so both use the same helpers, in `packages/shared/src/helpers/seat-bits.ts`.

### 2. A hold changes the bits, after the commit

`apps/api/src/modules/inventory/services/holds.service.ts` takes the seat in Postgres. Only when that transaction has succeeded, it calls `liveSeats.mark(...)`:

```ts
    const { seatIndexes, ...hold } = await this.tenantDb.withTenant(orgId, (tx) =>
      placeHold(tx, { ...wanted, now, isLastTry }),
    );
    this.liveSeats.mark(eventId, seatIndexes, LIVE_SEAT_STATE.TAKEN);
    return hold;
```

There is no `await` before `mark`. The buyer does not wait for Valkey, and an error there is only logged. If the update is lost, the next rebuild repairs it.

`mark` runs a small Lua script inside Valkey. A Lua script runs in one piece: no other command gets in between. It does nothing for an event that nobody watches, so quiet events cost no memory.

### 3. Every 5 seconds the bits are built again

The copy in Valkey could be wrong: an update got lost, Valkey was restarted, or a hold ran out. So every 5 seconds one process reads the truth from Postgres and writes all bits again. From `apps/api/src/modules/realtime/services/live-availability.service.ts`:

```ts
  /** Whoever gets the key does it for every process; it expires when the next one is due. */
  private async rebuildIfDue(orgId: string, eventId: string): Promise<void> {
    const isOurs = await this.valkey.set(`live:{${eventId}}:rebuild`, '1', 'PX', REBUILD_MS, 'NX');
    if (!isOurs) {
      return;
    }
    await this.liveSeats.rebuild(eventId, async () =>
      packSeats(await this.inventory.loadFreeSeats(orgId, eventId)),
    );
    await this.holds.reclaimAllExpiredHolds(orgId, eventId);
  }
```

`NX` means "set only if it is not there". So of ten API processes, one gets the key and does the work for all. The key goes away by itself after 5 seconds. Nobody has to be the "leader", and if that process dies, another one gets the key next time.

**The dangerous moment.** Reading 50,000 seats takes some milliseconds. What if Ravi takes B12 after Postgres was read, but before the bits are written? The old answer would make B12 free again.

So a rebuild has three parts:

1. **Begin:** open an empty list of changes.
2. **Read Postgres.** Every `mark` that happens now changes the bit, and also adds a note to the list.
3. **Finish:** write what Postgres said, then repeat all notes from the list.

From `apps/api/src/modules/inventory/services/live-seats.ts`:

```ts
// Stores what Postgres said, then repeats the changes made since it was asked, so none is undone.
const FINISH = `
  redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
  for _, change in ipairs(redis.call('LRANGE', KEYS[2], 1, -1)) do
    local index, free = string.match(change, '^(%d+):(%d)$')
    redis.call('SETBIT', KEYS[1], index, free)
  end
  redis.call('DEL', KEYS[2])`;
```

### 4. Every half second the state is compared

Each API process has one **channel** for each event that somebody watches there. A channel holds the list of viewers and the last state. Every 500 ms it does this (same file, `refresh`):

```ts
    const [seats, remaining] = await Promise.all([
      this.liveSeats.read(eventId),
      this.inventory.loadRemainingPlaces(orgId, eventId),
    ]);
    // ...
    const before = channel.state;
    channel.state = { seats, ...remaining };
    const delta = before && deltaBetween(before, channel.state);
    if (delta) {
      await this.send(channel, messageOf('delta', delta));
    }
```

The number of viewers does not change the number of reads. One viewer or 14,000: two small reads for each tick.

Standing places have no bits. How many are left is a sum, and it comes from Postgres on every tick (`loadRemainingPlaces`).

The comparison itself is in `apps/api/src/modules/realtime/domain/availability-delta.ts`. It uses XOR, an operation on bits that gives 1 where two values differ:

```ts
  for (let byte = 0; byte < after.seats.length; byte++) {
    const now = after.seats[byte] ?? 0;
    const changed = now ^ (before.seats[byte] ?? 0);
    if (changed === 0) {
      continue;
    }
    // ... look at the 8 bits of this byte: 1 now means freed, 0 means taken
  }
```

Eight seats are compared at once, and most bytes are equal. So 50,000 seats are 6,250 quick steps.

### 5. The viewers get it

The route is `GET /v1/store/:store/events/:eventId/live`, in `apps/api/src/modules/realtime/controllers/realtime.controller.ts`. What happens when Asha connects:

1. Are there already 20,000 viewers in this process? Then the answer is 503, "Too many viewers here; try again".
2. Does the event belong to this store, and is it published? If not, 404.
3. The channel is prepared: the first tick must have a state. If the state cannot be read for about 2 seconds, the answer is 503.
4. The answer begins, with type `text/event-stream`.
5. The first message is a **snapshot**: all bits, about 8 KB for 50,000 seats, and the number of standing places.
6. After that come **deltas**: `taken`, `freed` and the places left in a section.
7. Every 15 seconds comes a comment, `: still here`, so that no proxy in between thinks the connection is dead.

The browser's part is short, in `apps/web/src/common/hooks/use-live-availability.ts`: a snapshot replaces everything, a delta changes some seats.

**Reconnecting needs no memory.** After a break the browser connects again and gets a new snapshot. The server does not have to know what this browser has missed. The first thing in the stream tells the browser how long to wait before it tries again: a random time between 1 and 5 seconds. So when a server restarts, 14,000 browsers do not come back in the same moment.

### 6. Being fair to the process

To write to 14,000 connections takes a while, and Node does one thing at a time. So after every 500 writes the process lets other work run (`WRITES_PER_TURN`). A hold does not wait behind a long list of viewers.

A viewer with a very slow connection does not read, and its unread messages pile up in our memory. Above 256 KB we close that connection. The browser comes back and starts with a fresh snapshot.

## The data

| Where | Name | What is in it | How long |
|---|---|---|---|
| Postgres | `event_seats.seat_index` | The position of the seat's bit | For ever |
| Valkey | `live:{eventId}:seats` | One bit for each seat of the event | 1 minute after the last rebuild |
| Valkey | `live:{eventId}:changes` | Changes made while a rebuild runs | Until the rebuild ends |
| Valkey | `live:{eventId}:rebuild` | "Somebody has rebuilt this in the last 5 seconds" | 5 seconds |
| API memory | `Channel` | Viewers of one event, and the last state | While somebody watches |

The curly brackets in the keys are a **hash tag**. If Valkey is ever split over several servers, all keys with the same tag stay on the same one. A Lua script needs that, because it may only touch keys on its own server.

What the browser reads is defined once, in `packages/shared/src/contracts/availability.ts`.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where in the code |
|---|---|---|
| Asha taps a seat that was taken a moment ago | The hold is refused by Postgres, the map corrects itself | `apps/api/src/modules/inventory/services/holds.service.ts` |
| The update to Valkey is lost | The rebuild repairs it within 5 seconds | `rebuildIfDue` in `apps/api/src/modules/realtime/services/live-availability.service.ts` |
| Valkey restarts empty | Viewers keep the last state. The next tick rebuilds the bits from Postgres | `tick` and `rebuildIfDue`, same file |
| Valkey or Postgres is away | The tick fails and is logged. We close no connection, the map stands still | `tick`, same file |
| A seat is taken while a rebuild reads | The change is noted and repeated at the end | `apps/api/src/modules/inventory/services/live-seats.ts` |
| A hold runs out, or an order is cancelled | Nobody marks these seats. They show with the next rebuild, at most about 5 seconds later | `isFree` counts an expired hold as free; `reclaimAllExpiredHolds` |
| A tick takes longer than 500 ms | The next one is skipped, two never overlap | `openChannel` in the same service |
| One viewer reads too slowly | Closed at 256 KB of unread data | `send`, same service |
| The process is shut down | All streams end, browsers come back to another process | `beforeApplicationShutdown`, same service |
| Too many viewers in one process | 503, and the browser tries again after 3 to 6 seconds | `apps/api/src/modules/realtime/controllers/realtime.controller.ts` |

`apps/api/test/live-availability.e2e.test.ts` proves the important ones with a real Postgres and Valkey. Two of its names: "corrects itself after Valkey loses everything" and "does not lose a change made while the copy is being rebuilt".

## Why this way, and not the popular other way

**Publish every change to every viewer.** This is what most people build first: a hold sends "B12 taken" through a message channel, and each server passes it on.
- Good: it is fast, and nothing has to be read again and again.
- Why not: one lost message leaves a wrong seat on the map until the page is reloaded. And a burst of holds is a burst of messages, exactly when the servers have the most to do. When we compare states, the map cannot drift away from the truth, and 500 holds in one tick are still one message (`docs/decisions/phase-3.md`, D12).
- When we would: if half a second were too slow, for example in an auction.

**WebSockets.** A connection on which both sides can talk at any time.
- Good: the browser can send too, and there are many libraries.
- Why not: our data flows in one direction only. SSE is plain HTTP, so cookies, proxies and CORS work as usual, and the browser reconnects by itself (D14).
- When we would: if buyers had to send something many times a second over the same connection, such as a chat.

**Every browser asks every few seconds (polling).**
- Good: the simplest of all, and no connection stays open.
- Why not: 14,000 viewers who ask every second are 14,000 requests a second, and almost all answers say "nothing new". If they ask Postgres, the map would take the database away from the buyers.
- When we do: the waiting room works like this, because there an answer that is some seconds old is fine. See [the waiting room](./08-waiting-room.md).

**A service such as Pusher or Ably.**
- Good: somebody else holds the connections.
- We did not write down a reason against it. What the code shows: a service would only carry the messages. To find out what changed, and to repair a wrong map, would still be our work.

**A tick of 250 ms instead of 500.** It would show changes sooner. With 500 ms the promise of one second is kept with about 300 ms to spare, at half the work (D12).

### The numbers

Measured on one laptop on 22 December 2026 (`docs/benchmarks/phase-3.md`). The time runs from the request for the hold until the viewer has the change:

| Viewers | API processes | Half of them within | 99 of 100 within | Slowest | Missed |
|---|---|---|---|---|---|
| 14,000 | 1 | 489 ms | 687 ms | 701 ms | 0 |
| 14,000 | 2 | 399 ms | 600 ms | 605 ms | 0 |

One process held 14,000 viewers in about 200 MB of memory.

## Limits today

- **100,000 viewers is an estimate:** about 8 processes with 14,000 each. We have not measured it. A Mac gives one address only about 16,000 connections, so one laptop cannot try it.
- **One address may open any number of live maps,** up to the 20,000 of the process. The limit for requests counts only the opening of a connection.
- **Each process reads for itself.** Ten processes with viewers of the same event read the same bits ten times. The reads are small, but they grow with the number of processes and of watched events.
- **People in a waiting room do not get the live map** until it is their turn (`docs/decisions/phase-5.md`, D12). A million open connections for people who cannot buy yet would be waste.

## Questions you may be asked

**How do thousands of people see a seat disappear within a second?**
Every seat is one bit in Valkey. When somebody holds a seat, we change the bit after the database has committed. Each API process reads all bits twice a second, compares them with the last ones, and sends only the difference to its viewers over server-sent events. We measured 14,000 viewers on one process, and the slowest saw the change after 701 milliseconds.

**Can two people buy the same seat because the map was old?**
No. The map is only a picture. Postgres decides, with a conditional write in a transaction. If the map was a second old, the second person gets a clear refusal and the map corrects itself. We chose this on purpose: showing may be late, selling may not be wrong.

**Why did you not use WebSockets?**
Because the browser has nothing to say on this connection. Server-sent events are plain HTTP, so our cookies, proxies and rules for other websites work without extra code. The browser also reconnects by itself. If we built a chat, I would choose WebSockets.

**Why do you compare states instead of sending events?**
An event that gets lost leaves a wrong seat until the page is reloaded, and you never notice it. A comparison always starts from the whole state, so the next one repairs everything. It also flattens a burst: 500 holds within half a second become one message. The price is a delay of up to half a second.

**What happens when Valkey restarts and is empty?**
Nobody loses the connection. The viewers keep the last picture. On the next tick one process gets the rebuild key, reads all seats from Postgres and writes the bits again. There is a test that empties Valkey and waits until the map is right.

**There is a race when you rebuild the copy while people buy. How do you solve it?**
The rebuild first opens a list. While we read Postgres, every change is written to the bits and also to the list. At the end, one Lua script stores the answer of Postgres and then repeats the changes from the list. So a seat taken during the read cannot become free again. Repeating a change that Postgres already knew does no harm.

**How would you go to a million viewers?**
First more processes, because they do not talk to each other: at 14,000 each that is about 70. Then I would look at what each one reads, because all of them read the same bits. One reader for each event that puts the finished difference in one place would be the next step. But I would also ask whether a million people need a live map. With a waiting room, only those whose turn it is get one.

**How do you deal with a slow client?**
Node keeps what a client has not read in memory. We look at that number before every write, and above 256 KB we close the connection. The client connects again and gets a fresh snapshot. Without this, a few thousand slow phones could fill the memory of the process.

## Read the code in this order

1. `packages/shared/src/contracts/availability.ts`: what travels to the browser.
2. `packages/shared/src/helpers/seat-bits.ts`: how a seat number becomes a bit, for both sides.
3. `apps/api/src/modules/inventory/services/live-seats.ts`: the bits in Valkey, and the rebuild that loses nothing.
4. `apps/api/src/modules/realtime/domain/availability-delta.ts`: the comparison, as plain functions.
5. `apps/api/src/modules/realtime/services/live-availability.service.ts`: the ticks, the channels and the sending.
6. `apps/api/src/modules/realtime/controllers/realtime.controller.ts`: how the stream is opened, and when it is refused.
7. `apps/web/src/common/hooks/use-live-availability.ts`: the browser's side.
8. `apps/api/test/live-availability.e2e.test.ts`: the promises, tried with real databases.
9. `load/viewers.mjs`: the load test with 14,000 viewers.
