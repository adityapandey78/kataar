# The waiting room

When far more people want tickets than there are, they cannot all buy at once. The waiting room puts them in a queue, in a random and fair order, and lets in only as many as the shop can serve.
It is a small program of its own, called the **gate** (`apps/gate`). It has no database. An organizer switches it on for one event at a time.

A few words first:

- **HMAC:** a signature made with a secret. Whoever has the secret can sign, and can check a signature. Everybody else can do neither.
- **Seed:** a random text from which a computer works out something that looks random, always in the same way.
- **Lua script in Valkey:** several commands that run as one piece. No other command gets in between.
- **CDN:** servers all over the world that keep a copy of an answer and give it to many people.

## What people see

**Asha wants to see a big show at Rang Bhavan. Sales open on Friday at noon.**

1. At 11:40 she opens the page, signs in and presses "Join the waiting room". Her browser solves a check that she is no robot ([bots and limits](./09-bots-and-limits.md)).
2. She reads "You are in the draw", with a countdown. She can close the page and come back, on another device too.
3. At noon she reads: **"You are number 48,210"**, with how many people are ahead of her and about how long it will take.
4. The queue moves. When her place is reached, the page says "It is your turn". She has 10 minutes to choose. The clock starts when she looks at the page, not while the tab is hidden.
5. She holds seat B12 for ₹500 and pays. Now her turn is over. If she wants more, she joins again, at the end.

Ravi joined at 11:59 and got number 912. That is fair: everybody who is there before noon has the same chance. To come early, or to reload the page all morning, gains nothing.

**The organizer** sees four numbers: how many joined, wait, were let in, and are choosing now.

## The idea in one picture

```mermaid
flowchart LR
  asha["Asha's browser"] -->|"1. who am I?"| api["API"]
  api -->|"pass, 10 minutes"| asha
  asha -->|"2. pass"| gate["Gate"]
  gate -->|"place with a number"| asha
  asha -->|"3. how far is the queue? same answer for all"| gate
  asha -->|"4. place, when it is called"| gate
  gate -->|"admission, 10 minutes"| asha
  asha -->|"5. hold B12, with the admission"| api
  api -->|"event and speed, every 2 s"| vk[("Valkey")]
  gate <-->|"all state of the queue"| vk
```

**The gate and the API never call each other.** Asha's browser carries signed notes from one to the other. What the two must know about each other they leave in Valkey.

## How it works, step by step

### 1. Three signed notes

| Note | Who signs it | Who reads it | How long | What it says |
|---|---|---|---|---|
| **Pass** | API | Gate | 10 minutes | "This is Asha, she is signed in" |
| **Place** | Gate | Gate | Until sales end | "Asha joined as number 7,301" |
| **Admission** | Gate | API, on every hold | 10 minutes | "It is Asha's turn" |

A note is a small JSON text with its signature behind it (`packages/shared/src/helpers/signed-token.ts`). It names its purpose, the event and the person. So a pass does not work as an admission, and Asha's admission does not work for Ravi. The secret, `GATE_SECRET`, is known to the API and to the gate, and to nobody else.

This is why the gate needs no database. It does not have to look up who Asha is. The note tells it, and the signature proves it.

### 2. Joining: one person, one number

Asha sends her pass. The gate gives her the next number: 1, 2, 3 and so on. This runs as one Lua script, from `apps/gate/src/scripts.ts`:

```lua
  local ends = redis.call('HGET', KEYS[3], ARGV[2])
  if ends and tonumber(ends) <= tonumber(ARGV[3]) then
    redis.call('HDEL', KEYS[3], ARGV[2])
    redis.call('HDEL', KEYS[1], ARGV[2])
  end
  local known = redis.call('HGET', KEYS[1], ARGV[2])
  if known then return {tonumber(known), 0} end
  local number = redis.call('INCR', KEYS[2])
  redis.call('HSET', KEYS[1], ARGV[2], number)
  // ...
  return {number, 1}
```

In words: if her last turn is over, forget it. If she has a number, give the same one again. Otherwise count one up. Because it is one piece, 50 requests of one account at the same time still get one number. There is a test for exactly that, in `apps/gate/test/gate.test.ts`.

This is not yet her position in the queue. It only says that she was the 7,301st to join. The position comes from the draw.

