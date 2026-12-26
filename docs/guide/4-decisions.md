# 4. Why this and not that

The big choices of Kataar, each with the popular alternative. For every choice you find four things:

- **We chose** and **the popular way**: what stood against each other
- **Why**: what tipped it
- **The price**: what we pay for it, because every choice has one
- **We would change our mind when**: a choice without this line is a belief

These are about 35 of roughly 240 decisions. All of them, with more detail, are in `docs/decisions`, one document for each phase. A star (*) means that this alternative was not written down at the time, so the reasoning is from today.

## The shape of the system

### One program, not microservices

- **We chose:** a modular monolith. One API with 22 areas, and a script that refuses wrong imports.
- **The popular way:** a service for users, one for seats, one for payments, one for tickets.
- **Why:** selling a ticket changes the seat, the order, the ledger and the ticket. In one program that is one transaction. In four services it is a **saga**: a chain of steps, each with a way to undo it, and a time in which the
  buyer has paid and has no ticket. Services are worth it when many teams must release on their own. We have one team.
- **The price:** all of the API is released together, and one area can use up the processor of another.
- **We would change our mind when:** one area has a very different load or pace. That happened once, and the waiting room is a service.

### A second process for slow work, not everything in the request

- **We chose:** the same code, started a second time as a worker.
- **The popular way:** send the mail in the request, or build a service for it with its own code.
- **Why:** a mail server that takes 5 seconds must not make a buyer wait 5 seconds. And a separate package for the worker would share the tables, the walls and the mails with the API anyway.
- **The price:** the worker brings all the packages of the API with it.
- **We would change our mind when:** the worker needs other packages or its own pace. A worker only for videos is on the list.

### One repository, not one for each part

- **We chose:** one repository with pnpm workspaces. What the API and the website must agree on is a package in it.
- **The popular way:** two repositories, and types copied by hand or generated.
- **Why:** both sides once had their own copies. One changed, everything compiled, and the browser failed. Now one pull request changes both sides, and a difference stops the type check.
- **The price:** a change in the shared package makes both apps build again.
- **We would change our mind when:** separate teams own the two sides.

## Data

### Postgres, not MongoDB*

- **We chose:** Postgres for everything that must be true.
- **The popular way:** MongoDB, because events differ a lot and documents are flexible.
- **Why:** the hard part is not the shape of the data. It is "take these four seats, all or none, while a thousand others try", together with money that adds up. Postgres has row locks that can skip, rules inside the tables,
  row-level security, and a transaction over many tables without extra work.
- **The price:** every change of the shape is a migration that has to be planned.
- **We would change our mind when:** not for the sale. Maybe for reports over billions of rows, where ClickHouse is noted in the plan.

### Row-level security, not `WHERE org_id = ...`

- **We chose:** the database itself hides other organizers' rows.
- **The popular way:** a filter in each query. Or a schema or a database for each customer.
- **Why:** one forgotten filter in hundreds of queries is a leak. With the policy, a forgotten organizer means no rows. And 10,000 schemas would make every migration run 10,000 times.
- **The price:** every query runs in a transaction that first names the organizer. Whoever reads the code has to know that.
- **We would change our mind when:** one very large customer wants a database alone. Then that customer gets one, and the policy stays.

### Two database users, not one

- **We chose:** the API signs in as a user that may read and write rows, and nothing more. Migrations run as the owner.
- **The popular way:** one user for everything.
- **Why:** policies do not count for the owner of a table. With one user the wall would be painted on.
- **The price:** a second password, and migrations as their own step.
- **We would change our mind when:** never.

### Drizzle, not Prisma

- **We chose:** Drizzle, where a query looks like SQL.
- **The popular way:** Prisma or TypeORM*.
- **Why:** the core of this product is SQL that others hide: `FOR UPDATE SKIP LOCKED`, partial indexes, policies.
- **The price:** it writes the SQL again for each call. In the busiest path that was about 40% of the work of the processor.
- **We would change our mind when:** the processor of the API becomes the limit. Then holding seats gets SQL written by hand, and the rest stays.

### `uuidv7`, not counting numbers or random ids

- **We chose:** ids that begin with the time.
- **The popular way:** 1, 2, 3, or `uuidv4`.
- **Why:** order number 1,284 tells everybody how much was sold, and counting numbers collide when there are two databases. Fully random ids land all over the index. These are in order and cannot be guessed.
- **The price:** 16 bytes instead of 8, and the time of creation can be read from the id.
- **We would change our mind when:** never.

