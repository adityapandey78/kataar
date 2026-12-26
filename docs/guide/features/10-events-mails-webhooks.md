# Events, mails and webhooks

When Asha has paid, more has to happen: she gets a mail with her ticket, and Rang Bhavan's own software hears about the sale. None of this may slow down the sale, and none of it may get lost.
So the API only writes down **that** something happened. A second program, the **worker**, does the rest.

A few words first:

- **Event** (in this chapter): a short message that says what happened, such as "booking confirmed". It is not a concert.
- **Outbox:** a table in our database for messages that still have to go out. Like a tray on a desk for letters.
- **Kafka:** a program that keeps messages in order and lets several readers read them, each at its own speed. A **topic** is one stream of messages. It is cut into **partitions**, and the order is kept inside each one.
- **Webhook:** an HTTP request that *we* send to somebody else's server, to tell them something.
- **At least once:** a message surely arrives, but it may arrive twice.
- **Idempotent:** safe to do twice. The second time changes nothing.

## What people see

**Asha** pays ₹500 for seat B12. The page says "done" at once. Some moments later a mail arrives. If the mail server is broken for an hour, the sale works all the same, and the mail comes when the server is back.

**Ravi** of Rang Bhavan opens Settings, Developers:
1. He types the address of his own system, `https://tickets.rangbhavan.example/kataar`, and chooses which events he wants.
2. He sees a signing secret once and copies it.
3. He presses "Send a test".
4. He sees a list of messages, how often each was tried and what his server answered. What failed for good he can send again.

## The idea in one picture

```mermaid
flowchart LR
  api["API: sale, ledger entry and event in one transaction"] --> ob[("Postgres: outbox_events")]
  ob -->|"relay"| k["Kafka: booking events"]
  k --> em["BookingEmails"] --> smtp["Mail server"]
  k --> fo["WebhookFanOut"] --> q[("Postgres: webhook_queue")]
  q --> se["WebhookSender"] -->|"signed, https"| org["Organizer's server"]
  api -->|"other mails"| mq[("Postgres: mail_queue")] --> ms["MailSender"] --> smtp
```

Everything right of the first box runs in the worker (`apps/api/src/worker.ts`). If the worker stops, sales go on, and the letters wait in their trays.

## How it works, step by step

### 1. The event is written with the sale

The hard question: how do you do two things, "sell" and "tell", so that never only one of them happens?

If the API sold first and then told Kafka, it could crash in between. The sale is there, and nobody ever hears of it. If it told Kafka first, the sale could still fail. Then Asha gets a mail for a ticket that does not exist.

Postgres and Kafka cannot commit together. But two tables in Postgres can. So the event becomes a row in the same transaction. From `apps/api/src/common/events/record-event.ts`:

```ts
/** Records an event in the transaction that makes it true: it is published if, and only if, that commits. */
export const recordEvent = async (tx: Tx, event: Omit<DomainEvent, 'id'>): Promise<void> => {
  await tx.insert(outboxEvents).values(event);
};
```

This is the **transactional outbox** pattern. It is called in `apps/api/src/modules/inventory/services/bookings.service.ts`, once when a booking is made and once when it is cancelled.

An event holds only ids: its own, the organization, the kind, the booking. No name, no address. So there is no personal data in Kafka, and whoever handles the event later reads what is true **then**.

### 2. The relay carries it to Kafka

A loop in the worker takes up to 500 rows, sends them, and then deletes them. When there is nothing to do it looks again after a quarter of a second. From `apps/api/src/worker/services/outbox-relay.ts`:

```ts
      await this.producer.send({
        messages: events.map((event) => ({
          topic: BOOKING_EVENTS_TOPIC,
          key: event.bookingId,
          value: JSON.stringify(event),
        })),
        acks: -1,
      });
      await tx.delete(outboxEvents).where(
        inArray(
          outboxEvents.id,
          events.map((event) => event.id),
        ),
      );
```

Three decisions are in these rows:

- **Send, then delete.** If the worker dies in between, the row is still there and is sent again. So an event can come twice, and never zero times. The other order would lose events.
- **`key: bookingId`.** Kafka puts messages with the same key into the same partition, and keeps their order. So "cancelled" never comes before "confirmed" for one booking.
- **`acks: -1`.** Kafka says yes only when all its copies that are up to date have the message.