The number belongs to the **account**. Ten browsers of Asha have one place.

### 3. The draw: a shuffle that nobody has to store

At noon the order must become random. The obvious way is to put 15 million people into a list and shuffle it. We do something else: we have a **formula** that turns each number into a position. Everybody can use the formula for their own number, and nobody needs the list.

It has to keep one promise: two numbers never get the same position, and no position stays empty. From `packages/shared/src/helpers/draw.ts`:

```ts
export const positionOf = async (number: number, { seed, size }: Draw): Promise<number> => {
  if (number > size) {
    return number;
  }
  const key = await crypto.subtle.importKey(/* ... an HMAC key made from the seed */);
  // Shuffles the smallest square of a power of two that holds everyone, and goes on until it lands on one of them
  const half = 2 ** Math.max(1, Math.ceil(Math.log2(size) / 2));
  let index = number - 1;
  do {
    index = await shuffled(key, index, half);
  } while (index >= size);
  return index + 1;
};
```

And the shuffle inside it, from the same file:

```ts
const shuffled = async (key: HmacKey, index: number, half: number): Promise<number> => {
  let [left, right] = [Math.floor(index / half), index % half];
  for (let round = 0; round < ROUNDS; round++) {
    const mixed = new DataView(
      await crypto.subtle.sign('HMAC', key, encoder.encode(`${round}:${right}`)),
    ).getUint32(0);
    [left, right] = [right, (left + mixed) % half];
  }
  return left * half + right;
};
```

This is a **Feistel network**, an old idea from encryption. How to explain it:

1. Cut the number into two halves, left and right.
2. Make a random-looking value from the right half and the seed. Add it to the left half.
3. Swap the halves. Do this 6 times.

**Why two numbers never meet:** each round can be undone. If you know the result, you know `right`, so you can make the same value again and take it away. What can be undone cannot send two numbers to the same place.

**Why the loop:** the shuffle works on a square, here 4,096 × 4,096 = 16,777,216 positions for 15 million people. If the result is above 15 million, it is shuffled once more, until it fits. This is called cycle walking. The square is at most four times as large as the crowd, so on average it takes four tries or fewer.

**An example from the tests:** for 5 people and the seed `one`, the numbers 1, 2, 3, 4, 5 get the positions 5, 2, 1, 4, 3.

**Who comes after noon** has a number above `size`. For them the formula gives the number itself, so they stand behind everybody of the draw, in the order they came.

### 4. Proof that we did not cheat

We choose the seed. Could we choose one that is good for a friend? To make that visible, the gate shows the **hash** of the seed from the beginning, long before noon. A hash is a fingerprint: from the seed you get it easily, and from it you cannot get the seed. At noon the gate shows the seed itself. Everybody can check that it fits the fingerprint. So the seed was not changed after people had joined.

The first gate that sees a room makes the seed from 32 random bytes and writes it with `HSETNX`, "set only if it is not there". A second gate in the same moment reads the first one's seed.

### 5. "How far is it?": one answer for everybody

Every waiting page asks `GET /rooms/:eventId` again and again. The answer is **the same for everybody**: the state, how many are called so far, and after noon the seed and the size of the draw. Asha's browser works out her position from it, with the same `positionOf` (`apps/web/src/modules/event/hooks/use-drawn-position.ts`).

This is the most important idea of the whole design. One same answer can be kept by a CDN for a second (`cache-control: public, max-age=1`). Then a crowd of millions is only a few requests each second for the gate. If each answer were personal, nothing could be kept.

The gate answers from its memory, also for event ids that do not exist. A stranger who asks nonsense never reaches Valkey.

| The room is | The page asks again after |
|---|---|
| Waiting for the opening | 30 seconds, or at the opening, plus up to 2 seconds by chance |
| Open | 4 to 6 seconds |
| Sold out | 10 to 15 seconds |
| Not answering | 2 to 4 seconds |

The chance matters. Without it everybody who saw the same countdown would ask in the same moment.

### 6. How many are let in

Once a second one gate decides how many people it calls. It looks at four things: who waits, who is inside, how many tickets are left, and **how fast the API is**. From `apps/gate/src/calling.ts`:

