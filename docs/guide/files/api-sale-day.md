# File map: the day of the sale

This map covers what works hardest when tickets go on sale: the waiting room, the live seats, the check for bots, the store that buyers use, webhooks, the worker behind the API, and the gate in front of it.

How they work and why is told in [the live seat map](../features/07-live-seat-map.md), [the waiting room](../features/08-waiting-room.md), [bots and limits](../features/09-bots-and-limits.md) and [events, mails and webhooks](../features/10-events-mails-webhooks.md).

**How to read it:** one table for each folder. Tests stand in `__test__` folders beside the file they are about, and are not listed. Tests with real databases are in `apps/api/test/`.

## Module `rooms`

The API's half of the waiting room. It gives signed-in buyers a pass for the gate, and tells the gate every 2 seconds how the event stands. Open `apps/api/src/modules/rooms/services/rooms.service.ts` first. The queue itself is in the gate, at the end of this map.

### `apps/api/src/modules/rooms/`

| File | What it does |
|---|---|
| `rooms.module.ts` | Puts the module together |

### `apps/api/src/modules/rooms/controllers/`

| File | What it does |
|---|---|
| `rooms.controller.ts` | Two controllers: buyers get their pass here, and organizers the four numbers of their queue |

### `apps/api/src/modules/rooms/services/`

| File | What it does |
|---|---|
| `rooms.service.ts` | Signs passes, opens a room for the first who asks, and reports status, opening and places left to Valkey for the gate |

### `apps/api/src/modules/rooms/types/`

| File | What it does |
|---|---|
| `services.ts` | What the service reads of an event with a waiting room |

## Module `realtime`

Sends free and taken seats to everybody who looks at a map. Open `apps/api/src/modules/realtime/services/live-availability.service.ts` first. The bits in Valkey are kept by the module `inventory`, in `apps/api/src/modules/inventory/services/live-seats.ts`.

### `apps/api/src/modules/realtime/`

| File | What it does |
|---|---|
| `realtime.module.ts` | Puts the module together |

### `apps/api/src/modules/realtime/controllers/`

| File | What it does |
|---|---|
| `realtime.controller.ts` | The seat map, the seats of one section, and the live connection, which it refuses above 20,000 viewers |

### `apps/api/src/modules/realtime/domain/`

| File | What it does |
|---|---|
| `availability-delta.ts` | Packs seats into bits, and finds what changed between two states |

### `apps/api/src/modules/realtime/services/`

| File | What it does |
|---|---|
| `live-availability.service.ts` | Looks at each watched event twice a second, sends the difference to its viewers, and has the bits rebuilt every 5 seconds |

### `apps/api/src/modules/realtime/types/`

| File | What it does |
|---|---|
| `services.ts` | A viewer's stream, and the channel that holds all viewers of one event |

## Module `shield`

The check that a buyer is no bot. It knows no other module, so all of them may use it. Open `apps/api/src/modules/shield/services/bot-check.ts`, it is nearly the whole module.

### `apps/api/src/modules/shield/`

| File | What it does |
|---|---|
| `shield.module.ts` | Puts the module together |

### `apps/api/src/modules/shield/constants/`

| File | What it does |
|---|---|
| `bot-check.ts` | The three results of a check: solved, refused, no answer |

### `apps/api/src/modules/shield/services/`

| File | What it does |
|---|---|
| `bot-check.ts` | Asks Cloudflare about a solved check, lets each one count once, decides what an outage is, and counts people for the report |

### `apps/api/src/modules/shield/types/`

| File | What it does |
|---|---|
| `services.ts` | The address and the two keys of Turnstile |

## Module `store`

Everything a buyer does under the address of one organizer, such as `/v1/store/rang-bhavan`. It has few rules of its own and calls the modules that have them. Open `apps/api/src/modules/store/controllers/store.controller.ts` first: it lists all routes of a buyer.

### `apps/api/src/modules/store/`

| File | What it does |
|---|---|
| `store.module.ts` | Puts the module together |

### `apps/api/src/modules/store/controllers/`

| File | What it does |
|---|---|
| `store.controller.ts` | Two controllers. The public one shows the store and its events. The buyer's one holds seats, pays and shows tickets |

### `apps/api/src/modules/store/guards/`

| File | What it does |
|---|---|
| `buyer.guard.ts` | Lets only signed-in people through, and finds the organization from the store's name in the address |

### `apps/api/src/modules/store/repositories/`