Two workers could mix up the order. So a relay first takes an **advisory lock**, a lock in Postgres with only a number for a name. One relay works at a time. If it dies, its transaction ends, and the lock is free by itself.

### 3. Two readers

Two parts of the worker read the topic: `BookingEmails` and `WebhookFanOut`. Each is a **consumer group** of its own, so each gets every event and remembers how far it has read. If mails are slow, webhooks do not wait.

Both use `apps/api/src/worker/helpers/follow-booking-events.ts`. It handles one message, and only then tells Kafka "I have this one" (a **commit**). If handling fails, it tries the same event again, after half a second, then one, two, up to 30 seconds, for as long as it takes. Later events wait. That sounds bad, but if the mail server is down, the next mail would fail too.

A message that cannot be read at all is logged and skipped. Otherwise it would stop its partition for ever.

### 4. The mail for a sale, once

An event can come twice. Asha should still get one mail. So the reader first writes "I have done this event" into a table, where each event can stand only once. From `apps/api/src/worker/services/booking-emails.ts`:

```ts
    return this.tenantDb.withTenant(event.orgId, async (tx) => {
      const claimed = await tx
        .insert(processedEvents)
        .values({ consumer: CONSUMER, eventId: event.id })
        .onConflictDoNothing()
        .returning({ eventId: processedEvents.eventId });
      if (claimed.length === 0) {
        return;
      }
      const booking = await this.findBooking(tx, event.bookingId);
      if (booking) {
        await this.mail.send(bookingEmail(event.type, booking));
      }
    });
```

The mail is sent **inside** the transaction. Elsewhere in Kataar that is forbidden, because a slow server would keep a transaction and its locks open. Here it is done on purpose: if the mail fails, the note "done" goes away too, and the event is tried again. The lock is only on this one event, and this is not the path of a buyer.

One gap is left, and no program can close it: the mail server says yes, and the worker dies before it commits. Then the mail goes out twice. The other order could lose it. Two mails are better than none.

**Which failure is it?** `apps/api/src/worker/helpers/mail-refusal.ts` tells them apart:

| The mail server | What we do |
|---|---|
| Does not answer, or refuses our password | An outage. Wait and try again, for as long as it takes |
| Refuses this address or this content for good | Log it and go on, so that others get their mail |
| Refuses this address for now, such as a full mailbox | 4 tries, then go on |

### 5. All other mails: a queue in Postgres

There are 17 more kinds of mail: an event was moved, sales were stopped, places are back, a store was approved. They do not go through Kafka. The change writes a row into `mail_queue`, in its own transaction. It is the same idea as the outbox, only shorter.

`MailSender` takes one row at a time (`apps/api/src/worker/services/mail-sender.ts`):

```ts
    const due = this.db
      .select({ id: mailQueue.id })
      .from(mailQueue)
      .where(lte(mailQueue.dueAt, this.clock.now()))
      .orderBy(asc(mailQueue.dueAt), asc(mailQueue.id))
      .limit(1)
      .for('update', { skipLocked: true });
    const [queued] = await this.db
      .update(mailQueue)
      .set({ dueAt: this.inFuture(LEASE_MS), tries: sql`${mailQueue.tries} + 1` })
      // ...
      .where(eq(mailQueue.id, due))
      .returning();
```

This is how you build a queue in Postgres:
- `FOR UPDATE SKIP LOCKED` means: lock this row, and if another worker has it already, take the next one. Nobody waits.
- The row is not deleted yet. It is made **due later**, in 15 minutes. This is a **lease**: if the worker dies, the row becomes due by itself, and another worker takes it.
- After the mail is sent, the row is deleted. If it failed, it is due again after 5 seconds, then 10, then 20, up to one hour, and 45 times at most. That is about a day and a half.

The row holds only ids. The letter is written in the last moment, from what is true then (`apps/api/src/worker/domain/letter-for.ts`). If Kataar stopped the sales of an event and opened them again a minute later, the letter "sales are stopped" is no longer true, and it is not sent.

