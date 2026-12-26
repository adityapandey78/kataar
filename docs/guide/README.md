# The Kataar guide

This folder explains Kataar from the first idea to the last file, in simple words. You need no knowledge of the project to begin.

**Kataar** (कतार, Hindi and Urdu for "queue") is software for selling tickets when far more people want them than there are. Think of a concert with 50,000 seats and a million people who press "Buy"
at 8 pm. Organizers sell, buyers get a fair chance, no seat is sold twice, and the money is right to the last paisa.

## Read it as a page

The same chapters with a menu, a picture and drawn diagrams:

- **As an artifact:** [Kataar guide](https://claude.ai/artifact/5ujqjYNXHt9kvvS2N7CAM2). It is private, so it opens only for its owner and for whom they share it with. Comments on it are answered there.
- **As HTML:** download [index.html](index.html) and open it in a browser. It needs the internet, because it reads the chapters from this folder on GitHub.
- **While you change something:** run `npx serve docs/guide` in the project. Then the page shows the files on your computer.

The page reads these `.md` files, so there is only one text to keep right.

## Choose your way in

| You have | Read |
|---|---|
| 15 minutes | [The story](1-story.md), and the first picture in [the high-level design](2-high-level-design.md) |
| 2 hours | The story, [the high-level design](2-high-level-design.md), [holding seats](features/03-holding-seats.md), [checkout and payments](features/04-checkout-and-payments.md), [the waiting room](features/08-waiting-room.md) |
| An interview tomorrow | The 2 hour way, then [why this and not that](4-decisions.md) and [technical questions](5-questions.md) |
| A new job on this code | Everything, in order, with the code open. The file maps say what each file is for |

## The chapters

**The whole project**

1. [The story](1-story.md): how it started, what was built in which order, and what surprised us
2. [High-level design](2-high-level-design.md): the parts, how they talk, how it grows, what happens when a part fails
3. [Low-level design](3-low-level-design.md): the code's structure, tables, states, patterns and rules for doing two things at once
4. [Why this and not that](4-decisions.md): every big choice, the popular alternative, and when we would change our mind
5. [Technical questions](5-questions.md): what people ask about a system like this, with answers to say aloud
6. [Glossary](glossary.md): every technical word, in one sentence

**Feature by feature**

| | Feature | In one sentence |
|---|---|---|
| 1 | [Accounts and organizations](features/01-accounts-and-organizations.md) | Who you are, what you may do, and why one organizer never sees another's data |
| 2 | [Venues and events](features/02-venues-and-events.md) | From an empty hall to an event on sale |
| 3 | [Holding seats](features/03-holding-seats.md) | How one seat goes to one person when a thousand press at once |
| 4 | [Checkout and payments](features/04-checkout-and-payments.md) | From "Pay" to a sold ticket, also when something breaks halfway |
| 5 | [Money](features/05-money.md) | The ledger, fees, refunds and payouts |
| 6 | [Tickets and batches](features/06-tickets-and-batches.md) | Codes that cannot be copied, and early bird prices |
| 7 | [The live seat map](features/07-live-seat-map.md) | Seats that disappear before your eyes, for thousands of viewers |
| 8 | [The waiting room](features/08-waiting-room.md) | A fair queue for a crowd that would break everything else |
| 9 | [Bots and limits](features/09-bots-and-limits.md) | Keeping robots and greedy buyers out |
| 10 | [Events, mails and webhooks](features/10-events-mails-webhooks.md) | What happens after a sale, without slowing the sale |
| 11 | [Finding events](features/11-finding-events.md) | Explore: search, cities, categories, and who may be shown |
| 12 | [Dates, passes and changes](features/12-dates-passes-and-changes.md) | One show on many dates, season passes, moving and cancelling |
| 13 | [Pictures, videos and greetings](features/13-pictures-videos-greetings.md) | Files from strangers, made safe |
| 14 | [Everyday tools](features/14-everyday-tools.md) | Save, "tell me", orders, box office |
| 15 | [The website](features/15-website.md) | How the pages are built |
| 16 | [The buyer's pages](features/16-buyer-pages.md) | Seat map, checkout and tickets in the browser |
| 17 | [The organizer's pages](features/17-organizer-pages.md) | The dashboard |
| 18 | [Tests and quality](features/18-tests-and-quality.md) | How we know that it works |
| 19 | [Servers](features/19-servers.md) | Images, settings, scans, and what is left before the first real sale |

**File by file**

| Map | What is in it |
|---|---|
| [API: the ground floor](files/api-platform.md) | Start, settings, database, sign-in, errors, everything the modules share |
| [API: selling](files/api-selling.md) | Seats, checkout, payments, ledger, payouts, tickets |
| [API: events](files/api-events.md) | Venues, events, pictures, greetings |
| [API: the day of the sale](files/api-sale-day.md) | Waiting room, live seats, bot check, store, the worker, the gate |
| [API: finding and running](files/api-finding.md) | Explore, trust, wishes, sales, Kataar's own commands, the shared package, the SDK |
| [Website: the ground floor](files/web-foundation.md) | Routes, shared parts, landing page, store |
| [Website: buyers](files/web-buyers.md) | Event page, Explore, checkout, tickets, sign-in |
| [Website: organizers](files/web-organizers.md) | Dashboard, events, orders, money, team, settings |
| [Tests, tools and servers](files/tests-tools-servers.md) | Tests, migrations, load tests, scripts, images, CI |

## Three things to know first

- **One example goes through the whole guide.** Asha wants seat B12 at Rang Bhavan, a theatre. Rang Bhavan is the organizer.
- **Kataar is not in production yet.** It has no real buyers. Every number in this guide was measured on one laptop, unless it says "target" or "estimate".
- **The code is the truth.** This guide explains the code of 26 December 2026. The longer reasons, with every alternative, are in `docs/decisions`, and the numbers in `docs/benchmarks`.
