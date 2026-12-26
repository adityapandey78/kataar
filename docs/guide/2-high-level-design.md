# 2. High-level design

The view from above: which parts there are, how they talk, how the system grows, and what happens when a part fails. How the parts look inside is in [the low-level design](3-low-level-design.md).

## What it has to do

| It must | It must be |
|---|---|
| Let organizers create venues, events and prices | Correct: no seat sold twice, no paisa lost |
| Let buyers find an event, choose seats, pay and get a ticket | Fast in the first minute of a sale |
| Give money back | Fair: a queue nobody can jump |
| Pay organizers | Closed: one organizer never sees another's data |
| Send mails and tell organizers' own software | Able to lose a process, or a payment company for an hour, without losing an order |

These are the numbers the design aims at. **They are targets. What was really measured is in the last column.**

| | Target | Measured on one laptop |
|---|---|---|
| People in one queue | 15 million | The rules are tested. No crowd of that size was tried |
| Holds a second for one event | 5,000, slowest 1% under 50 ms | 600 in one process at 16 ms, 800 in two at 48.5 ms |
| Checkouts a second | 1,000 | 200 in one process at 34 ms. The laptop was full at about 250 |
| Time until a viewer sees a seat go | 1 second | 0.7 seconds with 14,000 viewers on one process |
| Data lost after a disaster | at most 1 minute | Not tried yet |

"The slowest 1% under 50 ms" is called **p99 under 50 ms**. We never use the average: an average looks fine while one buyer in a hundred waits ten seconds.

## The whole picture

```mermaid
flowchart TB
  subgraph People
    B[Buyer's browser]
    O[Organizer's browser]
    S[Organizer's own software]
  end
  subgraph Kataar
    W[Website<br/>Next.js]
    G[Gate<br/>the waiting room]
    A[API<br/>NestJS]
    K[Worker<br/>second process of the API]
  end
  subgraph Stores
    P[(Postgres<br/>the truth)]
    V[(Valkey<br/>fast and forgettable)]
    Q[[Kafka<br/>what happened]]
    F[(File storage<br/>pictures, videos)]
  end
  subgraph Others
    R[Razorpay and Stripe]
    M[Mail server]
    T[Cloudflare Turnstile]
  end
  B --> W & G & A
  O --> W & A
  S --> A
  W --> A
  G --> V
  A --> P & V & F & R & T
  R -. webhook .-> A
  K --> P & V & Q & F & M
  K -. webhook .-> S
```

### The four parts that run

| Part | Folder | What it does | Why it is a part of its own |
|---|---|---|---|
| **API** | `apps/api` | Everything that decides: holds, money, events, sign-in | One program, so a seat and its money change in one transaction |
| **Worker** | `apps/api`, started from `worker.ts` | What may take a moment: mails, webhooks, checking pictures, making videos | A slow mail server must not slow a buyer |
| **Gate** | `apps/gate` | The waiting room | It meets the whole crowd. If it fell, the shop behind it would still stand |
| **Website** | `apps/web` | Pages for buyers and organizers | Pages and rules change at a different speed |

### The four stores

| Store | What is in it | What happens if it is wiped |
|---|---|---|
| **Postgres** | Everything that must be true: seats, orders, money, people | Disaster. So it gets backups |
| **Valkey** (open-source Redis) | Copies and counters: free seats, rate limits, sessions, the waiting room | Seats and sessions come back from Postgres. Places in a queue are lost, and people join again |
| **Kafka** | Notes about what happened, such as "booking 7 was confirmed" | Mails and webhooks stop until it is back. The notes wait in Postgres |
| **File storage** | Pictures and videos | Pages show drawn posters instead of pictures |

This is the most important rule of the whole design:

> **Only Postgres decides. Everything else may be wrong for a moment.**

So the seat map may show a seat that has just gone. Asha taps it and hears "no longer available". That is a small disappointment. Selling it twice would be a disaster, and the map has no power to do that.

## The path of one ticket

Asha buys seat B12 at Rang Bhavan. Count how many parts she touches.

```mermaid
sequenceDiagram
  actor Asha
  participant Web as Website
  participant Gate
  participant API
  participant PG as Postgres
  participant Pay as Razorpay
  participant Kafka
  participant Worker

  Asha->>Web: opens the event page
  Asha->>API: joins the queue: may I?
  API-->>Asha: a signed pass
  Asha->>Gate: here is my pass
  Gate-->>Asha: a signed place, number 48,210
  Note over Asha,Gate: she works out her position herself, from one public answer
  Asha->>Gate: my turn
  Gate-->>Asha: a signed admission, good for 10 minutes
  Asha->>API: hold B12, with the admission
  API->>PG: lock B12, mark it held for 8 minutes
  API-->>Asha: it is yours until 20:14
  Asha->>API: pay
  API->>Pay: open an order
  Asha->>Pay: pays with UPI
  Pay->>API: webhook: the money is here
  API->>PG: one transaction: sold, money booked, ticket made, note written
  Worker->>PG: takes the note
  Worker->>Kafka: booking confirmed
  Kafka->>Worker: booking confirmed
  Worker-->>Asha: mail with the ticket
```

Three things to notice:

1. **The gate and the API never call each other.** Asha carries signed notes between them, as you carry a stamped form from one counter to the next. Each counter checks the stamp. So 15 million people at the gate
   cause no call to the API.
2. **The seat, the money and the ticket change together, in one transaction.** There is no moment in which Asha has paid and has no ticket.
3. **The mail comes later.** If the mail server is down, Asha still has her ticket on the website, and the mail comes when the server is back.

## The five big ideas

### 1. One program with inner walls

The API is a **modular monolith**: one program, with 22 areas in folders of their own. A script checks which area may use which, and refuses circles.

