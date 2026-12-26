# Bots and limits

A bot is a program that acts like a person, only faster and a thousand times at once. Resellers use bots to buy the tickets that Asha wants.
No single trick stops them. Kataar has several small walls, one behind the other. Each one makes a bot slower, or more expensive, or gives it less.

A few words first:

- **Rate limit:** how many requests somebody may send in some time.
- **Window:** that time. A **fixed window** begins, counts, ends, and begins again from zero.
- **Turnstile:** a check by the company Cloudflare. It looks at the browser and decides whether a person sits there. Most people see nothing of it.
- **Proxy, load balancer:** a server that stands in front of ours and passes requests on.
- **Fail open, fail closed:** what a check does when it is broken. Open lets everybody through. Closed lets nobody through.

## What people see

**Asha** sees almost nothing.
1. She presses "Join the waiting room". Behind the page her browser solves a check, usually without a question.
2. If Cloudflare wants something from her, a small window opens. She can leave it with "Not now".
3. She buys 2 tickets. The organizer allows 4 for one person. When she tries to take 3 more, she reads "You can take 2 more tickets for this event."

**Somebody who wants to block seats** holds them, lets the time run out, and holds again. After ten times without paying they read "You have held tickets 10 times without buying. Try again later."

**The organizer** sets the number of tickets for one person when they make the event. The form suggests 10. After the sale they open "Who got tickets": how many people have 1 ticket, how many have 2, how many did not get through the check, and how long people waited.

## The idea in one picture

```mermaid
flowchart TD
  R["A request"] --> A["Address: 1,200 a minute"]
  A --> K["API key: 1,200 a minute for each key"]
  A --> B["Buyer, before the queue or a hold: Turnstile, once an hour for each event"]
  B --> G["Gate: 10 asks in 10 seconds for each account"]
  G --> Q["The draw: a random place, one for each account"]
  Q --> H["Hold: tickets for one person, ten holds without paying"]
  B -->|"event without a waiting room"| H
  H --> F["Fairness report: who got tickets"]
```

Read it from top to bottom as "what is counted": first where the request comes from, then who sends it, then what that person already has.

## How it works, step by step

### 1. A limit for each address

Before anything else runs, a hook in `apps/api/src/common/http/http-protections.ts` counts the request for its address. More than 1,200 in a minute answers 429, "too many requests", and the header `retry-after` says how long to wait. The number is the setting `RATE_LIMIT_PER_MINUTE`.

The counting is in `apps/api/src/common/http/rate-limit.ts`, and it is short:

```ts
  try {
    assertConnected(valkey);
    const count = await incrementWithExpiry(valkey, key, windowSeconds);
    if (count <= limit) {
      return 0;
    }
    return Math.max(1, await valkey.ttl(key));
  } catch (error) {
    // Fail open: a Valkey hiccup must not take the whole API down.
    logger.warn(`Rate limit check skipped: ${describeError(error)}`);
    return 0;
  }
```

One key in Valkey, one number that goes up, and an end time. The end time is set only with the first request (`EXPIRE ... NX`). Otherwise somebody who never stops asking would push the end further and further away, and stay locked out for ever.

Three details:
- **IPv6:** one home connection has billions of addresses. So we count the first 64 bits as one address.
- **Health checks have no limit.** A load balancer asks them all the time. If they were refused, it would think that the server is ill.
- **Payment webhooks have no limit either.** Razorpay sends thousands from a few addresses. Their signature keeps others out.

### 2. A limit for each API key

An organizer's software may run on ten servers with ten addresses. So each API key has the same number once more (`apps/api/src/modules/auth/guards/principal.guard.ts`). Only a key that we know is counted. Otherwise somebody could guess a million keys and fill our memory with a million counters.

### 3. Who is asking? The address behind a load balancer

In production a load balancer stands in front. Then **every** request comes from the load balancer's address. If we counted that one, all buyers together would share 1,200 requests a minute. The sale would lock itself out.