### 6. Webhooks: Kafka says what, Postgres says when

For webhooks the reader of Kafka does **not** send. It only writes one row for each address into `webhook_deliveries` and `webhook_queue`. A second loop sends them.

Why two steps? Because the servers belong to strangers. One of them may hang for ten seconds, or be off for a day. If the Kafka reader sent the messages itself, one bad server would hold up all other organizers. And Kafka cannot do "this one again in five hours". A table with a column `due_at` can.

`apps/api/src/worker/services/webhook-sender.ts` uses the same trick as the mails, with a lease of one minute. It sends many at once, but with limits: 400 on their way for each worker, about 60 for one organization, about 20 to one address. So one hanging server cannot fill all the places.

**When a try fails,** the next one is planned in `apps/api/src/worker/domain/webhook-retry.ts`:

```ts
  const deadline = createdAt.getTime() + GIVE_UP_AFTER_MS;
  if (now.getTime() >= deadline) {
    return null;
  }
  const wait = Math.min(FIRST_WAIT_MS * 4 ** (tries - 1), LONGEST_WAIT_MS) * (1 + JITTER * random);
  return new Date(Math.min(now.getTime() + wait, deadline));
```

5 seconds, 20 seconds, 80 seconds, about 5 minutes, and so on up to 12 hours. This is **exponential backoff**. The last try is three days after the message was made. The `JITTER` adds up to 20% by chance. Without it, a thousand messages that failed together would all come back together, and knock the server over again.

### 7. The signature

Anybody can send a request to Ravi's server and say "I am Kataar, this booking is paid". So every message is signed. From `apps/api/src/common/webhooks/signature.ts`:

```ts
  const timestamp = String(getUnixTime(now));
  const signature = createHmac('sha256', Buffer.from(secret.slice(PREFIX.length), 'base64'))
    .update(`${id}.${timestamp}.${body}`)
    .digest('base64');
  return {
    'webhook-id': id,
    'webhook-timestamp': timestamp,
    'webhook-signature': `v1,${signature}`,
  };
```

Ravi's server makes the same HMAC with its copy of the secret and compares. The time is part of it, so an old message that somebody caught cannot be sent again a week later: our SDK refuses what is older than 5 minutes (`packages/sdk/src/webhooks.ts`). The format is **Standard Webhooks**, an open standard, so there are ready checks in most languages.

**The secret is not in our database.** It is computed from the id of the address and a key of the server, `WEBHOOK_SIGNING_KEY`. Whoever steals a copy of the database cannot sign anything.

### 8. Addresses that strangers choose

This is the dangerous part. Somebody could type an address that leads **into our own network**, for example to the service where cloud servers read their passwords. Our worker would send a request there for them. This attack is called **SSRF** (server-side request forgery).

To check the name when it is saved is not enough. The attacker saves a harmless name, and later lets it point to `10.0.0.5`. So the check runs at the connection itself. From `apps/api/src/worker/services/webhook-transport.ts`:

```ts
const publicLookup: LookupFunction = (hostname, options, callback) => {
  void addressesOf(hostname).then((addresses) => {
    // ...
    if (!addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(new Error(`${hostname} is not on the internet`), '');
    }
    return options.all ? callback(null, addresses) : callback(null, first.address, first.family);
  });
};
```

Node asks this function for the address, checks nothing itself, and connects to exactly what it returns. There is no moment in between in which the name could change. An address that is a bare number, such as `https://10.0.0.5`, is refused even before that. Also: only https, no redirects, 10 seconds at most, and an answer above 64 KB is cut off.

A message to an organizer holds ids and amounts, and nothing about the buyer. Whoever needs the name asks the API with a key.

## The data

| Table | One row is | When it goes |
|---|---|---|
| `outbox_events` | An event that Kafka does not have yet | When Kafka has it |
| `processed_events` | "This reader has done this event" | Never yet |
| `mail_queue` | A mail that has to be written and sent | When it is sent or given up |
| `webhook_endpoints` | An address of an organizer. `enabled_since` is empty while it is off | When it is removed |
| `webhook_deliveries` | One message to one address, with its state and tries | Never yet |
| `webhook_queue` | "Try this delivery at this time" | When it arrived or failed for good |