**Why not microservices?** Selling a ticket touches seats, orders, money and tickets. In one program that is one transaction. With four services it is a conversation over the network, and each of them can fail halfway.
Microservices solve a problem of many teams. We have one team. The walls are there, so an area can move out later.

The gate did move out, because its load is a thousand times that of everything else, and because it needs no database.

### 2. The crowd is turned into a stream

A shop with 500 seats does not need a server for a million people. It needs a door.

```mermaid
flowchart LR
  C[1,000,000 people<br/>in one second] --> G[Gate: one cached answer<br/>and a signed number]
  G --> F[a few hundred a second,<br/>as fast as the API can serve]
  F --> A[API and Postgres]
```

How many are let in is not a setting. The gate watches how fast holds are, and lets a little more in while it goes well and half as many when it does not. That is how your internet connection finds its speed.

### 3. Reading and deciding are separate

Thousands look at a seat map for each one who buys. If every look asked Postgres, looking would stop buying. So looking reads bits in Valkey: one bit for a seat, 50,000 seats in about 6 KB. Twice a second each API process
compares the bits with what it sent last, and sends only the difference.

### 4. A note in the same transaction

After a sale, a mail has to go out and Rang Bhavan's own software wants to know. If the API sent the mail first and then failed to save, there would be a mail for a sale that never was. If it saved first and then
crashed, there would be a sale without a mail.

So the API writes a **note** ("tell the world that booking 7 was confirmed") into a table, in the same transaction as the sale. Both are saved or neither. The worker reads the notes and does the slow work.
This is called the **outbox**.

### 5. Everything may happen twice

Networks repeat themselves. A buyer presses twice, Razorpay sends its webhook again, a worker dies after sending and before noting it. We do not try to prevent that. We make the second time harmless:

| What repeats | Why nothing bad happens |
|---|---|
| A buyer presses "Pay" twice | The request carries a key. The second gets the first one's answer |
| A webhook comes again | The checkout is already complete, so nothing changes |
| A refund runs again after a crash | It has a fixed name, and the payment company knows that name |
| A sale is booked again | The ledger has a unique key for each sale |

The word for this is **idempotent**: doing it twice has the same effect as doing it once.

## Walls between organizers

Kataar is **multi-tenant**: many organizers share one system. The worst fault such a system can have is that one of them sees another's customers.

Most systems write `WHERE org_id = ...` in every query and hope that nobody forgets. In Kataar the database does it. Every transaction first says who is asking, and Postgres then shows only those rows. This is called
**row-level security**. Whoever forgets to say who is asking gets nothing at all.

```mermaid
flowchart LR
  Q["SELECT * FROM orders<br/>(somebody forgot the WHERE)"] --> D{Postgres:<br/>who is asking?}
  D -- Rang Bhavan --> R[Rang Bhavan's orders]
  D -- nobody said --> N[no rows]
```

## How it grows

| When this is full | We add | What makes it possible |
|---|---|---|
| The API's processor | More API processes | A process keeps nothing that another one needs |
| The website | More of them, and a CDN in front | Public pages are the same for everybody |
| Viewers of a seat map | More API processes, about 14,000 to 20,000 viewers each | Each reads the same bits in Valkey |
| The gate | More gates | The room is in Valkey, and all keys of one room are on one shard |
| Valkey | A cluster | The keys carry the event's id in braces |
| Postgres, reading | Read replicas | Explore already uses connections of its own |
| Postgres, writing | Other databases for other events | Every seat row begins with `event_id`. **Not built.** |

**What we expect to be full first:** writing to Postgres for one very big event. The design has an answer (give that event a database of its own), but it is a plan and not code.

## What happens when a part fails

| What fails | What buyers notice | What is lost |
|---|---|---|
| One API process | A connection breaks, the browser asks another one | Nothing |
| The worker | Mails and webhooks come later | Nothing: the notes wait in Postgres |
| Kafka | The same | Nothing |
| The mail server | The mail comes later. The ticket is on the website | Nothing |
| Razorpay | "We could not open the payment", and the seats are free again | Nothing. Refunds wait and try again |
| Valkey | No live seats, no rate limits, and the waiting room stands still. Nobody can sign in or out, and the page says "try again". **Whoever is signed in stays signed in and can buy,** because every session is in Postgres too. The health check says that Valkey is missing, and still "ready" | If its memory is gone: places in a queue |
| The gate | Events with a waiting room cannot be entered. All others sell on | Nothing |
| The API | Nobody is let in. The queue stands still | Nothing |
| Postgres | Nothing can be sold | Nothing that was saved, once there are backups |

There are two directions in which a check can fail, and each was a decision:

- **Open:** when the counter for rate limits is unreachable, requests go through. A sale matters more than a perfect limit.
- **Closed:** when a signature cannot be checked, the answer is no. Money and entry matter more than comfort.

## Security, from the outside in

1. **The address:** each address, key and person may ask only so often.
2. **Robots:** a check by Cloudflare Turnstile before joining a queue, where the organizer wants it.
3. **Who are you:** a session cookie, a code by mail, a passkey, or an API key.
4. **What may you do:** six roles for an organization, checked at the start of every change.
5. **Whose data:** row-level security in Postgres.
6. **Money:** no card number ever reaches us. The payment company's own window takes it.
7. **Notes between parts:** signed, so nobody can write one themselves.

## What is missing before a real sale

Hosting, backups that have been restored once, alerts, privacy pages, GST invoices, a test with real payment keys, and a load test on real machines. The list is in `docs/decisions/phase-8.md`, and
[servers](features/19-servers.md) explains it.

Next: [the low-level design](3-low-level-design.md).