The load balancer writes the real address into a header, `X-Forwarded-For`. But anybody can write that header. A bot would send a new made-up address with each request, and no limit would ever stop it.

So the API gets a list of the proxies that it may believe: the setting `TRUSTED_PROXIES` (`apps/api/src/config/env.ts`). It reads the header **from the end**:

```
pseudocode
X-Forwarded-For: 198.51.100.1, 203.0.113.7, 10.0.0.2      the request comes from 10.0.0.1
trusted: 10.0.0.0/8

10.0.0.1       trusted, go on
10.0.0.2       trusted, go on           (our website, which asks for a visitor)
203.0.113.7    not trusted: this is the visitor. Stop.
198.51.100.1   never looked at. The visitor wrote it.
```

Each proxy adds the address that it has really seen, at the end. What a visitor writes is always further to the front, so we never come to it.

In production the API does not start without this setting. A wrong guess would show only on the day of the big sale. If there is no proxy, one has to write `none` (`docs/decisions/phase-8.md`, D1).

**Two more places had to learn this:**
- The **website** also asks the API while it draws a page. It passes the visitor's address on (`apps/web/src/common/services/visitor.ts`), or all visitors would count as one: the website.
- The **sign-in library** read the header itself. We give it the right address in a header of our own, which always overwrites what the client sent (`apps/api/src/modules/auth/helpers/fastify-bridge.ts`). Without that, somebody could guess passwords for ever, each time with a new address (`docs/decisions/phase-1.md`, D16).

### 4. The bot check

All limits so far count addresses and accounts. Accounts are free. A bot with 1,000 accounts has 1,000 places in the draw. So before something scarce, the browser must solve a check. This is in `apps/api/src/modules/shield/services/bot-check.ts`.

When is it asked?
- Before the pass for a waiting room.
- Before a hold, at an event without a waiting room.
- Before "Tell me if tickets come back".

Once solved, it counts for one hour at this event. The box office and API keys are never asked.

**The conversation:**

1. Asha's page asks for a hold, as if there were no check.
2. The API answers 422, `shield.check_required`, and says where to get the check.
3. The browser loads Cloudflare's script and gets a token, a long text that says "solved".
4. The page sends **the same request again**, now with the token in the header `x-kataar-check`.
5. The API asks Cloudflare whether the token is real. If yes, it remembers it for an hour and goes on.

The page does not have to know beforehand whether a check is needed. So the check can be switched on while people have the page open.

**One solved check is one account.** Cloudflare says that a token works once. But it notices a second use only after some seconds. In that time one person could solve one check, and a hundred bot accounts could use it. So we mark the token as used before we ask Cloudflare. From the same file:

```ts
  private async markUsed(token: string): Promise<boolean> {
    const key = `shield:token:${createHash('sha256').update(token).digest('base64url')}`;
    const answer = await this.tryValkey(
      () => this.valkey.set(key, '1', 'PX', TOKEN_MS, 'NX'),
      WAS_SET,
    );
    return answer === WAS_SET;
  }
```

`NX` again: only the first request can set it. The token is stored as a hash, so nobody who can read Valkey finds one that still works.

### 5. When Cloudflare is down

Now there are two bad choices: refuse every buyer, or let every bot in. We let people in, and count how many (`unchecked`). The queue and the other limits still hold. A sale that ends for everybody is worse than one with some bots in it.

But then a bot would like to **make** the check fail. So one failed question is not enough. From the same file:

```ts
  /** One question without an answer is asked again. Only when nobody gets one, the buyer goes on without. */
  private async judgeWithoutAnswer(
    service: TurnstileService,
    reason: string,
  ): Promise<BotCheckVerdict> {
    const now = this.clock.now().getTime();
    this.troubleSince ??= now;
    const mayBeOutage = now - this.troubleSince >= OUTAGE_MS;
    if (mayBeOutage && !(await this.isAnswering(service))) {
      // ... log it
      return BOT_CHECK_VERDICT.NO_ANSWER;
    }
    // ... log it
    throw checkBusyError();
  }
```