### Valkey, not Redis

- **We chose:** Valkey, for counters, copies and the waiting room.
- **The popular way:** Redis.
- **Why:** it is the same thing under a free licence. Redis changed its licence, and Valkey is what the community continued.
- **The price:** hardly any. The client library is the same.
- **We would change our mind when:** a feature we need exists only in Redis.

## The sale

### Lock and skip, not lock and wait

- **We chose:** `SELECT ... FOR UPDATE SKIP LOCKED`.
- **The popular way:** `FOR UPDATE`, which waits. Or a version number that is checked at the end (**optimistic locking**)*. Or a lock in Redis*.
- **Why not wait:** a thousand buyers would queue for one row, each with a database connection, only to hear that it is gone.
- **Why not optimistic:** it is good when collisions are rare. In a big sale nearly everybody collides, and all the work of the losers is thrown away.
- **Why not a lock in Redis:** then two systems decide. The lock can run out while the first buyer is still writing, and two people believe that they have the seat. The seat is in Postgres, so the lock is too.
- **The price:** a buyer can hear "taken" for a seat whose other buyer then fails. They try again.
- **We would change our mind when:** buyers complain about seats that were free after all.

### A hold that ends by itself, not a clean-up job

- **We chose:** a held seat whose time is over counts as free, wherever somebody looks.
- **The popular way:** a job that runs each minute and frees old holds.
- **Why:** then the truth would depend on a job being on time. If it stops during a sale, seats are locked and nobody knows why.
- **The price:** every query has to know the rule. So it is in one function.
- **We would change our mind when:** never.

### Many rows for standing places, not one counter

- **We chose:** up to 64 rows for one section. Each buyer takes a random one.
- **The popular way:** `UPDATE ... SET left = left - 1`. Or a counter in Redis.
- **Why:** one row is one queue: everybody waits for everybody. And a counter in Redis would be fast, but Postgres would no longer be the truth, and the rule "never over the capacity" would be gone.
- **The price:** the last few places are collected from several rows, which is slower.
- **We would change our mind when:** never seen a reason so far.

### Buyers sign in before they hold, not at the end

- **We chose:** anybody may look and choose. "Hold tickets" asks who you are.
- **The popular way:** buy as a guest.
- **Why:** limits for each person need a person. Without one, a script holds a whole section with a hundred names.
- **The price:** one more step in the most hectic minute. We made it a code by mail instead of a password.
- **We would change our mind when:** real numbers show that people give up there.

## Payments and money

### Two short transactions, not one long workflow

- **We chose:** open the payment in one transaction, settle it in another when the payment company reports.
- **The popular way:** a workflow engine that waits for the payment, for each buyer.
- **Why:** the plan said workflow. Written down, it needed a timer for each checkout and a decision about who wins when time and money arrive together. The hold already has an end, and its row lock already decides.
- **The price:** the rule is in the code and cannot be seen as a picture in a tool.
- **We would change our mind when:** something slow has to happen between paying and the ticket, such as a check for fraud.

### DBOS for refunds, not Temporal

- **We chose:** a library that writes each finished step into our own Postgres.
- **The popular way:** Temporal, or a queue with retries.
- **Why:** Temporal is a cluster of its own to run and to learn. A queue with retries does not know that step 2 of 3 was already done.
- **The price:** a smaller community, and its tables are in our database.
- **We would change our mind when:** there are many long workflows over many services.

### A real ledger, not a `payments` table

- **We chose:** **double-entry bookkeeping**. Every movement is written on two or more accounts, and they add up to 0.
- **The popular way:** a table of payments with a status.
- **Why:** a table of payments can say what was paid. It cannot say what we owe Rang Bhavan today, after fees, tax, two refunds and one payout. And nobody can check it. A ledger that does not add up to 0 is wrong, and the database refuses it.
- **The price:** each kind of movement has to be thought through once.
- **Why not TigerBeetle,** a database made for this? It would be a second store, and then the seat and the money could disagree.
- **We would change our mind when:** writing the ledger becomes a visible part of the load.

### Whole paise, not decimals

- **We chose:** ₹2,500 is `250000`.
- **The popular way:** a decimal number.
- **Why:** computers cannot hold 0.1 exactly, and a paisa lost in a million orders is a question from an auditor. Payment companies use whole paise too.
- **The price:** somebody has to divide by 100 before showing it.
- **We would change our mind when:** never.

