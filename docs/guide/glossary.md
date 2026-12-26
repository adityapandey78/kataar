# Glossary

Every technical word of this guide, in one or two sentences. Words of Kataar itself come first.

## Words of Kataar

| Word | What it means |
|---|---|
| **Admission** | A signed note from the gate: this person may choose seats until a certain time |
| **Batch** | A number of tickets at one price, such as "early bird, 200 tickets". When it is over, the next one opens |
| **Booking** | A hold that was sold |
| **Booking fee** | What the buyer pays Kataar on top of the price: 3% and tax |
| **Bucket** | One of up to 64 rows that share the standing places of a section |
| **Checkout** | One attempt to pay for a hold |
| **Draw** | The moment in which everybody in the waiting room gets a random place |
| **Explore** | The part of the website where people find events of all organizers |
| **Gate** | The small service that runs the waiting room |
| **Greeting** | A short video that a performer sends for the event's page |
| **Hold** | Seats that are yours for 8 minutes while you pay |
| **Organizer** | Who sells tickets: a theatre, a club, a festival. In the code: organization |
| **Pass** | A signed note from the API that lets somebody join a queue. A **series pass** is something else: one ticket for all dates of a series |
| **Payout** | The organizer's money on its way to their bank |
| **Series** | One show on many dates |
| **Store** | The public page of one organizer |
| **Venue** | The place, with its sections and seats |
| **Waiting room** | The queue before a big sale |

## Words of the trade

| Word | What it means |
|---|---|
| **Advisory lock** | A lock in Postgres on a number that we choose, not on a row. It makes sure that only one process does a job |
| **API** | The program that other programs talk to |
| **Audit log** | A list of who changed what and when, which nobody can change |
| **Background job** | Work that happens after the answer was sent |
| **CDN** | Servers all over the world that keep copies of public pages close to the reader |
| **Check constraint** | A rule inside a table. The database refuses a row that breaks it |
| **CI** | A computer that runs all checks for every change |
| **Container, image** | A program packed together with everything it needs, so it runs the same everywhere |
| **CORS** | The browser's rules for a page that talks to another address |
| **Cursor** | "Go on after this one": how long lists are read in parts |
| **Deadlock** | Two transactions that each wait for what the other has |
| **Dependency injection** | A class says what it needs, and somebody else gives it. So a test can give it something else |
| **Domain rule** | A rule of the business, such as "a hold lasts 8 minutes", free of technology |
| **Double-entry** | Bookkeeping in which each movement is written on at least two accounts and adds up to 0 |
| **DTO** | A description of what a request may look like, used to check it |
| **Durable workflow** | A list of steps whose results are saved, so that it goes on after a crash |
| **Ed25519** | A way to sign: a private key signs, a public key checks |
| **Feistel network** | A formula that shuffles numbers without a list. Many ciphers use it |
| **Guard** | Code that asks "who is this?" before a request is handled |
| **HMAC** | A signature with one secret that both sides know |
| **HOT update** | Postgres changes a row in its place and does not touch the indexes. It only works if no indexed column changes |
| **Idempotent** | Doing it twice has the same effect as doing it once |
| **Index** | A sorted copy of a column, for finding rows fast. Each one makes writing slower |
| **Integration test** | A test with the real database and the real parts |
| **Kafka** | A store for a stream of notes, which many readers can read at their own pace |
| **Lint** | A program that reads code and complains about what breaks the rules |
| **Load test** | Many pretended users at once, to find out what breaks first |
| **Migration** | A step that changes the shape of the database |
| **Mock** | A pretended part in a test |
| **Modular monolith** | One program with walls inside |
| **Monorepo** | Several apps in one repository |
| **Multi-tenant** | Many customers share one system, and none sees another |
| **Optimistic locking** | Work without a lock, and check at the end whether somebody else was faster |
| **ORM** | A library that writes SQL for you |
| **Outbox** | A table of notes that is written together with the change, and sent later |
| **p50, p95, p99** | p99 of 16 ms: 99 of 100 requests were faster than 16 ms |
| **Passkey** | Signing in with a finger or face. The secret never leaves the phone |
| **Permission** | One thing that somebody may do. A role is a bundle of them |
| **Principal** | Whoever makes a request: a member, an API key or a buyer |
| **Property test** | A test that tries hundreds of random inputs against one rule |
| **Rate limit** | How often somebody may ask in a certain time |
| **Reconciliation** | Comparing our books with those of the payment company |
| **Replica** | A copy of the database for reading |
| **REST** | A style of API: addresses are things, and GET, POST and DELETE are what you do with them |
| **Row lock** | "This row is mine until my transaction ends" |
| **Row-level security (RLS)** | The database decides for each row who may see it |
| **RPO, RTO** | How much may be lost, and how long the repair may take |
| **Savepoint** | A small transaction inside a big one. It can fail alone |
| **SDK** | A package that makes our API easy to use from other people's code |
| **Session** | "This browser is Asha", kept on our side |
| **Shard** | One of several databases that share the data |
| **Signature** | Proof that a note comes from us and was not changed |
| **`SKIP LOCKED`** | Leave out rows that somebody has locked, and do not wait |
| **SSE** | Server-sent events: a page keeps one connection open, and we send news over it |
| **SSRF** | An attack in which our server is made to call an address inside its own network |
| **Transaction** | Several changes that all happen, or none |
| **Turnstile** | Cloudflare's check that somebody is a person |
| **UUID v7** | An id that nobody can guess and that is in order of time |
| **Valkey** | A very fast store in memory. The free continuation of Redis |
| **Webhook** | They call us when something happens, so we need not ask |
| **Worker** | Our second process, for slow work |