Two things must be true before the door opens:

1. **Questions have gone wrong for 10 seconds.** The clock starts at the first one that fails, and every yes or no from Cloudflare stops it. While others get answers, the trouble is with this one token, and its buyer reads "try again".
2. **A question of our own fails too.** `isAnswering` asks Cloudflare about a token that we made up. If any answer comes, Cloudflare is fine, and somebody is sending tokens that make our questions fail.

The first version looked only at the time since the last **answer**. On a quiet process that was long ago, so one single failure opened the door. We found that while writing this guide. Our security review then found that waiting alone is not enough: a bot can wait too. That is where the second point comes from.

What counts as trouble is a short list: no answer within 2 seconds, an error of their server, an answer that nobody can read, a problem with our own key, or "you ask too much". Everything else is a no. With a list of what is **bad**, a bot would look for a word that is not on it.

There is also a limit of 100 questions at the same time for each process. Whoever comes on top is told to try again, before their token is used up. Otherwise a flood of false tokens would make our own questions slow, and that would look like an outage.

### 6. Limits for one person

These are checked in the same transaction that takes the seats. The rules are plain functions in `apps/api/src/modules/inventory/domain/buyer-limits.ts`:

| Rule | Answer | Number |
|---|---|---|
| Tickets for one person at this event | `hold.person_limit` | Set by the organizer, up to 50, or no limit |
| One purchase in one turn of the waiting room | `hold.admission_used` | 1 |
| Holds that were never paid | `hold.too_many_unpaid` | 10 |

**Counted, not stored.** There is no column "Asha has 2 tickets". Each hold counts her orders again, with an index on event and buyer. So a refund gives her allowance back by itself, and no number can be wrong.

**Counted twice.** Asha could send two requests in the same moment. Both count "2 tickets so far", both are allowed, and she has too many. That is why the code in `apps/api/src/modules/inventory/services/place-hold.ts` counts:
1. **before** it locks a seat, so that somebody who is refused does not keep seats away from others just by asking,
2. and **after** its hold is written. A unique index allows one active hold for each buyer and event. From that moment her other requests have to wait or fail, and nothing can be bought unseen.

**How long do unpaid holds count?** From the same file as the rules:

```ts
export const unpaidSince = (now: Date, holdTtlSeconds: number) =>
  subMilliseconds(now, Math.max(HOUR_MS, 2 * MAX_UNPAID * holdTtlSeconds * SECOND_MS));
```

As long as twenty holds take, and at least an hour. With holds of 8 minutes that is 2 hours and 40 minutes. The first version said "ten in one hour". But only seven holds of 8 minutes fit into an hour, so it never stopped anybody. Two reviews found it. The test had used holds of one minute (`docs/decisions/phase-5.md`, D27).

### 7. The fairness report

`GET /v1/events/:id/fairness` shows what came of all this (`apps/api/src/modules/sales/services/fairness.service.ts`). It counts and names nobody.

How many different people met the check is counted with a **HyperLogLog**. That is a small structure, 12 KB at most, that knows how many different things it has seen, to about one in a hundred. It cannot say which ones. So we can count people without keeping a list of them.

The report says "did not get through the check" and not "bots blocked". Somebody who closes the page looks the same as a bot, and we do not want to show a number that we cannot stand behind (D35).

## The data

| Valkey key | What is in it | How long |
|---|---|---|
| `ratelimit:ip:<address>` | Requests of this address | 1 minute |
| `ratelimit:key:<key id>` | Requests of this API key | 1 minute |
| `ratelimit:check:<buyer>` | Requests to the bot check, at most 10 | 1 minute |
| `shield:{eventId}:passed:<buyer>` | This buyer has solved it here | 1 hour |
| `shield:token:<hash>` | This token has been used | 5 minutes |
| `shield:{eventId}:asked`, `:through`, `:unchecked` | How many different people | 90 days |

In Postgres: `max_tickets_per_person` on the event, and the index `holds_event_buyer_idx`. The gate counts in its own memory (`apps/gate/src/speed.ts`).

