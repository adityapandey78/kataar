# 5. Technical questions

What people ask about a system like this, with answers you can say aloud. Each feature chapter has about eight more, about its own subject.

**How to use it:** read the question, answer it yourself, then compare. An answer that you understood and said in your own words is worth more than a perfect one that you learned by heart, because the next question is always "why?".

## Tell me about the project

### In 30 seconds

> Kataar sells tickets when far more people want them than there are. Three things are hard: never sell a seat twice, keep the money right when something crashes, and stay fair when a million people arrive in the same second. It is a
> modular monolith in NestJS on Postgres, with a small separate service as a waiting room, a Next.js website, and Kafka for what happens after a sale. In a load test 20,000 buyers fought for 500 seats, and exactly 500 were sold.

### In 2 minutes

Say these five sentences, and draw the picture from [the high-level design](2-high-level-design.md) while you do:

1. "The crowd meets the **gate** first. It gives everybody a random place and lets in only as many as the shop can serve."
2. "Whoever is in **holds** seats for 8 minutes. That is a row lock in Postgres that skips instead of waiting."
3. "The payment company tells us that the money came. One **transaction** then makes the sale, the ledger entry, the ticket and a note for later."
4. "A **worker** reads the notes and sends mails and webhooks through Kafka, so slow work never slows a sale."
5. "Many organizers share the database, and Postgres itself keeps them apart with **row-level security**."

Then stop. Let them choose where to go deeper.

## Two people, one seat

**1. How do you make sure that a seat is never sold twice?**
There are three guards. First, checking and changing happen in one transaction, under a row lock. Second, a seat of an event is one row with one `booking_id`, so there is no place for a second sale. Third, a check constraint ties "sold" to a
booking. If the code had a fault, the database would refuse.

**2. What does `SKIP LOCKED` do, and why not simply `FOR UPDATE`?**
`FOR UPDATE` waits until the other transaction is done. With a thousand buyers for one seat, a thousand connections wait to hear "taken". `SKIP LOCKED` leaves out rows that somebody has. The missing row tells us at once that the seat is being
taken. The price: sometimes the first buyer fails, and the second heard "taken" for nothing.

**3. Why not optimistic locking?**
It assumes that collisions are rare: read a version, do the work, and fail at the end if the version changed. In a big sale nearly everybody collides, so nearly all the work is thrown away.

**4. Why not a lock in Redis?**
Because then the lock and the seat live in two systems. If the process pauses longer than the lock lives, two people think they have it. The seat is in Postgres, so the lock is there too, and it goes away with the transaction.

**5. A buyer wants four seats and one is gone. What happens?**
None is held. It is one transaction, so it is all or nothing. The answer names the seats that are gone.

**6. Can two buyers block each other for ever?**
A deadlock needs two people who hold one thing and wait for another. For seats nobody waits. Where we do wait, such as for the last standing places, all rows are locked in the order of their ids. If Postgres still ends a transaction, the
caller gets `409 busy.retry`.

**7. What happens when the 8 minutes are over?**
Nothing has to happen. A held seat whose time is over counts as free, wherever we look. A job that cleans up would be a second truth that can be late.

**8. The clocks of two servers differ. Can that sell a seat twice?**
One server could think that a hold is over and give the seat away, while the other still lets the first buyer pay. So paying does not trust the clock alone. It counts whether every seat still carries this hold's id. If one is
missing, nothing is sold and the money goes back. There is a test with two clocks for that.

**9. How do you sell standing places without one row that everybody fights for?**
We split the places into up to 64 rows. Each buyer takes a random row that nobody is touching. Only near the end do we lock all of them and collect what is left. `held + sold <= capacity` is a rule in the table.

## Payments

**10. The buyer paid, and then your server crashed. What now?**
Nothing is lost. The payment company sends its webhook again until we answer 200, and we answer only after the transaction is saved. If all webhooks are lost, a daily check asks the company for all payments of 48 hours and runs them through the same code.

**11. The webhook comes twice, or five times at once.**
Each one locks the checkout row first. The first settles it. The others find it complete, with the same payment id, and do nothing. The ledger has a unique key for each sale as a second guard.

**12. The money comes after the hold is over.**
A hold that is over cannot be sold. So the attempt to sell fails, inside a **savepoint**, a small transaction inside the big one. Only that part is undone, and the same request starts a refund. The buyer gets all of it back.

**13. How do you refund exactly once?**
The workflow is named after the payment, and a name can run once. The refund is unique for each payment in our table. And the payment company gets a name from us too. Stripe knows such names. For Razorpay we first look whether a refund with our id exists.

**14. Is that "exactly once"?**
Honestly, no. Nobody can deliver exactly once over a network. We deliver at least once and make the second time harmless, so the **effect** is exactly once.