### Razorpay and Stripe behind one interface, not one of them everywhere

- **We chose:** an interface with four functions, and two files that fit it.
- **The popular way:** call the payment company's own library wherever it is needed.
- **Why:** Razorpay is there for UPI in India, Stripe for cards from abroad. The rest of the code never asks which one it is. We send the requests ourselves, because we need three of them, and because a test has to stand in their place.
- **The price:** when a company changes its requests, we have to notice.
- **We would change our mind when:** we need many more of their functions.

### A daily look at the payment company, not trust in webhooks

- **We chose:** once a day we ask what was paid in the last 48 hours, and give each payment to the same code that a webhook uses.
- **The popular way:** rely on webhooks. Or write a report of differences for a person.
- **Why:** webhooks get lost. The code is safe to run twice, so asking again repairs instead of reporting.
- **The price:** one transaction for each payment of the day.
- **We would change our mind when:** the run takes an hour.

## The crowd

### A waiting room of our own, not a rented one*

- **We chose:** a small service, about ten files.
- **The popular way:** a product such as Queue-it or the waiting room of Cloudflare.
- **Why:** ours knows the shop behind it. It lets in as many as the seats and the speed allow, gives a place to an account and not to a browser, and shows afterwards how fair it was.
- **The price:** we have to prove that it holds. A rented one has done so for years. **With a million people ours has not been tried.**
- **We would change our mind when:** the big load test fails, or a sale comes before it.

### A computed shuffle, not a sorted list

- **We chose:** a formula that gives each number its place.
- **The popular way:** a sorted set in Redis with a random score, which was also our first plan.
- **Why:** 15 million entries in one key, and a question for each person who wants to know their place. The formula needs two numbers, and each browser does its own sum.
- **The price:** people who left still have a place. They are called, do not come, and the next ones follow 30 seconds later.
- **We would change our mind when:** the order has to depend on something else than chance.

### One public answer, not a connection for everybody

- **We chose:** the page asks for one small answer that is the same for all.
- **The popular way:** WebSockets that tell each person their place.
- **Why:** one of our processes held 14,000 open connections. For 15 million people that is more than 1,000 processes that do nothing but wait. One answer that a CDN keeps for a second is nearly free.
- **The price:** the number on the page is a second or two old. Nobody can see that in a queue.
- **We would change our mind when:** never for the queue.

### A random draw at the opening, not first come first served

- **We chose:** everybody who is there at the opening gets a random place. Whoever comes later stands behind them.
- **The popular way:** first come, first served.
- **Why:** first come means fastest script and fastest internet. It also makes everybody press at the same second.
- **The price:** somebody who came an hour early can get place 90,000, and has to be told why before they wait.
- **We would change our mind when:** an organizer needs another rule, for fan clubs for example.

## Live and fast

### Server-sent events, not WebSockets

- **We chose:** SSE for the seat map.
- **The popular way:** WebSockets, for example with Socket.IO.
- **Why:** seats only travel from us to the browser. SSE is ordinary HTTP, goes through every proxy, and connects again by itself.
- **The price:** nothing can be sent back on the same connection. We do not need to.
- **We would change our mind when:** a feature needs talk in both directions many times a second.

### Compare states, not send messages

- **We chose:** twice a second, compare the seats with what was sent last, and send the difference.
- **The popular way:** publish a message for each change (**pub/sub**).
- **Why:** a lost message leaves a wrong seat on the screen until somebody reloads. A comparison repairs itself, and a thousand changes in half a second are still one message.
- **The price:** up to half a second of delay.
- **We would change our mind when:** half a second is too slow.

### PixiJS, not SVG

- **We chose:** the graphics card draws the seats.
- **The popular way:** SVG or HTML, one element for each seat.
- **Why:** 50,000 elements bring a phone to its knees. We measured 50,544 seats at 60 frames a second on a laptop whose processor was slowed four times.
- **The price:** a drawing cannot be read by a screen reader. So everything can also be bought from a list.
- **We would change our mind when:** never for large halls. The organizer's editor has few shapes and uses SVG.

### The outbox and Kafka, not a direct call

- **We chose:** a note in the same transaction, and a worker that passes it on.
- **The popular way:** save the order, then call the mail service. Or save, then publish to Kafka.
- **Why:** between two systems there is always a moment in which one has it and the other has not. If the process dies there, the mail never goes out, and nobody finds out.
- **The price:** a table, a worker, and readers that have to cope with the same note twice.
- **Is Kafka too much for this size?** Yes, today a table in Postgres would do. The plan has many readers of the same notes, and the owner knows Kafka well. On a bill for servers it is the dearest part for what it does.
- **We would change our mind when:** the hosting bill comes. A small Kafka of our own is compared with a managed one.