Some routes have a small limit of their own: 5 reports about an event and 20 greeting videos for one address in an hour, 30 "Tell me" requests for one account in a minute, and 5 mails of one kind to one mailbox in 10 minutes.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where in the code |
|---|---|---|
| Valkey is away | Limits for addresses and keys let everybody through at once. Nobody waits for it | `assertConnected` in `apps/api/src/common/cache/valkey.module.ts` |
| Valkey is away during the bot check | Everybody is asked each time. One token could then serve several accounts, until Cloudflare notices | `tryValkey` in `apps/api/src/modules/shield/services/bot-check.ts` |
| Cloudflare does not answer anybody | For 10 seconds buyers read "try again". Then they go on without a check, and are counted | `judgeWithoutAnswer`, same file |
| Cloudflare's script does not load in the browser | No way around it. The page says that it could not load. "It did not load" is also what a bot would say | `apps/web/src/common/services/turnstile.ts` |
| Many people share one address, such as an office | 1,200 a minute is generous. The text of the refusal says that others count too | `apps/api/src/common/http/http-protections.ts` |
| Somebody writes a false `X-Forwarded-For` | It is never reached when reading from the end | `apps/api/src/app.setup.ts` |
| `TRUSTED_PROXIES` is forgotten, or is the whole internet | In production the API does not start | `apps/api/src/config/env.ts` |
| Two holds of one buyer at once | The second count sees what the first one bought | `apps/api/src/modules/inventory/services/place-hold.ts` |
| An account asks the gate too often | 429. The page waits 10 seconds and asks again, the place is kept | `apps/web/src/modules/event/helpers/room.ts` |

**An attack as a test.** `apps/api/test/shield.e2e.test.ts` sends 15 bot accounts, with ten requests each at once: without a check, with a made-up one, or all with the same solved one. Together they get the tickets of one account. Three bots that solve a check each get no more than the limit. Five people get theirs.

## Why this way, and not the popular other way

**A picture puzzle (captcha) for everybody, at sign-in.**
- Good: easy to understand, and it stops simple bots.
- Why not: at sign-in it would meet everybody who only wants to see their tickets. And a bot could make its accounts weeks before the sale. We ask at the last moment before something scarce. An own puzzle would not help either: bots solve puzzles, and we cannot see what Cloudflare sees on millions of websites (D31).

**Token bucket or sliding window instead of a fixed window.** A token bucket fills slowly and each request takes one out, so there is no hard edge.
- Good: smoother, and nobody gets twice the limit.
- Why not now: with a fixed window a caller can send 1,200 at the end of one minute and 1,200 at the start of the next. Our limit is there to stop floods, and twice as many is no flood. The code says so in a `ponytail:` comment, with the sliding window as the next step.
- When we would: if the limit became part of a price, "1,000 requests a minute for this plan".

**Limits in the memory of each process.**
- Good: no network, very fast.
- Why not in the API: with ten processes everybody would have ten times the limit.
- When we do: in the gate. There, a count in Valkey would cost as much as the question it saves (D28).

**Ready packages, `@fastify/helmet` and `@fastify/rate-limit`.** Two more dependencies for about 40 rows of code that do exactly what we want (`docs/decisions/phase-1.md`, D15).

**Fail closed.** When the counter is broken, refuse everybody.
- Good: no attacker gets through during a problem.
- Why not: a broken cache would take the whole shop down. The hard rules, such as "no seat twice" and "4 tickets for one person", are in Postgres, and they do not fail open.
- When we do: for everything about money and seats.

**A table with a count for each person.** One more row to lock on every hold, and one more number to correct after each refund (D26).

**A secret between the website and the API, that proves who asks.** One more key to keep and to change (`docs/decisions/phase-8.md`, D1).

## Limits today