**15. Why a ledger with two sides?**
A table of payments says what was paid. A ledger says what we owe to whom, today. A ticket for ₹2,500 with a fee of 2%: the payment company holds ₹2,500 for us. We owe the organizer ₹2,441, earned ₹50, and owe ₹9 of tax. With opposite signs
this adds up to 0. When it does not, the database refuses to save it.

**16. How do you handle rounding?**
All amounts are whole paise. The fee and the tax are rounded, and the organizer gets the rest. So the parts always make the whole.

**17. How do you know that a webhook is real?**
The company signs the exact bytes with a secret that only it and we know (**HMAC**). We compute the same and compare in constant time, before we even read the JSON. An unsigned one never reaches the database.

**18. Do you store card numbers?**
No. The payment company's own window takes them. We get an id. That keeps us in the smallest group of the card industry's rules.

## A million people

**19. A million people press at 8 pm. Go through it.**
The page comes from a cache. Pressing "Join" gives a number, which is one small script in Valkey. At 8 pm the numbers are shuffled by a formula. Each browser works out its place alone, from one public answer that is the same for everybody. The gate calls as many
as there are seats left, at the speed the API can serve. Everybody else costs us one cached request every few seconds. **We have not tested this with a million.** The rules are tested, the size is not.

**20. How can you shuffle 15 million people without a list?**
With a Feistel network, which is how many ciphers work inside. It turns each number from 1 to N into another one from 1 to N, and no two get the same. It needs only the number, N and a secret. So each browser computes its own place, and nobody stores the order.

**21. How can people check that you did not cheat?**
Before the draw we publish a fingerprint (a hash) of the secret. After it, the secret. Anybody can check that they fit, and compute their place again.

**22. How do you decide how many to let in?**
Like TCP: a little more while holds are fast, half as many when they become slow. A number that a person types in is wrong either way: too low wastes the sale, too high brings the shop down.

**23. What if the gate fails?**
Events with a waiting room cannot be entered, and all others sell on. Places are in Valkey, so another gate process goes on. If Valkey loses its memory, the queue is gone, and the page offers to join the new one.

**24. How would you reach 5,000 holds a second?**
One process made 600 on a laptop, and the limit was the processor of the API, not Postgres. So first more processes, about nine by that measure. Then hand-written SQL for the hold, because building the query was about 40% of the work. Then a database of its own for that event, since every key begins with
the event. That last step is designed and not built.

**25. How do 14,000 people see a seat disappear within a second?**
One bit for each seat in Valkey. Twice a second each API process compares the bits with what it sent last and sends the difference to its viewers. A thousand changes are one message. We measured 14,000 viewers on one process within 701 ms.

**26. Why SSE and not WebSockets?**
Seats travel in one direction. SSE is ordinary HTTP and connects again by itself, and a new connection starts with a full picture, so nothing can be missed.

## Data

**27. Why Postgres and not a NoSQL database?**
Because the hard part is not the shape of the data but changing several things together while thousands compete. That is what transactions, row locks and constraints are for.

**28. How do you keep customers apart?**
Each transaction says for which organization it runs. A policy on each table shows only those rows. Forgetting it shows nothing instead of everything. The API's database user cannot switch it off.

**29. Tell me about a slow query you fixed.**
Right after an event was published, holds took up to half a second. Postgres had no statistics for the new event yet and chose a second index, which made it read all 50,000 seats. We removed that index. Now it can only take the primary key, and reads two rows.
Removing it had a second effect: Postgres can change a row in place (a **HOT update**) only if no indexed column changes.

**30. How do you change the tables without stopping?**
In two steps: first add what is new so that old and new code both work, then remove what is old in a later release. Migrations run before the new code, with a time limit for locks, so they give up instead of blocking a sale.

**31. What is the outbox, and why not publish to Kafka directly?**
Postgres and Kafka cannot save together. So the note goes into a table in the same transaction as the sale, and a worker carries it to Kafka and deletes it afterwards. If it dies in between, the note goes twice, and the readers skip what they know.

**32. Do you need Kafka at this size?**
No. Today the table would be enough. It is there because more readers are planned, and because replacing it later is harder. If a bill for servers has to shrink, it is the first thing I would question.

## Security

**33. How do you stop bots?**
In layers. Limits for each address, key and account. A check by Cloudflare before joining the queue. One place for each account, one live hold for each event, and a limit of tickets for each person. The draw takes the prize from being fast. **Nobody can stop all bots.** The aim is that cheating costs more than it brings.