| File | What it does |
|---|---|
| `coming-events.ts` | The query for a store's coming events, for its first page. Reads 600 dates at most, before the dates of a series become one card |
| `event-page.ts` | The queries for the page of one event: the event, its gates, sections, batches and the greetings that may be shown. Never a draft |

### `apps/api/src/modules/store/services/`

| File | What it does |
|---|---|
| `store.service.ts` | Finds a store by its name, and puts its first page and the page of an event together, with the prices that buyers pay |

### `apps/api/src/modules/store/types/`

| File | What it does |
|---|---|
| `services.ts` | A store, and a coming event as the query brings it |

## Module `webhooks`

What an organizer sees and sets up of webhooks: addresses and the list of messages. It sends nothing itself, that is the worker's job. Open `apps/api/src/modules/webhooks/services/webhooks.service.ts` first.

### `apps/api/src/modules/webhooks/`

| File | What it does |
|---|---|
| `webhooks.module.ts` | Puts the module together |

### `apps/api/src/modules/webhooks/controllers/`

| File | What it does |
|---|---|
| `webhooks.controller.ts` | The routes for addresses, their messages, "send a test" and "send again" |

### `apps/api/src/modules/webhooks/dto/`

| File | What it does |
|---|---|
| `webhook.dto.ts` | Checks what comes in: the address, the chosen events, and whether it is on |

### `apps/api/src/modules/webhooks/services/`

| File | What it does |
|---|---|
| `deliveries.service.ts` | The messages: lists what was sent to an address, queues a test, and queues an old message again |
| `webhooks.service.ts` | The addresses: adds, changes and removes them, at most 10. Turning one off drops what still waits for it |

### `apps/api/src/modules/webhooks/types/`

| File | What it does |
|---|---|
| `services.ts` | Rows of an address and of a delivery, as the database gives them |

## The worker

The second process of the API's code. It sends mails and webhooks, checks pictures and videos, and tells people when places are back. It starts in `apps/api/src/worker.ts`. Open `apps/api/src/worker/worker.module.ts` first, then `apps/api/src/worker/services/outbox-relay.ts`.

### `apps/api/src/worker/`

| File | What it does |
|---|---|
| `worker.module.ts` | Starts all loops of the worker, creates the Kafka topic if it is missing, and lets each loop finish at the end |

### `apps/api/src/worker/constants/`

| File | What it does |
|---|---|
| `worker.ts` | The worker's fixed words: how a mail was refused, why a program ended, who gets a mail, kinds of video files |

### `apps/api/src/worker/domain/`

| File | What it does |
|---|---|
| `booking-email.ts` | Writes the mail for a sale or a cancelled order. All other mails begin in `letter-for.ts` |
| `letter-for.ts` | Picks the letter for a kind of mail from the queue. Answers nothing when it is no longer true |
| `picture-type.ts` | Tells the type of a picture from its first bytes, whatever its name says |
| `places-back.ts` | The rules for "places are back": how long a place must stay free, and how many people hear of it |
| `retry.ts` | When a mail or a file is tried again: after 5 seconds, then twice as long each time, up to an hour |
| `video-file.ts` | Tells the type of a video from its first bytes, lists the allowed decoders, and judges length and content |
| `webhook-retry.ts` | When a webhook is tried again: four times longer each time, up to 12 hours, for three days. Slower than `retry.ts`, and with some chance |
| `words.ts` | Dates, times and money as text for mails |

### `apps/api/src/worker/domain/mails/`

| File | What it does |
|---|---|
| `buyer-mails.ts` | Letters to buyers: wait, the event goes ahead, places are back. Also the answer to somebody who reported an event |
| `date-mails.ts` | Letters about dates: the event has a new one, or one date of a pass is cancelled |
| `letter.ts` | Small parts that all letters share, such as "Answer this email" and the link to the event |
| `operator-mails.ts` | Letters to Kataar itself: a store waits for its check, a store has changed, somebody reported an event |
| `organizer-mails.ts` | Letters to an organizer: the store is checked or approved, an event left Explore, sales were stopped or opened again |

### `apps/api/src/worker/helpers/`

