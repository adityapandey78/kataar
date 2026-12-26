# 1. The story

How Kataar started, what was built in which order, and what surprised us on the way. Each part ends with what we learned, because that is what people ask about.

## The problem

In September 2024 tickets for three Coldplay shows in Mumbai went on sale. About 13 million people tried to buy, and the site was down for about 20 minutes. Many who waited felt cheated, and some
tickets turned up elsewhere for many times the price.

A big sale of tickets has four problems at the same time:

1. **Too many people** arrive in the same second, and the site falls over.
2. **Two people want the same seat,** and a careless system sells it twice.
3. **Bots are faster than people,** so whoever has the best script wins.
4. **Money and tickets come apart:** somebody pays, the connection breaks, and there is no ticket.

Most ticket sites were built for quiet days and then made to survive the loud ones. Kataar was planned the other way round: first the hard minute, then everything else.

## The idea

One sentence from the plan: *Organizers sell, buyers get a fair shot, nothing oversells, nothing crashes.*

From it came promises, and each promise had to have two things: something in the system that **enforces** it, and a test that **proves** it.

| Promise | What enforces it | What proves it |
|---|---|---|
| A seat is sold once | Row locks and check constraints in Postgres | 20,000 buyers fight for 500 seats, and exactly 500 are sold |
| Money is exact | A double-entry ledger that the database itself refuses to leave unbalanced | Every line of the ledger adds up to 0 after 86,958 test checkouts |
| A crash loses nothing | Short transactions, and workflows that go on after a restart | Tests that kill the process in the middle of a refund |
| The queue is fair | A random draw at the opening | A report for every sale |

## The order, and why this order

The riskiest part came first. If holding seats under pressure had not worked, nothing else would have been worth building.

```mermaid
flowchart LR
  P0[0 Foundations] --> P1[1 Holding seats]
  P1 --> P2[2 Checkout and money]
  P2 --> P3[3 Store, seat map, tickets]
  P3 --> P4[4 Organizer's web app]
  P4 --> P5[5 Queue, limits, bot check]
  P5 --> P55[5.5 Finding events]
  P55 --> P65[6.5 Everyday tools]
  P65 --> C[Clean-up]
  C --> P8[8 Servers, under way]
  P6[6 Transfer and resale] -.set aside.-> P65
  P8 -.-> P7[7 AI agents, last]
```

### Phase 0: Foundations

**Question:** what has to be right from the first day, because it is painful to change later?

**Built:** one repository, the API, Postgres, sign-up and sign-in, organizations, API keys, a wall between organizations inside the database, an audit log, and tests against a real Postgres.

**Learned:** a wall in the database is cheaper than care in the code. When somebody forgets to say which organization they mean, the database answers with nothing instead of with everything.
More in [accounts and organizations](features/01-accounts-and-organizations.md).

### Phase 1: Holding seats

**Question:** can a thousand people fight for the same seats without one being sold twice?

**Built:** venues, events, and the hold: a seat that is yours for 8 minutes while you pay.

**The surprise:** the first load test sold the right number of seats and missed every target for speed. With 250 holds a second, the slowest one in a hundred took 494 ms. We looked for the reasons and found four:

1. Every request with an API key wrote "last used" into the same row, so all requests of one organizer waited for each other.
2. Right after an event was published, Postgres did not know its size yet, chose the wrong index, and read all 50,000 seats for each hold.
3. An index that seemed helpful made every change of a seat slower.
4. The limit for signing in was shared by everybody. That was a security fault, and the load test found it by accident.

After the fixes: 600 holds a second in one process, with the slowest one in a hundred at 16 ms.

**Learned:** measure before you believe. And an index is something you pay for on every write.
More in [holding seats](features/03-holding-seats.md).

### Phase 2: Checkout and money

**Question:** what happens when the process dies between "the buyer paid" and "the buyer has a ticket"?

**Built:** Razorpay and Stripe behind one interface, webhooks, refunds, the ledger, and a daily check against what the payment companies know.

**The surprise:** the plan was one long workflow for each checkout, waiting for the payment. When we wrote it down, it needed a timer for each checkout, and a race between "the time is up" and "the money came". The
hold already had an end. So we threw the workflow away: two short transactions do the job, and only refunds run as workflows.

**Learned:** the best part of a design is often what you can take out. And a load test found that pricing standing places read the busiest rows in the database; asking a quiet table instead made it about 55 times faster
(from 7.5 ms to 0.135 ms).
More in [checkout and payments](features/04-checkout-and-payments.md) and [money](features/05-money.md).

### Phase 3: The store, the seat map and tickets

**Question:** can a person buy a ticket on a phone, and does it feel alive?