- **The check is off until there are real keys.** It was tried only against a stand-in of our own that does what Cloudflare's documents say. In production without keys the API writes a warning.
- **A check can be bought** for a fraction of a rupee. It makes a thousand accounts cost money. It does not make them impossible.
- **We count accounts, not people.** Two accounts are two persons for us.
- **One account can still keep seats off sale for half of the time,** and two that take turns for all of it (D27).
- **The gate has no limit for one address.**
- **There is no risk score.** It would be made of guesses before the first real sales.
- **The website's own port must be closed to the internet.** Whoever reaches it directly could choose an address. That is an open step of the server work ([servers](./19-servers.md)).

## Questions you may be asked

**How do you stop bots?**
Not with one thing. An address and an API key have a limit for requests. Before the queue, each account has to pass a check by Cloudflare. In the queue the order is random, so being fast gives nothing. And at the end one account can only get as many tickets as the organizer allows. Each wall can be passed, but together they make it slow and expensive to get many tickets.

**How does your rate limiter work?**
It is a fixed window in Valkey. For each address there is one counter that ends after a minute. The first request creates it with its end time, and every request adds one. Above the limit the answer is 429 with the seconds to wait. It is simple and it needs one round trip. The weakness is the edge of the window, where somebody can send twice the limit.

**What happens to the limits when Valkey is down?**
They let everybody through. We decided that a cache must not be able to take the shop down. It also happens at once: we look whether the connection is alive before we ask, because the client would otherwise wait up to 15 seconds for each request. What must never fail open, such as the number of tickets for one person, is counted in Postgres.

**How do you know a user's address behind a load balancer?**
The load balancer adds it to `X-Forwarded-For`. We know the addresses of our own proxies, read that header from the end, skip those, and take the first other one. What a client wrote itself stands further to the front, so we never use it. In production the server refuses to start if nobody has said which proxies there are.

**Two requests of the same person arrive in the same moment. Can they buy more than the limit?**
No. We count once before we take seats, and once more after the hold is written, in the same transaction. A unique index allows only one active hold for each buyer and event. So when we count the second time, no other request of this buyer can still slip in. If we counted only before, both could pass. We have a test that shows it.

**Cloudflare is down on the day of your biggest sale. What now?**
For the first 10 seconds buyers are told to try again. If questions have gone wrong for 10 seconds, and a question of our own gets no answer either, people go in without the check, and the report counts them. The queue is still random, and the limit for one person still holds. We preferred a sale with some bots to no sale. If the outage is long, we can also take the keys out of the settings, and the check is off.

**Why not let the bot find out what makes your check fail?**
Because then it would do that on purpose. We keep a short list of what is trouble on Cloudflare's side, and everything we do not know counts as "no". And its own failures open nothing, however many it sends: before the door opens we ask about a token of our own, and Cloudflare answers that one.

**Your report says "did not get through the check". Why not "bots blocked"?**
Because we cannot know that. A person who closes the page looks the same as a bot that gives up. An organizer may show this number to a newspaper, so it must be true. We also count with a HyperLogLog, which gives the number of different people to about one percent and keeps no list of who they were.

## Read the code in this order

1. `apps/api/src/common/http/rate-limit.ts`: the counter, and why it lets people through when it is broken.
2. `apps/api/src/common/http/http-protections.ts`: where it runs, for whom not, and the safety headers.
3. `apps/api/src/config/env.ts`: `TRUSTED_PROXIES` and what production refuses.
4. `apps/api/src/modules/shield/services/bot-check.ts`: the check, one use for each token, and what an outage is.
5. `apps/api/src/modules/inventory/domain/buyer-limits.ts`: three rules for one person, as plain functions.
6. `apps/api/src/modules/inventory/services/place-hold.ts`: where they are counted, twice.
7. `apps/gate/src/speed.ts`: the limit in memory, in 25 rows.
8. `apps/web/src/common/hooks/use-bot-check.tsx`: how the page sends the same request again.
9. `apps/api/test/shield.e2e.test.ts`: the attack.
10. `apps/api/test/http-protections.e2e.test.ts`: visitors behind a load balancer, and made-up addresses.