```ts
  if (slowestHoldMs === null) {
    return { call: 0, rate };
  }
  const room = Math.max(0, maxBuyersInside(placesLeft) - inside - calledNotYetHere);
  const wanted = Math.min(room, waiting);
  if (slowestHoldMs > SLOW_MS) {
    const half = Math.max(1, Math.floor(rate / 2));
    return { call: Math.min(half, wanted), rate: half };
  }
  return { call: Math.min(rate, wanted), rate: wanted >= rate ? rate + STEP : rate };
```

- It begins with 10 people a second.
- While holds are quick (99 of 100 under 50 ms), it lets in 10 more each second: 10, 20, 30.
- When holds are slow, it cuts the number in half at once.
- When no API reports at all, `slowestHoldMs` is null, and nobody is called.

It is how TCP, the protocol under the internet, finds the speed of a connection: careful up, quick down. No organizer has to guess a number.

**Never more inside than there are tickets.** With 300 places left, at most 300 people may choose at once, and never more than 20,000. Otherwise 5,000 people would come in to read "sold out".

**People who left.** Somebody joins, goes to bed and is called. The gate keeps their room free for 30 seconds. Then it calls the next one. A person who comes later is still let in, if there is room.

How does the gate know the speed? Each API process measures the holds of people who were let in (`apps/api/src/modules/inventory/services/hold-speed.ts`), and writes the slowest one of a hundred to Valkey every 2 seconds, for each event alone. So a slow sale of another organizer does not slow this queue.

### 7. Going in, and buying

When `called` has reached Asha's position, her page sends the place, and the gate runs the script `ADMIT`. It answers with one of these:

- **The end of her turn,** in 10 minutes. If she asks again after a reload, she gets the same end, so a reload gains nothing.
- **Not called yet**, or **full** for the moment: the page tries again by itself.
- **Used:** she had her turn. Join again.

Now she holds B12. Her request carries the admission in the header `x-kataar-admission`. The API checks the signature, the event and the person (`apps/api/src/modules/inventory/services/admissions.ts`). For that it asks nobody, not even Valkey. Without a good admission the answer is `hold.not_admitted`.

As soon as she holds a seat, she no longer counts as "inside", and the next person is called. When she has paid, her turn is over. The hold remembers when its turn began. So somebody who pays late, and has a new turn by then, keeps the new one.

### 8. How the API tells the gate about the event

Every 2 seconds the API writes a short report to Valkey: status, opening, end of sales, places left (`apps/api/src/modules/rooms/services/rooms.service.ts`). A key with `NX` picks one API process for each room. The report ends by itself 8 seconds after the next one was due.

Before it counts the places, it takes back holds that ran out. Otherwise a room with nobody inside would stay "sold out" for ever, because usually the next buyer's request does that work.

### 9. Moving the opening

The band is late, and the organizer moves noon to 1 pm. Until sales have opened, that is allowed. If the draw has just happened, the gate undoes it (`UNDO_DRAW`): nobody is inside any more, and all who join before 1 pm are in the next draw. The seed stays, or every place that a phone has kept would be worthless.

After a pause between two batches of tickets the queue begins anew, with a new seed, because everybody knows the old one ([tickets and batches](./06-tickets-and-batches.md)).

## The data

Everything is in Valkey. `{eventId}` in curly brackets keeps all keys of one room on the same server, which the scripts need. The names are in `packages/shared/src/helpers/room-keys.ts` and `apps/gate/src/keys.ts`.

| Key | Type | What is in it |
|---|---|---|
| `rooms` | Hash | Events with a room, and whose they are |
| `room:{eventId}:event` | Text | The API's last report |
| `room:{eventId}:hold-speed` | Hash | How long holds take now, for each API process |
| `room:{eventId}:last` | Number | The highest number given |
| `room:{eventId}:places` | Hash | Person to number |
| `room:{eventId}:queue` | Hash | `seed`, `size`, `called`, `arrived`, `rate` |
| `room:{eventId}:admitted` | Hash | Until when each person may choose |
| `room:{eventId}:inside` | Sorted set | The same people, sorted by when their time ends, to count them |
| `room:{eventId}:calls` | Sorted set | Calls of the last 30 seconds |
| `room:{eventId}:waits` | Hash | How many came in after how many minutes, for the fairness report |
| `room:{eventId}:caller`, `:reporter` | Text | Which process does the work in this moment |

A day after the sale ends all of it is gone, but for the waits, which stay for 90 days.