**Built:** the website, a seat map drawn by the graphics card, seats that go within a second, tickets whose code changes every 30 seconds, and mails sent by a second process.

**The surprise:** the website had its own copies of the API's words and types. One side changed, everything compiled, and the browser failed. So both now read them from one shared package, and a difference stops the build.

**Learned:** two copies of the truth will differ. Tested: 50,544 seats at 60 frames a second, and 14,000 people watching one event from one process.
More in [the live seat map](features/07-live-seat-map.md) and [the buyer's pages](features/16-buyer-pages.md).

### Phase 4: The organizer's web app

**Question:** who would use the waiting room if nobody can create an event without writing code?

This phase was planned for later and moved forward for exactly that reason.

**Built:** sign-up for organizers, a dashboard, six roles, an editor for seat maps, orders, refunds, reports, payouts, webhooks, public API documentation and an SDK.

**Learned:** the order in a plan is a guess. Ask again before each phase: who can use what we have now?
More in [the organizer's pages](features/17-organizer-pages.md).

### Phase 5: The queue, the limits and the bot check

**Question:** what do you do with a million people who all arrive at 8 pm?

**Built:** a waiting room in a small service of its own, limits for each address, key and person, a check for robots, a report on how fair a sale was. Also what a crowd needs to stay calm: loading pictures,
clear messages, icons, sounds.

**The surprise:** the plan had a sorted list with a random score for each person, and a live connection for everybody. With 15 million people that means 15 million entries in one key and more than 1,000 servers that only
keep connections open. We replaced both with arithmetic: a shuffle that is **computed**, and one public answer from which each browser works out its own place.

**Learned:** at a large size the cheapest work is the work you do not do.
More in [the waiting room](features/08-waiting-room.md) and [bots and limits](features/09-bots-and-limits.md).

### Phase 5.5: Finding events

**Question:** where do buyers come from?

Until here Kataar only sold. The owner widened it: Kataar also lists what is on in a city. Only what is sold or free on Kataar is listed, and nobody can pay for a better place.

**Built:** Explore with 13 categories, search, city pages, event series and season passes, cancelling with refunds for everybody, performers and sponsors, pictures and short videos, and tickets in batches such as early bird.

**Learned:** showing other people's content brings duties: somebody has to say yes to an organizer, take reports, and be able to take a picture down.
More in [finding events](features/11-finding-events.md) and [dates, passes and changes](features/12-dates-passes-and-changes.md).

### Phase 6: Set aside

Giving a ticket to a friend and reselling it at the price that was paid were planned, and the owner put them aside. Nothing of it is built. A plan is also a list of what you decide not to do yet.

### Phase 6.5: Everyday tools

**Built:** save an event, "tell me if tickets come back", add it to the calendar, move an event to another day, copy an event, sell at a box office.
More in [everyday tools](features/14-everyday-tools.md).

### The clean-up

By now there were hundreds of files, and the owner said plainly that some of them were hard to read. So for a while nothing new was built. Fixed words such as `'paid'` became named constants, types got folders of their own,
big functions were split, comments that repeated the code went away, and the linter now refuses to let any of it come back.

**Learned:** a rule that a machine checks is kept. A rule in a document is forgotten.
More in [tests and quality](features/18-tests-and-quality.md).

### Phase 8: Servers (under way)

**Question:** what is missing before a real person pays real money?

**Built so far:** container images for all four parts, telling visitors apart behind a load balancer, production that refuses the example keys, and scans for leaked keys and faulty packages.
**Still to come:** hosting, backups that have been restored once, alerts, privacy, GST invoices, and the big load test.
More in [servers](features/19-servers.md).

### Phase 7: AI agents (last)

An AI agent that buys a ticket for you, inside limits that you signed. Planned for the end, nothing is built.

## Where the project stands

| Done and tested | Not done |
|---|---|
| Buying from the first page to the ticket, on phone and desktop | Real payments: so far only against a fake payment service that signs its webhooks as the real ones do |
| Everything organizers need to sell | Checking tickets at the door |
| Queue, limits and bot check, built and tested | The queue with a million people, and the bot check with real Cloudflare keys |
| Images that run in CI | A server that runs them |

Say it like this when somebody asks: *"It is complete enough to sell a ticket from start to finish, and it is tested, but it is not in production. The next steps are hosting, backups and a load test on real machines."*

## How we work

1. **Write down what we decide and why.** One document for each phase in `docs/decisions`.
2. **Test first.** A failing test, then the code.
3. **Review after each part:** structure, security, and whether the tests would notice a fault.
4. **Small steps into `master`,** each through a pull request with all checks.
5. **Say what is not known.** Every document ends with its limits and what was not checked.

Next: [the high-level design](2-high-level-design.md).