| File | What it does |
|---|---|
| `draw-picture.ts` | Draws a picture anew in several sizes, plus one for sharing. So nothing of the stranger's file is ever sent on |
| `follow-booking-events.ts` | Reads booking events from Kafka one by one, tries each until it is handled, and only then marks it as read |
| `mail-refusal.ts` | Tells whether a mail server refused this one mail, or whether it is an outage that hits all mails |
| `make-video.ts` | Makes a new video of 720p and a still picture from a stranger's file, with ffmpeg |
| `run-program.ts` | Runs another program safely: without a shell, without our secrets, with little priority, and with limits for memory and time |
| `until-stopped.ts` | Repeats a job until the worker is stopped, and goes on after a failure. Also a pause that ends early at the stop |
| `video-tools.ts` | Finds ffmpeg and ffprobe, checks that a downloaded one is the real one, and says what a build lacks |

### `apps/api/src/worker/services/`

| File | What it does |
|---|---|
| `booking-emails.ts` | Sends the mail for each sale and each cancelled order, driven by Kafka. Remembers what is done, so a repeat sends nothing |
| `file-queue.ts` | The queue for uploaded files, shared by pictures and videos. Organizations take turns, unused files are deleted, and 8 tries are enough |
| `mail-context-loader.ts` | Reads all that a letter may need, as it is at this moment: store, event, tickets, report |
| `mail-sender.ts` | Sends all other mails from the table `mail_queue`, one after another, and tries again for about a day and a half |
| `outbox-relay.ts` | Carries events from the table `outbox_events` to Kafka: sends first, deletes after. One relay works at a time |
| `picture-checker.ts` | Takes pictures from the file queue, draws them anew and publishes them |
| `places-back.ts` | Counts free places of sold out events that somebody waits for, and queues a mail for as many people as there are places |
| `video-checker.ts` | Takes videos from the file queue and makes new ones, one at a time. Tells the API that videos are switched on |
| `webhook-fan-out.ts` | Reads booking events from Kafka and writes one delivery for each address that wants them. Sends nothing |
| `webhook-sender.ts` | Sends the deliveries that are due, signed, many at once, with a limit for each organization and address. Plans the next try |
| `webhook-transport.ts` | The HTTP request itself, to an address that a stranger chose: https only, never into a private network, no redirects |

### `apps/api/src/worker/types/`

| File | What it does |
|---|---|
| `domain.ts` | Types for the rules and letters, such as a booking for its mail, and all that a letter may use |
| `helpers.ts` | Types for the helpers, such as what a reader of Kafka brings along |
| `services.ts` | Types for the services, such as a queued mail and a queued delivery |

## The gate

The waiting room, a small program of its own with Fastify and Valkey, and without a database. Node runs its TypeScript directly, so there is no build. Open `apps/gate/src/calling.ts` first, because it is short, then `apps/gate/src/rooms.ts`. Its tests are `apps/gate/src/__test__/calling.spec.ts` for the rule and `apps/gate/test/gate.test.ts` for everything with a real Valkey.

### `apps/gate/`

| File | What it does |
|---|---|
| `package.json` | The gate's few packages, and its commands to start and test it |
| `tsconfig.json` | TypeScript settings. Only for checking, since nothing is built |
| `vitest.config.ts` | Splits the tests: quick unit tests, and integration tests with a Valkey in a container |

### `apps/gate/test/`

| File | What it does |
|---|---|
| `gate.test.ts` | Tries the whole gate against a real Valkey: joining, the draw, calling people in, turns that end, and sales that open later |

### `apps/gate/src/`

| File | What it does |
|---|---|
| `app.ts` | The routes: see the queue, join it, go in. Checks the signed notes and turns each result into an answer |
| `calling.ts` | How many people are called next, from the API's speed, the places left and who is inside. One plain function |
| `config.ts` | Reads and checks the four settings: port, website, Valkey, and the secret shared with the API |
| `keys.ts` | The names of the Valkey keys of a room, with two that only the gate uses |
| `main.ts` | Starts the gate, and stops it in the right order |
| `rooms.ts` | One waiting room and what happens to it each second: the seed, the draw, calling people, letting them in |
| `scripts.ts` | The Lua scripts for what must happen in one piece in Valkey: join, draw, undo the draw, call, admit |
| `speed.ts` | Counts in memory how often an account asks: 10 times in 10 seconds |

### `apps/gate/src/constants/`

| File | What it does |
|---|---|
| `room.ts` | Why somebody is not let in, and the sign for "this gate does not know its rooms yet" |

### `apps/gate/src/types/`

| File | What it does |
|---|---|
| `gate.ts` | Types of the gate: a room, the state of a queue, an admission, and the options of the app |