In Postgres there are only settings: `sales_open_at` and `waiting_room` on the event, and `admitted_at` on the hold. The browser keeps the place in its local storage, with the hash of the draw it is for.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where in the code |
|---|---|---|
| The API dies or gets no answer from Postgres | Its report ends after about 10 seconds. Nobody is called any more, everybody keeps their place | `slowestHoldMs` in `apps/gate/src/calling.ts` |
| The API gets slow | Half as many are called each second | `apps/gate/src/calling.ts` |
| One gate of several dies | The others go on. The whole queue is in Valkey, and a gate only has a copy of it | `apps/gate/src/rooms.ts` |
| Two gates do the draw in the same moment | `HSETNX` lets the first one win | `DRAW` in `apps/gate/src/scripts.ts` |
| Two gates call people in the same moment | The script raises `called` only if it is still what this gate has read | `CALL`, same file |
| All gates are down | Pages say that the waiting room does not answer and that the place is kept, and go on asking. Events without a room sell on | `apps/web/src/modules/event/helpers/room.ts` |
| Valkey does not answer | The view comes from memory. To join or go in answers 503, "try again". Nobody is called | `apps/gate/src/app.ts` |
| Valkey has lost its data | A new seed, so a new hash. The page sees that its place is for another draw, and offers to join again | `placeForDraw` in `apps/web/src/modules/event/helpers/room.ts` |
| A gate has just started and knows no rooms | It says "not now" (503), never "no such room" (404). For somebody who waits, 404 would mean that the place is lost | `ROOMS_UNREAD` in `apps/gate/src/rooms.ts` |
| Somebody shares an admission | It names one account and one event, so it helps nobody else | `apps/api/src/modules/inventory/services/admissions.ts` |
| One account asks a hundred times | 10 requests in 10 seconds, then 429. The page waits and asks again | `apps/gate/src/speed.ts` |
| Buyers let their holds run out | The API takes them back before it counts, and the queue moves on | `loadOpening` in `apps/api/src/modules/rooms/services/rooms.service.ts` |

## Why this way, and not the popular other way

The reasons stand in `docs/decisions/phase-5.md`, D1 to D14.

**First come, first served.**
- Good: everybody understands it, and it needs no draw.
- Why not: the fastest connection wins, and bots are the fastest. Everybody presses in the same second. With the draw, arriving first gives nothing.
- When we do: after the opening. Whoever comes late stands at the end, in order.

**One big sorted list in Valkey.** Each person gets a random score, and Valkey sorts. Our own plan said this at first.
- Good: a few lines of code, and "which position has Asha?" is one command.
- Why not: 15 million entries in one key, and that one command for each person, again and again. With a question every 5 seconds this is 3 million a second (D2, D3). The formula needs two counters.
- When we would: for a queue of some thousands it is the simpler choice.
- What we still store: person to number, so that nobody has two places. It is touched once for each person who joins.

**A queue in Kafka or SQS.** These are queues for messages.
- We did not write down a reason against them. What the design shows: a message queue hands out work in order, and it cannot tell a person where they stand. The order would be the order of arrival, and people who left would have to be taken out.
- When it is right: for work between servers. We use Kafka for [events and mails](./10-events-mails-webhooks.md).

**A live connection for each person who waits.**
- Good: everybody hears at once.
- Why not: one of our processes held 14,000 connections. For 15 million that is more than 1,000 processes that only wait (D2).

**A ready service: Cloudflare Waiting Room or Queue-it.**
- Good: they run close to the buyers, all over the world, and nothing has to be built.
- We did not write down a comparison with them. What is written: the owner chose our own small Node service instead of Cloudflare **Workers** for now, and the gate keeps nothing itself, so it can move to the edge later. Two things here also need our own numbers: it lets people in by how fast *our* holds are, and never more than *our* places left.

**The gate inside the API.** The gate meets the whole crowd and does almost nothing for each person. The API meets few people and does a lot. As two programs, a crowd at the door does not take the processor away from those who are paying. So the gate is Fastify and Valkey, with no framework above and no database.

**Ed25519 keys instead of one secret.** With a key pair, whoever checks cannot sign. Our tickets need that, because a scanner at the door could be stolen. Here both sides are ours, and HMAC costs far less on every hold (D4).

## Limits today