The topic is `kataar.booking-events.v1`, with 6 partitions. The three queue tables have no row-level security, because the worker reads them for all organizations. They hold ids only. What belongs to one organization is then read inside `withTenant`.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where in the code |
|---|---|---|
| The API dies before the sale is committed | No sale, and no event | `apps/api/src/common/events/record-event.ts` |
| Kafka is down | Sales go on. Events wait in the outbox. Mails of the other queue still go out | `apps/api/src/worker/worker.module.ts` |
| The worker dies after sending to Kafka, before deleting | The event comes twice. Readers notice | `apps/api/src/worker/services/outbox-relay.ts` |
| The same event comes twice for a mail | The second one finds the row in `processed_events` and stops | `apps/api/src/worker/services/booking-emails.ts` |
| The same event comes twice for a webhook | A unique index allows one delivery for each address and event | `apps/api/src/common/webhooks/queue-delivery.ts` |
| The mail server is down | The same event is tried until it works | `apps/api/src/worker/helpers/follow-booking-events.ts` |
| One mailbox is full | 4 tries, then the next buyer | `apps/api/src/worker/services/booking-emails.ts` |
| An organizer's server hangs | Ten seconds, then later again. It can take about 20 places of 400 | `apps/api/src/worker/services/webhook-sender.ts` |
| An organizer's server is off for a week | After three days the delivery is "failed". Ravi can send it again with one press | `apps/api/src/modules/webhooks/services/deliveries.service.ts` |
| The address leads into our network | Refused at the connection | `apps/api/src/worker/services/webhook-transport.ts` |
| Ravi turns the address off, sells, and turns it on again | What happened while it was off is never sent. The times are compared | `apps/api/src/worker/services/webhook-fan-out.ts` |
| The worker is stopped for a new version | Each part finishes what it holds, then ends | `onApplicationShutdown` in `apps/api/src/worker/worker.module.ts` |

**What Ravi's server must do:** remember the `webhook-id`, because the same message can come twice, and not count on the order.

## Why this way, and not the popular other way

The reasons are in `docs/decisions/phase-3.md`, D8 to D11, and `docs/decisions/phase-4.md`, D31 to D33.

**Send the mail inside the request.**
- Good: the simplest. No worker, no queue, no Kafka.
- Why not: Asha would wait for the mail server. If it is down, is the sale then broken? And if we send first and the sale fails after that, the mail is a lie.
- When we do: for the sign-in code. The API sends it itself, and the person is waiting for exactly this mail.

**Write to Kafka directly after the commit.**
- Good: one table and one loop less.
- Why not: a crash between the two loses the event, and nobody notices (D8). It happens rarely, and that makes it worse: you find it when a customer asks where the mail is.

**Debezium.** It reads the log of Postgres and sends every change to Kafka, so no relay is needed.
- Good: no loop that asks four times a second, and very little delay.
- We did not write down a reason against it. What is true today: it would be one more service to run, and our relay has about 75 rows of code.
- When it would fit: with many tables and many readers.

**BullMQ (a queue in Redis).**
- Good: retries, delays and a dashboard, ready to use.
- We did not write down a reason against it. One thing follows from the design: a job in Redis cannot be in the same transaction as the sale. So the outbox would still be needed in front of it.

**RabbitMQ.**
- Good: made for work queues, and it can hand out single messages again.
- We did not write down a comparison. `PLAN.md` chose Kafka because the owner knows it, and for its new share groups, which work like a queue. The code does not use share groups today, only ordinary consumer groups.

**Only Postgres, and no Kafka.** Honestly, for two readers this would be enough, and our mail queue shows that it works. The owner decided to follow the plan and use Kafka now (D8).

**Send webhooks from the Kafka reader.** One hanging address would hold up all others, and Kafka has no "later" (D31).

**Keep the secrets in the database.** Then a stolen copy could sign messages. The price of computing them: Ravi cannot change a secret alone. He has to remove the address and add it again (D32).

## Limits today