## People and access

### A library for sign-in, not our own and not Auth0

- **We chose:** Better Auth, inside our API and our database.
- **The popular way:** Clerk or Auth0. Or writing it.
- **Why:** writing it is weeks of work in which every mistake is a hole. Renting it puts the names and addresses of buyers at a third company and costs money for each person, and a big sale has very many persons.
- **The price:** we follow the library's tables, and had to close the routes of it that we do not want.
- **We would change our mind when:** a customer needs single sign-on that it cannot do.

### A cookie with a session, not a JWT*

- **We chose:** a random word in a cookie, and the session behind it on our side.
- **The popular way:** a **JWT**, a signed note that carries who you are.
- **Why:** a session can be ended now. A JWT is good until it runs out, also for somebody who was thrown out of the organization a minute ago.
- **The price:** a look into Valkey for each request.
- **Where we do use signed notes:** between the browser, the gate and the API, for a few minutes and one purpose. There the look-up is exactly what we want to avoid.

### Permissions in the code, not roles

- **We chose:** the code asks "may they refund?" and one table says which role may what.
- **The popular way:** `if (role === 'admin')` in many places.
- **Why:** a new role is a new row in one table, and not a search through the whole code.
- **The price:** one more word to learn.
- **We would change our mind when:** organizers want to build roles of their own.

## The website

### Next.js, not a plain React app*

- **We chose:** public pages are made on the server, everything personal in the browser.
- **The popular way:** a single-page app, with an empty page until the script has loaded.
- **Why:** search engines and WhatsApp previews read the first page. And a buyer on a slow phone sees the event before the script is there.
- **The price:** two places where code runs, and one more thing to host.
- **We would change our mind when:** the site has no public pages.

### The browser speaks to the API itself, not through Next.js

- **We chose:** holds, payments and live seats go straight to the API.
- **The popular way:** the server of the website stands in between.
- **Why:** in a sale it would be one more thing that has to grow and can fall.
- **The price:** rules for calls between two addresses (**CORS**), and both must be under one domain.
- **We would change our mind when:** the API must be hidden from browsers.

### Headless parts and our own look, not a finished library

- **We chose:** React Aria for lists, calendars and menus, with our own drawing on top.
- **The popular way:** Material UI, or building all of it.
- **Why:** we built our own first, and then replaced them. A list that works with a keyboard, a screen reader and a thumb is months of work by people who do only that. A finished library would look like everybody else.
- **The price:** more code than a finished library.
- **We would change our mind when:** never for the parts that people have to operate.

### axios, not `fetch`

- **We chose:** axios, in one file for the website and one function for the payment companies.
- **The popular way:** both are popular. We began with `fetch`, which is built in.
- **Why:** the owner finds it easier to read, and it treats a 500 as an error by itself.
- **The price:** one more package. And its error carries the whole request with it, so we never write that error into a log, or a key would be in it.
- **We would change our mind when:** the package becomes a burden.

## Quality

### Tests against a real database, not a pretend one

- **We chose:** each test run starts a real Postgres, Valkey and Kafka in containers.
- **The popular way:** replace the database with a **mock**.
- **Why:** what we promise lives in Postgres: locks, policies, rules. A mock would say yes to everything.
- **The price:** the tests need Docker and some seconds to start.
- **We would change our mind when:** never.

### Rules in the linter, not in a document

- **We chose:** scripts that refuse wrong imports, fixed words in the logic, long functions and documents that name files that are gone.
- **The popular way:** a page of conventions, and reviews.
- **Why:** people forget, and so do AI tools. A script does not.
- **The price:** a rule that is too strict one day has to be changed on purpose.

## What we decided not to build

| Not built | Why not |
|---|---|
| Transfer and resale of tickets | The owner set it aside. It touches the law and the organizers' rules |
| Checking tickets at the door | Set aside. Tickets can already be checked without a network, so the way is open |
| Prices that rise with demand | It is the opposite of what Kataar promises |
| Places in Explore that can be bought | The same |
| Databases split by event | Prepared (`event_id` is in every key) and not needed yet |
| A second region | Only after the first one runs |

Next: [technical questions](5-questions.md).