- **Not tried with a large crowd.** The target is 15 million people, because about 13 million tried for three shows in September 2024 (`PLAN.md`). A test with 1 million is planned and not done. There are no measured numbers for the gate yet.
- **No CDN in front yet.** The answer is made for one, but it is not set up.
- **We know the seed before the opening.** The hash shows that it did not change. It does not show that nobody of ours looked at it.
- **Valkey must not lose its data.** In production it needs saving to disk and a second copy. That is not set up yet.
- **Nobody is called outside the page.** There is no push message or mail for "your turn".
- **Each pass still costs a small question to Postgres,** for the name of the store. If a million people join within minutes, that has to be measured.
- **The gate has no limit for one address,** only for one account, and it writes no traces.
- **It counts accounts, not people.** Somebody with five accounts has five places. The bot check makes each account cost something.

## Questions you may be asked

**Why does a ticket shop need a waiting room at all?**
Because the crowd is far larger than the number of tickets, and it comes in one second. If everybody reaches the database, it falls over, and nobody can buy. With a queue only as many people come in as the system can serve, and the others know where they stand. It also makes the sale fair, because the order is drawn and does not depend on who has the fastest connection.

**How do you give 15 million people a random order without sorting them?**
Each person gets a counting number when they join. At the opening we publish a random seed. A formula, a Feistel network, turns each number into a position, and no two numbers get the same one. Each browser runs it for its own number. So the server stores only a counter and the seed, and one answer serves everybody.

**How can I trust that the draw was fair?**
Before people join, we publish the hash of the seed. At the opening we publish the seed. You can check that it fits the hash, and you can work out every position yourself. So we could not pick another seed after we saw who joined. What it does not prove is that nobody of ours knew the seed before, and we say that openly.

**Why is one same answer for everybody so important?**
Because a CDN can keep it. Then a million people who ask every five seconds cost the gate a few requests a second and not 200,000. As soon as the answer has "your position" in it, no cache helps any more. So we moved the personal part into the browser.

**How do you decide how many people to let in?**
We follow the speed of the API. While 99 of 100 holds take less than 50 milliseconds, we call 10 more people each second than before. When they are slower, we cut the number in half. It is the idea of TCP congestion control. There are two limits on top: never more people inside than there are tickets left, and nobody at all when the API has stopped reporting.

**The API must know that somebody has waited. Does it ask the gate?**
No, they never talk to each other. The gate signs a small note with the event, the person and an end time, and the browser brings it along. The API checks the signature with the shared secret, which takes a fraction of a millisecond and no network. If they called each other, a crowd at the gate would become load on the API.

**You run several gates. How do they not call the same people twice?**
All state is in Valkey, and each important step is one Lua script. To raise the number called, a gate says "it was 200, make it 230". The script does it only if it is still 200. So of two gates one wins and the other does nothing. The same idea protects the draw: the size is written only if it is not there yet. A test runs two gates side by side.

**What happens when Valkey dies in the middle of a sale?**
People see the last known state, because the gate keeps it in memory. Nobody can join or go in, and they are told to try again. Those who have an admission can still be checked, because that needs only the secret. If Valkey comes back with its data, the queue goes on. If the data is gone, the queue starts anew with a new seed, and the page notices by the hash and offers to join again. That would be bad, so production needs a replica and saving to disk.

## Read the code in this order

1. `packages/shared/src/helpers/draw.ts`: the shuffle, about 50 rows, with its tests in `packages/shared/src/helpers/__test__/draw.spec.ts`.
2. `packages/shared/src/helpers/signed-token.ts`: the three notes.
3. `apps/gate/src/calling.ts`: how many are called, as one plain function.
4. `apps/gate/src/scripts.ts`: join, draw, call and admit, each in one piece.
5. `apps/gate/src/rooms.ts`: puts the scripts together, once a second.
6. `apps/gate/src/app.ts`: the three routes and their answers.
7. `apps/api/src/modules/rooms/services/rooms.service.ts`: the pass, and the report for the gate.
8. `apps/api/src/modules/inventory/services/admissions.ts`: how the API checks a turn and ends it.
9. `apps/web/src/modules/event/helpers/room.ts`: what the page shows and when it asks again, without React.
10. `apps/gate/test/gate.test.ts`: every promise, with a real Valkey.