- **99.9% within 5 seconds is a target.** It is not measured. The computer was too busy for a fair number (`docs/decisions/phase-4.md`).
- **Two tables only grow:** `processed_events` and `webhook_deliveries`. The code says in a `ponytail:` comment when to clean them.
- **Mails go out one after another,** about 20 in a second. If an event with 5,000 buyers is moved, that takes some minutes.
- **The topic is created with one copy,** for the one Kafka on a laptop. Production has to create it with more.
- **Hanging servers of many organizations together** can still fill the 400 places.
- **Only mails.** `PLAN.md` also names SMS and WhatsApp. They are not built.
- **Two kinds of event:** a booking was confirmed, a booking was cancelled.

## Questions you may be asked

**Why do you need an outbox?**
Because a database and Kafka cannot commit together. If I sell first and then publish, a crash in between loses the event. If I publish first, the sale can still fail, and I have told the world something false. So I write the event into a table in the same transaction as the sale. A relay reads the table and publishes. Then the event exists exactly if the sale exists.

**Is it exactly once?**
No, it is at least once, and the readers are safe to run twice. The relay sends first and deletes after that, so a crash repeats an event and never loses one. Each reader writes down which events it has done, in the same transaction as its work. For mails one gap stays: if the mail server says yes and we crash before the commit, the mail goes twice. Nobody can close that gap from our side.

**How do you keep the order of events?**
For one booking, the order matters, so the booking id is the Kafka key and all its events are in one partition. Only one relay publishes at a time, held by an advisory lock in Postgres, so two workers cannot mix them up. Between two bookings the order does not matter. For organizers we promise no order, because a retry can arrive after a later message.

**How do you build a job queue in Postgres?**
A table with a column for when the job is due. A worker selects one due row with `FOR UPDATE SKIP LOCKED`, so two workers never wait for each other or take the same one. It does not delete the row, it makes it due some minutes later. If the worker dies, the job comes back by itself. If the job is done, the row is deleted. For our numbers this is simple and safe, and it can be in the same transaction as the business change.

**A customer's webhook server is down for a day. What happens?**
We try again after 5 seconds, then after four times as long each time, up to every 12 hours, for three days. There is some chance in the times, so messages do not come back all at once. Other customers do not feel it, because one address can take only about 20 of the 400 places. After three days the message is marked as failed, stays in the list, and can be sent again by hand.

**How do you make sure that a webhook address does not attack you?**
The address could lead into our own network. We check the resolved address at the moment of the connection, in Node's own lookup function, so a name that changes after the check does not help. We follow no redirects, allow only https, and stop after ten seconds or 64 kilobytes. We also do not use the normal name lookup, because names that never answer would block its few threads for everybody.

**How does the receiver know that the message is from you?**
Each message has a signature: an HMAC over its id, the time and the exact text, with a secret that only they and we know. They compute it again and compare. The time stops somebody from sending an old message again. The secret is not stored on our side, it is computed from a server key, so a copy of our database is not enough to sign.

**You have Kafka and also queues in Postgres. Is that not one too many?**
They do different things. Kafka gives every reader all events in order, and a new reader can start from the first one it still has. A table gives one job to one worker, at a chosen time. For webhooks we need both. For two readers I could have done all of it in Postgres. Kafka is there because the plan expects more readers, and I would say openly that it is early.

## Read the code in this order

1. `apps/api/src/common/events/record-event.ts`: one insert, the whole idea of the outbox.
2. `apps/api/src/worker/services/outbox-relay.ts`: from the table to Kafka, send first and delete after.
3. `apps/api/src/worker/helpers/follow-booking-events.ts`: how a reader reads, tries again and commits.
4. `apps/api/src/worker/services/booking-emails.ts`: one mail for each event, also when it comes twice.
5. `apps/api/src/worker/services/mail-sender.ts`: the queue in Postgres, with a lease.
6. `apps/api/src/worker/services/webhook-fan-out.ts`: one delivery for each address.
7. `apps/api/src/worker/services/webhook-sender.ts`: sending, with places for everybody.
8. `apps/api/src/worker/services/webhook-transport.ts`: a request to an address that a stranger chose.
9. `apps/api/src/common/webhooks/signature.ts`: the signature, in 30 rows.
10. `apps/api/test/worker.test.ts`: crashes, repeats, full mailboxes and hanging servers, with a real Kafka.