**34. How does the ticket code work, and why not a normal QR code?**
A picture of a normal code can be sold ten times. Ours changes every 30 seconds and is signed with a private key (**Ed25519**). A scanner needs only the public key, works without a network, and cannot make tickets itself. The scanner app is not built.

**35. Somebody opens another person's order by its id. What do they get?**
"Not found", the same as for an id that does not exist. "Forbidden" would tell them that it exists.

**36. An organizer enters a webhook address inside your network. What happens?**
That attack is called **SSRF**. The address is looked up first, private ones are refused, and we connect to exactly the address that was checked.

**37. What do you write into logs?**
That something failed, where, and a code. Never what somebody sent, no mail addresses, no keys. An error of the HTTP library is never passed on, because it carries our own key.

## Website

**38. Why does the seat map not use normal HTML?**
50,000 elements are too many for a phone. The graphics card draws the seats, grouped by section, so one sold seat redraws one section. We measured 60 frames a second with 50,544 seats, with the processor slowed four times. Since a drawing cannot be read aloud, everything
can also be bought from a list.

**39. How do you handle a slow connection?**
Pages show their shape while they load, a press is answered at once, and each action says what became of it. "We could not ask" is a different message from "no", because on a train the first is common.

**40. What is on the server and what in the browser?**
Public pages are made on the server, for search engines and for speed. Everything personal goes from the browser to the API, so the website's server holds no session.

## Working on it

**41. How do you test that nothing is sold twice?**
With real Postgres, not a pretend one. Several requests at once for the same seat, and one may win. Then a test that plays random actions (hold, pay, let go, wait) against a simple model and compares after each step. And a load test with 20,000 buyers.

**42. What was your biggest mistake?**
Take one that you can explain. Two from the documents: the first load test missed every target, because each request wrote into the same row of the API key. And the first code for signing in had six digits, which made guessing too likely over many days, so it became eight.

**43. What would you do differently?**
Three honest ones: shared types from the first day and not after the third phase, named constants and small functions from the first day and not as a big clean-up, and hosting earlier, because a system that runs nowhere has not met its real problems.

**44. What is the weakest point today?**
It is not in production. No backups have been restored, there are no alerts, and the crowd has not been tested at full size. In the code: a Valkey that says goodbye is no problem, but one that hangs without closing the connection still makes requests wait, because we set no time limit for a question to it yet.

**45. What comes next?**
Hosting, backups with a practised restore, alerts, privacy and invoices, a test with real payment keys, and then the load test on real machines.

## What you may say, and what not

People who interview can tell. One claim that falls apart costs more than ten that were left out.

| Say | Do not say |
|---|---|
| "Load-tested on a laptop: 600 holds a second in one process, slowest 1% at 16 ms" | "Handles 5,000 holds a second" |
| "20,000 simulated buyers, 500 seats, 500 sold" | "Used by 20,000 buyers" |
| "Designed for a queue of 15 million, not tested at that size" | "Scales to 15 million users" |
| "Works with Razorpay and Stripe, tested against a fake that signs like the real ones" | "Processes real payments" |
| "14,000 people watching one event live from one process" | "100,000 live viewers" |
| "Complete from the first page to the ticket, not in production" | "In production" |

**Be ready for "How did you build it?"** The history of the repository is public and shows about ten days of work, and there is a `CLAUDE.md` in it. So say which tools you used, which decisions were yours, and what you checked yourself. Then choose two files and be able to explain every row of them. The two that are worth it:
`apps/api/src/modules/inventory/services/place-hold.ts` and `apps/api/src/modules/ledger/domain/postings.ts`.

## The numbers to remember

| | |
|---|---|
| A hold lasts | 8 minutes |
| A turn after the queue lasts | 10 minutes |
| A ticket code lasts | 30 seconds |
| Holds a second, one process | 600, p99 16 ms |
| Checkouts a second, one process | 200, p99 34 ms |
| Live viewers, one process | 14,000 within 701 ms |
| Fees | 2% from the organizer, 3% from the buyer, 18% tax on both |
| 50,000 seats as bits | about 6 KB |

## If they ask you to design it on a whiteboard

"Design BookMyShow" is a common question, and this project is the answer. A good order:

1. **Ask first:** how many seats, how many people, are seats numbered, may somebody hold a seat while paying?
2. **Say the hard part:** many people, few seats, one moment. Reading is a thousand times more than buying.
3. **Draw four boxes:** gate, API, Postgres, worker.
4. **Tables:** events, seats of an event, holds, bookings, payments.
5. **The hold,** in SQL, with the lock. This is what they wait for.
6. **The payment:** webhook, twice, late.
7. **The crowd:** queue, cache, one public answer.
8. **What breaks first,** and what you would do then.

Next: [the glossary](glossary.md), or one of the features.
