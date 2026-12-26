# Phase 5 decisions: waiting room and bot protection

Started 2026-12-23. The queue, its screens, the limits for each buyer and the check for bots are built. The large load test is next.

## 1. Scope

| Part | Delivers | State |
|---|---|---|
| 1. Queue | Sales that open at a set time, the waiting room, admission that follows how fast the API can hold seats | Built |
| 2. Screens | The buyer's waiting page; the organizer's switch, opening time and live view of the queue. In a second pull request, what every page shows while it waits, has nothing or fails | Built |
| 3a. Shield: limits | Tickets per person, holds that are never paid, speed rules per API key, address and account | Built |
| 3b. Shield: the check | A challenge for browsers, bots of our own that attack it, a fairness report | Built, against a stand-in for Cloudflare. Off until there are real keys (section 7). A risk score of our own waits for the first real sales |
| 4. Proof | 1M people in one queue and 250k buyers past it, on this laptop as far as it goes | Outlined |

Each part is one pull request, except part 2, which is two.

**Chosen by the owner on 2026-12-23:** a switch per event, sign-in before joining, and our own small Node service instead of
Cloudflare Workers for now.

**Left out, on purpose:**

| Not built | Why, and when |
|---|---|
| A risk score of our own | It would be made of guesses. The first real sales tell which signals mean anything |
| Running at the edge | Needs a Cloudflare account and a domain. The service keeps no state of its own, so it can move (Phase 8) |
| Selling the waiting room to other platforms | Ours has to hold first |
| 15M people | A laptop cannot show it. The design is counted for it below, the test runs in staging (Phase 8) |

## 2. High-level design

```mermaid
flowchart LR
  Buyer -->|"1. who am I (signed in), with a solved check"| API
  API -->|"is it real?"| Cloudflare
  API -->|pass| Buyer
  Buyer -->|"2. pass, for a place"| Gate[gate, small Node service]
  Buyer -->|"3. the room's state, same answer for everyone"| Cache[CDN] --> Gate
  Buyer -->|"4. place, when its number is called"| Gate
  Gate -->|admission| Buyer
  Buyer -->|"5. hold seats, with the admission"| API
  Gate <--> Valkey[(Valkey)]
  API -->|"how fast holds are"| Valkey
  API --> Postgres[(Postgres)]
```

The idea that makes it cheap: **a waiting person costs nothing.** The gate does not know or tell each person's position. It publishes
one small answer per event, the same for everybody, and each browser works out its own position from it. One answer can be kept by a CDN for a
second, so 15M people waiting reach us as a few requests a second.

**What a buyer goes through**

| Room | Page says | Behind it |
|---|---|---|
| Not open yet | A countdown. "Everyone who joins by then gets a random place in line" | Joining gives a number: 1, 2, 3 |
| Opens | "You are number 48,210", and how many are ahead | The numbers so far are shuffled, once, for everyone |
| Open, joined later | "You are number 912,004" | Behind everyone who was there, in order of arrival |
| Called | "It is your turn", 10 minutes, and which seats are free | The browser trades its place for an admission |
| Bought, or the 10 minutes are over | "Your turn is over", and a way to join again | The place and the admission are used up |
| Sold out | "Sold out. You stay number 48,210" | Nobody else is called until places come back |

**What a bot goes through.** Each layer stops what the one before it lets by:

| Layer | Stops | Decision |
|---|---|---|
| Speed rules | One machine that asks all the time | D28 |
| The check, before the queue or before a hold without one | A program without a real browser, and many accounts with one solved check | D31 to D33 |
| The draw | Whoever is first by milliseconds | D3 |
| Limits for each person | An account that got through everything, from buying or blocking more than one person may | D26, D27 |

Every step with its words is in `docs/product-flows.md` (2.4.1 and 2.4.2), the organizer's side in 3.3 and 3.7.

## 3. Low-level design

**Event, three new columns**

| Column | Means |
|---|---|
| `sales_open_at` | Null: on sale as soon as it is published, as today. Otherwise no online holds before it, with or without a waiting room |
| `waiting_room` | Off unless switched on |
| `max_tickets_per_person` | Null: no limit. Otherwise from the number per order to 50, checked by the database too (D26) |

A hold has one more: `admitted_at` says in which turn it was placed (D11).

All three are part of the draft, like the date. Until sales have opened, the first two can still be changed with `PUT /v1/events/:id/opening` (D10).

**Three signed notes, one format** (`packages/shared/src/helpers/signed-token.ts`): what it is for, event, person, number or nothing, end time, HMAC-SHA256.

| Note | Made by | Read by | Lives | Proves |
|---|---|---|---|---|
| Pass | API, for a signed-in buyer | gate | 10 minutes | This person may join this room |
| Place | gate | gate, and the browser for its number | Until sales end (D15 of phase 5.5) | This number is theirs |
| Admission | gate | API, on every hold | 10 minutes, or until they have bought | They were called |

A note for one purpose is refused for another. The API also checks that the admission names the signed-in buyer, so a copied one is useless. An event id has one spelling
everywhere (`UuidPipe` in the API): Postgres takes capitals for the same id, Valkey and the notes would not, and every other spelling would be an empty queue of its own.

**Gate** (`apps/gate`: Fastify and Valkey, no framework above it, no database)

| Route | Answers |
|---|---|
| `POST /rooms/:eventId/places` | The buyer's place. Asking again gives the same one, until their turn is over. 429 when an account asks too often (D28), here and for an admission |
| `GET /rooms/:eventId` | State, opening time, highest number called, and after opening the seed and size of the draw. `cache-control: public, max-age=1`. From the process's memory, also for ids that are no room. A refusal may be kept for a second as well: a crowd must not come past the cache just when the gate is in trouble |
| `POST /rooms/:eventId/admissions` | An admission, or 409 when the number has not been called |

**Valkey, per event** (all keys share the `{eventId}` tag, so they live on one shard)

| Key | Holds |
|---|---|
| `room:{eventId}:event` | From the API: status, opening, start, end of sales, places left, and the most one person may have, which only the API reads. Every 2 s while sales are open, once a minute before that and when closed. Gone 8 s after the next one was due |
| `room:{eventId}:hold-speed` | Each API process's hold p99 for this event, of the last seconds |
| `room:{eventId}:last` | Highest number given. The API reads this one, `queue` and `inside` for the organizer's figures |
| `room:{eventId}:places` | Person to number, so nobody gets two. The API takes a buyer out when they have bought |
| `room:{eventId}:queue` | Seed and size of the draw, highest position called, how many came, the rate |
| `room:{eventId}:admitted` | Until when each person let in may choose |
| `room:{eventId}:inside` | The same for those still choosing. The API takes a buyer out when they hold seats |
| `room:{eventId}:calls` | The last 30 s, to know who was called and is not here yet |
| `room:{eventId}:waits` | For the fairness report: how many people of the draw came in during each minute since the opening. Kept for 90 days after sales end |
| `room:{eventId}:caller`, `room:{eventId}:reporter` | Which gate calls in this second, and which API process reports until the next report is due |
| `rooms` | Which events have a room, and whose they are. From the first pass until sales end |

All of a room but its `waits` is gone a day after its sales end.

The check (`apps/api/src/modules/shield`) keeps its own:

| Key | Holds |
|---|---|
| `shield:{eventId}:passed:<buyer>` | This buyer has solved it for this event. One hour |
| `shield:token:<hash>` | This solved check has been used. Five minutes, as long as Cloudflare takes it |
| `ratelimit:check:<buyer>` | Their requests to the check in this minute (D32) |
| `shield:{eventId}:asked`, `:through`, `:unchecked` | How many different people, without who they were (HyperLogLog, 12 KB at most). 90 days, or one hour as long as nobody has solved it |

**The draw.** The numbers 1 to N given before opening go through a shuffle that can be computed for one number at a time: a Feistel network keyed by a
random seed, repeated until the result is at most N. Every number lands on its own position, and nothing is sorted or stored. The hash of the seed is
published before the sale and the seed at opening, so anyone can check that the draw was not changed afterwards.

**Calling people.** Once a second one gate process, whoever gets the lock, does:

```
room   = min(20,000, places left) - inside - called in the last 30 s and not here yet
called = called + min(room, rate for one second, how many wait)
```

`rate` grows by a fixed step when it is what holds people back and holds are quick, and is halved when they are slow: every API process writes the p99 of its
last holds to Valkey, and the target is the 50 ms of `PLAN.md`. When no API process reports the event, nobody is called.

**The API's side** (`apps/api/src/modules/rooms`) hands out passes and reports the event. The gate never asks the API anything. What a pass
needs to know about an event comes from Valkey; Postgres is asked for the store's name and, once sales are open at an event with a limit for each person, for what this buyer has (D26).

**The buyer's page** (`apps/web/src/modules/event`)

| File | Does |
|---|---|
| `helpers/room.ts` | The rules, without React: where the buyer stands (`roomStep`), how long it may take, when to ask the gate again |
| `hooks/use-room.ts` | The waiting room for one page: puts the hooks below together and says which step the buyer is at |
| `hooks/use-room-polling.ts` | Asks the gate, and when to ask it again |
| `hooks/use-join-room.ts` | Joins, after the bot check |
| `hooks/use-drawn-position.ts` | Works out the position after the draw |
| `hooks/use-room-entry.ts` | Trades the place for an admission when it is called |
| `hooks/use-opening.ts` | The countdown of an event without a waiting room. Asks the API once a minute whether the time has moved |
| `hooks/use-event.ts` | The event as it is now, asked for from the API without loading the page again (D14) |
| `helpers/place-store.ts` | Keeps the place on the device, with the account it belongs to and the hash of its draw |
| `components/waiting-room.tsx`, `queue-picture.tsx` | What each step says and shows |
| `common/hooks/use-bot-check.tsx` | Sends a request, and once more with a solved check when the API asks for one (D31) |
| `common/services/turnstile.ts`, `common/components/bot-check.tsx` | Cloudflare's part of the page, and the dialog it gets when it wants something of the buyer |

| The room is | The page asks again after |
|---|---|
| Not open yet | Half a minute, or at the opening if that is sooner, and up to 2 s more by chance |
| Open | 4 to 6 s |
| Sold out | 10 to 15 s |
| Not answering, or not there yet | 2 to 4 s |

Nobody inside asks at all. The chance keeps a crowd that saw the same countdown from asking in the same moment.

## 4. Decisions

### D1. Every event can open its sales at a set time
- **Problem:** today an event is on sale the moment it is published. A queue needs a moment everybody waits for.
- **Decision:** `sales_open_at` on the event, checked where a hold is placed. It is worth having without a waiting room too.
- **Alternative:** a time only for events with a waiting room. The same work for less.

### D2. Browsers compute their own position, nobody is told
- **Problem:** 15M people who each want to know their position.
- **Alternatives:** a live connection each, as `PLAN.md` says. One of our processes held 14,000 (`docs/benchmarks/phase-3.md`), so 15M would need more than
  1,000 processes doing nothing but waiting. Or a question each every 5 s: 3M requests a second to Valkey.
- **Decision:** one public answer per event that a CDN can keep for a second.
- **Cost:** a position is a second or two old, and the page has to ask again. Nobody can tell in a queue.

### D3. A shuffle that is computed, not a sorted list
- **Alternatives:** a sorted set with a random score, as `PLAN.md` says. It holds 15M entries in one key, and "who is number 48,210" is a question to Valkey for each person.
- **Decision:** two counters and a keyed shuffle. The person to number list is still needed so that nobody has two places, but it is touched once a person.
- **Why it is fair:** arriving first gives nothing, and arriving with ten browsers gives one place, because the place belongs to the account.
- **Cost:** people who left before opening still have a position. They are called and do not come, so the next ones are called 30 s later.

### D4. One shared secret between API and gate
- **Alternatives:** Ed25519 key pairs, as `PLAN.md` says and as tickets have. They matter when whoever checks must not be able to sign: a scanner at the door. Here
  both sides are ours, and HMAC is far cheaper to check on every hold.
- **Decision:** `GATE_SECRET`, HMAC-SHA256.
- **Revisit when:** another platform checks our admissions itself.

### D5. Only taking seats needs an admission
- **Decision:** the API asks for an admission when a hold is placed online, and nowhere else. A checkout needs a hold, so it is covered. The seat map stays open to look
  at, because it is served from a cache.
- **Selling at the box office** goes through the organizer's own access and skips the room, as it skips the opening time.

### D6. The number of people let in follows the API, not a setting
- **Alternatives:** a number per minute the organizer types in. Too low wastes the sale, too high brings it down, and nobody knows it beforehand.
- **Decision:** the rule in section 3, event by event, measured only on buyers the gate let in. One number for the whole API would let one organizer's slow sale, or a
  crowd that is refused at the door, decide how fast everybody else's queue moves. It is how TCP finds the speed of a line: a little more while it goes well, half when it does not.

### D7. The API writes what the gate needs to Valkey, the gate asks nobody
- **Alternatives:** the gate asks the API over HTTP: an address, a secret and a rate limit more, and a second way to notice that the API is down. Or the API writes
  when an event changes: the write to Valkey can fail after Postgres has committed, and then the gate is wrong for good.
- **Decision:** the API writes the state of every open room every 2 s, one process for each room, and what it wrote ends by itself. A missed write is repaired by the
  next, and silence means that the API is down. Organizations are served side by side, so one with too many rooms delays only its own.

### D8. No more people inside than there are places left
- **Problem:** 300 places and 5,000 people let in is a queue that ends in "taken" for most of them.
- **Decision:** the places left limit how many choose at the same time, both when people are called and when they come. When people do not buy, the next ones are called.
- **Cost:** the last places sell a little slower. Expired holds are taken back before counting, or a room with nobody inside would stay sold out for good.

### D9. A place lets its buyer in once
- **Decision:** after 10 minutes without a purchase the buyer queues again, at the end. Asking again within the 10 minutes gives the same end time, so a reload costs nothing and gains nothing.
- **One purchase.** Within the turn a buyer can release seats and choose others, but once they have bought, the admission is used up. Otherwise the first one called could
  buy again and again for 10 minutes.

### D10. The opening can be moved until it has come, and never afterwards
- **Problem:** a band is late, or a poster had the wrong time on it. Everything else about a published event is fixed.
- **Decision:** time and waiting room can be changed as long as sales have not opened, also to "now". The API tells the gate at once. If that
  fails, or an older report comes in after it, the next one is due within 2 s.
- **Moved in the very second of the draw:** the draw is undone, nobody is inside any more, the API refuses a turn from before the opening, and everyone who has joined by the new opening is in the next one. Otherwise all who come
  after the first draw would stand in order of arrival, although the page promises them a random place. The seed stays the same, or every place kept on a device would be
  worthless. It is shown only while sales are open, so at most a few pages saw it for a second.
- **Again after a pause (Phase 5.5, D2):** when nothing was on sale between two batches of tickets, the next one opens like the first. The queue starts anew, with a new seed, because everybody knows the old one and most have gone. Who already has all the
  tickets they may have is told before they join, unlike at the first opening.
- **Not possible:** switching a waiting room on during a sale. People are choosing by then, and none of them has a place.
- **Cost:** a page that is open long before the opening learns of an earlier time within half a minute. Everyone who is in the draw still has the same chance.

### D11. Buying ends the turn
- **Problem:** after a purchase the buyer's place stayed used until their 10 minutes were over, and "Join again" gave the same used place back.
- **Decision:** the purchase takes the buyer out of `places` and `admitted`, and the gate gives a new number to anyone whose turn is over. The hold remembers its
  turn by the moment it began, so a purchase ends only that one: whoever pays late and has been let in again by then keeps the new one. Two times are never compared, only whether
  they are the same, because the clocks of gate and API may differ.
- **Two requests at once:** whether the turn is used is looked up after the hold is in. From then on the one-hold-per-buyer index keeps the buyer's other requests out, so none of
  them can buy unseen between the look and the hold.
- **Alternative:** no second turn for whoever has bought. That is the limit of tickets per person (D26), with a number the organizer sets.

### D12. People who wait do not follow the seats
- **Problem:** the event page keeps a live connection to the API for the free seats. A crowd in the waiting room would be a crowd at the API after all.
- **Decision:** the live connection starts with the turn. Until then the page shows the map and prices, which come from a cache, and says that free places show later. It does not ask which tickets
  the buyer has either.
- **Cost:** nobody can see from the line whether their favourite block is gone.

### D13. The browser keeps the place, and asks for the admission when somebody is looking
- **Decision:** the signed place is in the browser's local storage, so a reload or a closed tab loses nothing. The admission is only in memory, and asked for again after a reload:
  it is the same one, also while everything is taken for the moment. A place is traded in only while the page is visible, because the 10 minutes start with it. The tab's name says "Your turn" until then.
- **What if the queue was lost:** the hash of the draw is kept with the place. Another hash means another queue, and the page offers to join it. A gate that has just started
  answers "not now", never "no such room", before it has read which rooms there are.
- **Alternative:** our server remembers and answers "do you have a place?". A question to Valkey for each visitor, where today only joining is one.
- **Signing out** takes everything of that person off the device.
- **Cost:** on a second device the buyer presses "Join" once more, and gets the same place.

### D14. A crowd that hears news together does not act on it together
- **Problem:** when sales close, everyone who waits finds out within seconds. If each page then loaded itself again, thousands of requests would go through our web server, which the API
  takes for a single visitor and stops after 1,200 a minute. Every store's pages would fail with it.
- **Decision:** a page never loads itself again. That sales have closed it knows from the gate's public answer, and asks nobody. A refusal to join or to
  enter is not enough for it: a gate that has lost the room refuses in the same words. If the room is gone it asks the API for the event, at some moment
  within the next half minute.
- **Cost:** when a waiting room is switched off, some see the open sale up to half a minute later than others.

### D15. A page that waits is one picture, not many small ones
- **Problem:** each part of a page showed its own sign of waiting. One line moved while the rest stood still, which looked broken, and loaders stood wherever the text would have started.
- **Decision:** if the layout is known, all of it stands there as bars that glow together. If nothing is known, our loader stands alone in the middle. Never one after the other.
  `Loading` and `LoadingOrError` (`common/components/waiting.tsx`) decide it from one thing: whether they were given a layout.
- **How the bars keep step:** CSS starts each animation when its element appears, so parts that come later would glow out of time. `blank-shimmer.ts` sets the start of each to the page's own clock,
  moved by where the part stands. Without JavaScript they still glow, all at the same moment.
- **How two waits become one:** `wait-clock.ts` remembers when the wait began. The next page goes on from there instead of hiding for another 400 ms.
- **Cost:** only opacity and position change, which a phone's graphics chip does alone. It was tried with a processor made six times slower, not on a real cheap phone.
- **Alternative:** a loader for every page. Quicker to build, but the page then jumps from a drawing to its content, where bars already stand in the right place.

### D16. A press is answered before the server is
- **Problem:** Next.js keeps the old page until the first part of the new one has arrived. On 3G that took 0.6 to 1.5 seconds in which nothing changed, as if the press had not counted.
- **Decision:** one listener for the whole site (`navigation-indicator.tsx`) marks the pressed link at once, and after 300 ms a sign hangs from the top edge. It ends with the new address, or after 20 seconds.
- **Alternatives:** `useLinkStatus` of Next.js needs a component inside every link, and there are hundreds. Preloading every page costs people on 3G data they did not ask for.

### D17. "We could not ask" is not "no"
- **Problem:** without a connection, or when the API was busy, pages said that someone was signed out, had no tickets or had no invitation.
- **Decision:** only a refusal by the API counts as an answer (`isRefusal`: 400 to 499, without 429). Everything else says what did not load, offers "Try again", and tries by itself once the
  connection is back. The API answers 503 and not 500 when a report takes too long or too many are running, so that the page can say it is busy.

### D18. Every operation says what became of it
- **Problem:** most operations ended without a word, or with one line far from the button. After a lost connection some said "failed" although the change had been made.
- **Decision:** `useAction` and `ConfirmButton` take the words with the action (`ActionMessages`: `success`, `failure`, `unknownOutcome`), and `announce-result.ts` decides which of them is true. Three answers and not two: a refusal of
  the API means "not done", no answer means "we could not tell", and then the words say whether a second press is safe.
- **One owner of the words:** `helpers/<module>-messages.ts` of each module. They are plain functions, so unit tests read them, and a page cannot make up its own.
- **A lost answer is not a no.** Tickets whose answer got lost may be held already, and then they turn up as taken. So they stay picked, nobody is told that somebody else took them, and the page asks which
  tickets are theirs. The box office asks again with the same key until it has a real answer, also when a gateway answered in place of the API or the first request is still running. And whoever has had
  the payment window open before is never told that nothing was charged, because the money may be on its way.
- **The slip repeats, it never tells alone:** it goes by itself, so the page says the same thing where the button is. A failed one leaves a stub, because those who looked away need it most.
- **The pressed button turns until it is over,** which means until the next page is there when the action leads to one (`navigate` in `useAction`). Before, it answered again as soon as the API had, and a second press made a second draft.
- **It survives a change of page** for ten seconds in the tab's own storage, because signing in or creating an event leads elsewhere. Only its words and its
  drawing are kept, never something to press.
- **Alternatives:** a library (Sonner and others) brings its own look, its own timing and no third answer. Kataar's needs one component and one list.

### D19. Undo is a second operation, not a delay
- **Decision:** the change is made at once, and Undo makes the opposite one. Offered only where the API can put back exactly what was there.
- **Alternative:** hold the request back until the slip has gone. It feels the same, but whoever closes the tab in these seconds was told of a change that never happens.
- **Cost:** what takes something from others at once (refund, key, member) keeps its question before, because no second operation can bring back what happened between.

### D20. The drawing says how it feels, the words say what happened
- **Decision:** one family of ticket stubs with faces, in the theme's own colours (`moods.tsx`). The operation names its mood, and never the colour alone carries meaning. No green: the theme has none.

### D21. Lists, calendars, menus and explanations stand on React Aria, in our own look
- **Decision:** React Aria Components does the keyboard, the roles, the focus and what a screen reader hears. The look, the words and the place on the page are ours. The owner asked for it, after our own versions
  worked but had to follow every rule of accessibility by hand. There are about 180 lines fewer of ours.
- **Where:** `common/components/aria/` is the only folder that may import the library, and `controls.tsx` is the only door to it. Lint checks both. A page imports `Select` from `controls` and cannot tell what is behind it.
- **It comes after the page.** The library weighs about as much as half a page. `controls.tsx` loads it with `next/dynamic`, and the server still draws the controls. In compressed JavaScript that a page asks for itself,
  Explore went from 200 to 194 kB and sign-in from 200 to 186 kB. After it come 103 kB on Explore and 73 kB on sign-in, once.
- **A sheet hides the page.** While something is open, the page behind it is `inert`: neither a finger, nor the keyboard, nor a screen reader gets there. Our own sheets did not do that.
- **What stays ours:** the place. `drop-place.ts` moves the page when there is too little room under a control, where the library would turn the list over or cut it. On a phone the styles make it a sheet from below.
- **What stays the browser's:** questions and the seat sheet (`<dialog>`), switches, single choices and text fields. They have the right behaviour already. Slips, the names of drawn buttons and the seat map stay our own,
  because the library has nothing for the last and less than we need for the others.
- **Alternatives:** Radix and Headless UI have no calendar, so the hardest part would have stayed ours.
- **A press before the code is there counts (`early-press.ts`).** The server draws the button, and on a slow phone it takes seconds until it can do something. A few lines in the page itself remember the last press, and the
  button is pressed once when it is ready, if that was less than five seconds ago. Only buttons that open something ask for it. One that holds, pays or deletes does not: the person may think differently by then.
- **What the server drew stays until the code is there.** Before, an answer that came first made React replace the filters with blank boxes, and the keyboard lost its place. CI found both on its slow machine.
- **Cost:** text typed before the code is there is lost at login, on the organizers' page and in Explore's search. The library brings its few words in about 30 languages, 6 to 10 kB, which we do not
  strip. `UNSAFE_PortalProvider`, which puts popups into the organizer's colours, may change with a new version.

### D22. Storybook shows the parts, and is not part of the site
- **Decision:** a development tool with its stories beside the components. It is where one sees every icon, sound and state of a slip without breaking a connection.
- **Cost:** a development dependency that has to follow Next.js. The site's build does not know of it.

### D23. Our own icons, placed by the owner
- **Decision:** one set drawn from the stroke of the house line. The owner chose the drawing and the side for every place in Storybook; that page is gone now that the site shows the choice.
- **Alternative:** a public icon library. Quicker, and it looks like every other site.
- **Cost:** on a phone the header of a store has no room for icons beside its name, so there they are left out.

### D24. Sounds are made in the browser, and belong to the device
- **Decision:** soft keys, barely there, on every raised button, and a ticket that two hands tear off. Only "your turn" is louder, because somebody waits for it. The owner chose them in Storybook from nine characters that were measured to be equally loud, after wood and steel turned out
  too hard for daily use. `constants/sounds.ts` lists the parts of each sound, `helpers/sound.ts` plays them. One listener answers raised buttons. A result has its sound in the same place as its words
  (`<module>-messages.ts`), so a refund cannot get one by accident.
- **Start:** on with a mouse, off on a phone. On Android web sound follows the media volume, so a phone on silent could click in a theatre.
- **Alternative:** recorded files. They have to be loaded before the first press, and sound the same each time.
- **Cost:** opening the sound output can stop a page for a third of a second, so it is opened after the first press, and that one may be silent.

### D25. The browser finds what is wrong with a field, and we say it
- **Decision:** forms keep `required`, `type="email"` and the like. The shared field catches the browser's `invalid` event, puts our words under the field (`helpers/field-problem.ts`) and the keyboard on the first one.
- **Alternative:** our own box with an arrow beside the field. It covers the next field, and only one can be open at a time.
- **Cost:** what is not a `Field` or a `TextArea` still gets the browser's box. There is none today. A server's refusal stays with the page's own `error`.

### D26. How many tickets one person may have is counted, not stored
- **Problem:** one order is limited, orders are not. One account could buy a hall, ten tickets at a time.
- **Decision:** a number per event. Each hold of a buyer counts what they have bought at this event and not given back. Nothing new is written, so a refund gives the allowance back by itself, and no counter can drift.
- **Counted twice, in one transaction.** After the hold is in, for the reason in D11: from then on the one-hold-per-buyer index keeps the buyer's other requests out. Counted only before it, two requests at once both pass, which a test shows.
  And before a seat is locked, or an account that is refused could keep seats from others just by asking on. The second count costs one lookup in an index.
- **Said before the wait.** Whoever has the most is told so when they want to join the waiting room, not after 40 minutes in it. Before sales open the first time nobody can have bought, so the crowd at that opening does not reach the database for this.
- **The codes:** `hold.person_limit` with `max` and `left`, and `hold.admission_used` for a second purchase in one turn (D11). A limit outside 1 to 50, or below what one order may have, is `event.invalid_person_limit`.
- **On in the organizer's form, at 10. Off in the API** when it is left out, so programs that use it today change nothing. Sales at the box office and with an API key have no buyer and do not count.
- **Alternative:** a table with a count per person. One more row to lock on every hold, and one more thing to put right after a refund.
- **Cost:** it counts accounts, not people. It makes a second account necessary, and the check (D31) makes that one cost something.
- **The lookup** needs event and buyer in one index. With the event alone Postgres could read every hold of the sale, 200,000 of them in 15 ms on each hold, so `holds_event_buyer_idx` takes the place of `holds_event_idx`.

### D27. Ten holds in a row without paying are enough
- **Problem:** one account can keep seats off sale for ever, for free: hold, let the time run out, hold again.
- **Decision:** after ten holds that were not paid the next one is refused (`hold.too_many_unpaid`). Holds count for as long as twenty of them take, and at least an hour: 2 hours 40 minutes when one lasts eight minutes.
  Letting go counts like running out, or a program would let go one second earlier.
- **Why it goes by the time a hold lasts:** "ten in an hour" was the first version, and only seven holds of eight minutes fit into an hour, so it never refused anybody. Two reviews found it; the test had used holds of one minute.
- **Counted per event and account,** in the same question as D26.
- **Cost:** somebody who changes their mind ten times has to wait. One account can still keep an order of seats off sale for half of the time, and two that take turns for all of it. The check (D31) is what makes accounts cost something.

### D28. Speed rules: a key, an address, an account
| Who | How much | Where it is counted |
|---|---|---|
| An address. IPv6 by its first 64 bits, which is one connection | `RATE_LIMIT_PER_MINUTE`, 1,200 | Valkey, before anything else |
| An API key | The same number once more | Valkey, after the key was found and before its request does anything |
| An account at the gate, for places and admissions together | 10 in 10 seconds | In the gate's own memory |

- **Why the key too:** a customer's servers have many addresses, and one address may be an office. Each rule stops what the other cannot see.
- **When Valkey is not there** both rules of the API let everyone through at once. They used to wait for it first, 13 to 15 seconds for each request.
- **The gate counts in memory,** because a count in Valkey would cost as much as the question it saves. The room's public state is not limited: it is one answer for everybody.
- **The page takes it calmly:** it waits 10 seconds and asks again by itself, and a place in the queue is never lost over it.
- **Cost:** a fixed window lets twice as much through around its end, N gates allow N times as much, and an organization with many keys has the allowance as many times.

### D29. What cannot be read is not a no
- **Problem:** an answer of Razorpay or Stripe that we could not read counted as a refusal. A refund was then marked "failed" though the money may have moved. An audit found it, and a test showed it.
- **Decision:** a refusal is an answer about what we asked for: 400, 402, 404 or 422, in the provider's own words. Everything else is asked again under the same name, which never refunds twice: a key that was changed, a limit, a server
  in between, a redirect, an answer nobody can read. Payouts follow the same rule.
- **At the same time** the calls to both went from `fetch` to axios, chosen by the owner (`phase-2.md`, D13), and redirects are no longer followed: one would have carried the payment and our key somewhere else.
  For the same reason axios may not take the proxy it finds in the environment.
- **Mail** gives up after 10 seconds on a server that cannot be reached or does not greet, because emails go out one after another. Once the server has the mail we wait as long as it takes: whoever gives up then sends the same mail again.
- **Cost:** with a wrong key a refund stays "on its way" and is tried again, instead of failing at once. That is what we want when the key is put right, and the log says why.

### D30. Only our code sends a form
- **Decision:** the same few lines that remember a press also stop the browser from sending a form by itself.
- **Why:** on `/login`, Enter before the code was there made the browser load `/login?email=...&password=...`. The password was then in the history, in the log of every server on the way, and on the screen.
  One rule for the whole site also covers the next form somebody writes.
- **`method="post"` as well** on the two forms with a password, for a browser that runs no code of ours. On its own it would not be enough: it must not be forgotten once, and the browser would still leave the page and lose what was typed.
- **Cost:** without JavaScript no form works. That was so before.

### D31. The check comes before the queue, or before a hold without one
- **Problem:** the limits count accounts, and accounts are free. A thousand of them have a thousand places in the draw.
- **Decision:** before a buyer gets a pass for the queue, or holds tickets at an event without a queue, their browser solves Cloudflare's Turnstile. It is asked once for each event and counts for an hour. Whoever was in the queue is not asked again for the hold.
- **Why there:** it is the last moment before something scarce. For a hold it runs before Postgres is asked for anything about the event. At sign-in it would meet everybody who only looks at their tickets, and a bot could make its accounts weeks before the sale.
- **How it is asked:** the API refuses with `shield.check_required` and says where the browser gets the check. The page solves it and sends the same request again. Nothing about it is known before the page needs it, so a page that is open while it is switched on works too.
- **Not for the box office and API keys.** They have a person or a contract behind them, and limits of their own.
- **Alternative:** an own puzzle. Bots solve puzzles; what Cloudflare sees of a browser on millions of sites we cannot.
- **Cost:** a check can be bought for a fraction of a rupee. It makes many accounts cost money, it does not make them impossible. That is why the limits and the draw stand behind it.

### D32. Only when Cloudflare answers nobody, the door is open
- **Problem:** when Cloudflare does not answer, either every buyer is refused or every bot is let in.
- **Decision:** buyers are let in, and the report says how many. The queue and the limits still hold, and a sale that ends for everybody is worse than one with some bots in it.
- **What counts as trouble:** no answer within 2 seconds, an error of their server, an answer nobody can read, one about our own key, or 429, which says that they take no more questions from us. Everything else is a no, also codes we do not know and a page from a firewall: they are about what the browser sent, and a bot would look for the words that let it in. What a firewall refused is in our log, since it could be all of our questions.
- **One question that goes wrong opens nothing.** The buyer is told to try again. Two things must be true before buyers go on without: questions of this process have gone wrong for ten seconds, with no yes or no from Cloudflare in between, and a question about a made-up check of our own gets no answer either. Otherwise a bot could look for a check that makes only its own question fail, and send two of them ten seconds apart. While Cloudflare is silent a buyer therefore waits up to four seconds instead of two. (Since 2026-12-26. Before, the ten seconds were counted from the last answer, so on a quiet or new process one failure was enough.)
- **100 questions at once for each process,** and whoever comes on top is told to try again before their check is used up. A flood of made-up checks would otherwise keep us so busy that answers come too late, and our own trouble would look like Cloudflare's.
- **Ten requests in a minute for one account,** or a script could use up what Cloudflare is willing to answer us, and fill our memory with counts of made-up events. A person needs two.
- **When Valkey is not there** nobody is known to have solved it, so everyone is asked each time. The request does not wait for Valkey. The ten requests are not counted then, and one solved check serves several accounts until Cloudflare notices (D33). Refusing everybody would end the sale.
- **When the script does not load** in the browser there is no way around it: the page cannot prove that Cloudflare is to blame, and "it did not load" is what a bot would say. If they are down for long, taking the keys out of the settings switches the check off.

### D33. One solved check is one account
- **Problem:** Cloudflare says that a check works once, but notices a second use only after some seconds. In that time one solved check would open the door for a hundred accounts.
- **Decision:** before Cloudflare is asked, the check is marked as used in Valkey, in one step that only one request can win.
- **Kept as a hash,** so nobody who reads Valkey finds one that still works.

### D34. The check is unseen until it wants something
- **Decision:** it runs in a dialog that is on the page but not shown. Only when Cloudflare wants something of this person the dialog opens, above the seats too, with one way out: "Not now".
- **Why a dialog from the start:** moving Cloudflare's frame into one later loads it again, and it would begin anew.
- **What can go wrong is said as three things:** it did not work (try again), it could not load (an ad blocker, most likely), they left it. The seats stay picked each time.
- **20 seconds** for the script and an unseen check together. A person who is asked something may take their time.

### D35. The fairness report counts, and names nobody
- **Decision:** `GET /v1/events/:id/fairness`, for the whole team and for API keys: how many buyers have 1 ticket, 2 tickets and so on, how many people came to the check and got through, and how long people of the draw waited. On the event's page it is "Who got tickets".
- **"Did not get through", not "bots blocked".** Somebody who closes the page counts too, and we cannot tell them apart. `PLAN.md` said "bots blocked"; a number we cannot stand behind is worth nothing to an organizer who shows it to the press.
- **People are counted without keeping them.** A HyperLogLog knows how many different buyers there were, to about one in a hundred, and not which.
- **Waits are written by the gate,** in the same step that lets somebody in, and only for people of the draw: whoever came later has not waited since the opening.
- **Asked once a minute** by the page, over the connections kept for reports: it reads every sale of the event.

### D36. The buyer pays a booking fee, and sees the full price from the start
- **Asked for by the owner on 2026-12-25:** 3% of each ticket with 18% GST on it, on top of the organizer's price. The organizer's own fee stays (Phase 2, D3).
- **Rounded once for each ticket,** half up, with the GST in it: ₹399 costs ₹14.12 more, ₹2,500 costs ₹88.50 more. So the prices on the event's page always add up to what is charged. A free ticket stays free.
- **No price without it.** Every price a buyer gets from the API, on Explore, in a store and on the event's page, is already the full one, and the fee is named as a part of it. No screen has to add it up, so none can
  forget it. Only a hold has the two apart, because the checkout names both. "Up to ₹500" means ₹500 with the fee. Adding a fee at the last step is called drip pricing, and India's rules on dark patterns (2023) forbid it.
- **Cards show it too,** those of a series, of a shelf and of the organizer's own preview, and so does the mail about a stopped sale. The lowest and highest price that a list offers to choose from are full prices as well.
- **The organizer's numbers do not change.** A hold's `total_minor`, a booking, an order, a webhook and every report are at their own price. The fee stands beside it in `holds.booking_fee_minor`, and
  `checkouts.amount_minor` is both together: what the payment company is asked for.
- **An entry and accounts of its own in the ledger,** so sales, refunds, fee and GST still add up to the organizer's share, and payouts did not have to learn about it.
- **The fee of a payment is what it was over the price,** not today's rate. A hold from before this change, or one placed while an old version still runs, is paid without a fee, and refunding it gives back exactly what was paid.
- **A refund gives the fee back too.** The buyer gets all they paid, and Kataar bears what the payment company keeps. The other way round, a cancelled show would cost its buyers money. The owner has not decided this yet.
- **The rate is in the code** (`packages/shared/src/helpers/booking-fee.ts`), not a setting: API and pages have to agree on it, and a change of price deserves a review.
- **What the box office sells has no booking fee,** because no payment went through Kataar. The API says so in `bookingFeeMinor` of a hold.

## 5. How it is proven

| Claim | Test |
|---|---|
| Every number gets one position, and all positions are used | Property test over random sizes and seeds (`packages/shared`) |
| The first to arrive have no advantage, and those who come together are separated | Unit tests: the average position over many seeds, and neighbours after the draw |
| One account, one place, also when asked 50 times at once | Integration test on real Valkey (`apps/gate/test/gate.test.ts`) |
| Several gates draw once and call each number once | Same file |
| No hold without an admission, or with someone else's, an old one or one for another event | Integration test on the API (`apps/api/test/waiting-room.e2e.test.ts`) |
| One admission buys once, and another spelling of the event id opens no second queue | Same file |
| Too slow an API lets fewer people in, a dead one nobody | Unit test on the rule, integration tests on both sides of Valkey |
| Where a buyer stands, for every answer of the gate | Unit tests on `roomStep` (`apps/web/src/modules/event/helpers`) |
| A buyer waits, is called, buys, and has had their turn | Browser test, phone and desktop (`apps/web/e2e/buy-tickets.spec.ts`) |
| An organizer sets, moves and brings forward the opening | Browser test (`apps/web/e2e/organizer.spec.ts`), rules and refusals in `apps/api/test/catalog.e2e.test.ts` |
| Once bought, a buyer gets a new place, and a late payment does not end their next turn | Integration tests on both sides of Valkey |
| An opening that is moved reaches the gate even if telling it fails or an old report comes late, and undoes a draw that came too early | Same |
| A turn from before the opening buys nothing, also when the opening was put off after the draw and one gate has not heard of it | Integration tests on both sides of Valkey |
| Another store's address cannot stop an event's queue | `apps/api/test/waiting-room.e2e.test.ts` |
| Those who wait are not connected to the API, a turn starts when the buyer looks and survives a reload, whatever the device's clock says | Browser test of the queue |
| A crowd that hears that sales have closed sends no request to the web server or the API, and signing out leaves nothing behind | Browser test (`buy-tickets.spec.ts`) |
| The loader is the only one on the screen and stands in the middle, all blank parts glow in step, and nothing moves with reduced motion | Browser test, phone and desktop (`apps/web/e2e/loading.spec.ts`) |
| Without a connection nobody is told that they are signed out or have no tickets, and each page can be tried again | Browser tests (`states.spec.ts`, `organizer-states.spec.ts`) |
| A pressed link answers until the next page is there | `states.spec.ts` |
| Refused, no answer and done each say something else, and a repaired failure takes its old slip away | Unit tests (`announce-result.spec.ts`, `toast.spec.ts`), and `<module>-messages.spec.ts` of each module |
| A hold, a sale, a payment or free tickets whose answer got lost are neither called taken nor held twice, and nobody is told that nothing was charged who may have paid | Browser tests (`buy-tickets.spec.ts`, `organizer-tools.spec.ts`, `states.spec.ts`) |
| A slip stops its time under the mouse and goes by itself, a failed one leaves a stub that gives its words back | Browser test, phone and desktop (`apps/web/e2e/toasts.spec.ts`) |
| Copying says so on the button without moving it, and works without a clipboard | `apps/web/e2e/copy.spec.ts` |
| Lists open from below on a phone and at their field on a wide screen, and the page moves up when there is too little room | `apps/web/e2e/lists.spec.ts`, unit tests of `drop-place.ts` |
| A press on a list or "Pick seats" before its code is there is done once, and the filters keep their choice and the keyboard's place | Unit test (`early-press.spec.ts`), browser tests with the code held back, phone and desktop (`lists.spec.ts`, `states.spec.ts`) |
| What is typed into a form before its code is there goes nowhere, and a password stays out of the address without any code of ours too | `states.spec.ts`, phone and desktop: login, signup, sign-in, new password |
| The pressed button is busy until the next page is there, so a venue and a draft are saved once | `apps/web/e2e/organizer.spec.ts` |
| While a list is open the page behind it cannot be reached, and the keyboard goes back to its control | `apps/web/e2e/lists.spec.ts`, `explore.spec.ts` |
| Names of drawn buttons reach mouse and keyboard, explanations also a finger | `apps/web/e2e/explanations.spec.ts` |
| A wrong field says it in our words under itself, never in the browser's box, and the button below does not move | Unit test (`field-problem.spec.ts`), browser test, phone and desktop (`apps/web/e2e/fields.spec.ts`) |
| Sounds follow their switch, which the device remembers, and stay away from a hidden tab, an entry code and a payment window | Unit tests (`sound.spec.ts`), browser test, phone and desktop (`apps/web/e2e/sounds.spec.ts`) |
| Whoever is signed out at the checkout can sign in and pay for the same tickets | `apps/web/e2e/states.spec.ts` |
| Nobody gets more tickets than one person may have, whatever they buy, let go or give back, also with two requests at once | Property test (`apps/api/test/inventory.property.test.ts`) and `apps/api/test/buyer-limits.e2e.test.ts` |
| Box office and API sales are not limited, and a refund gives the allowance back | `buyer-limits.e2e.test.ts` |
| Whoever has the most is told before the wait, and led to their tickets | `waiting-room.e2e.test.ts`, browser test, phone and desktop (`apps/web/e2e/buy-tickets.spec.ts`) |
| The eleventh unpaid hold is refused, for as long again as the ten took, whether a hold lasts eight minutes or thirty | `buyer-limits.e2e.test.ts` |
| Each key and each address has its own allowance, and without Valkey nobody waits | `apps/api/test/http-protections.e2e.test.ts` |
| An account that asks the gate too often waits, and nobody else does | `apps/gate/test/gate.test.ts` |
| A refund whose answer is lost is asked for again, also when the key was changed in between, and the money moves once | `apps/api/test/checkout.e2e.test.ts` |
| No error of a payment company carries our keys, a silent one is given up on, and neither a redirect nor a proxy from the environment is followed | `apps/api/test/payment-providers.test.ts` |
| A mail server that does not greet is given up on, one that has our mail is waited for | Unit test (`mail.service.spec.ts`) |
| No hold and no pass without a solved check, and the same request goes through with one | `apps/api/test/shield.e2e.test.ts` |
| One solved check opens the door for one account, also when 20 send it at once and Cloudflare notices nothing | Unit test (`apps/api/src/modules/shield/services/__test__/bot-check.spec.ts`) |
| Ten seconds without an answer for anybody let buyers in, and they are counted; one question that goes wrong does not, nor does a flood | Same file |
| **The attack:** 15 bot accounts without a check, with a made-up one or with a shared one, ten requests each at once, get one account's tickets together; 3 that solve one each get no more than the limit; 5 people get theirs | `apps/api/test/shield.e2e.test.ts` |
| Everyone of the draw is counted once in the waits, and nobody who came later | `apps/gate/test/gate.test.ts` |
| The dialog opens above the seats, can be left, and a check that fails or is blocked is said | Browser test, phone and desktop (`apps/web/e2e/buy-tickets.spec.ts`) |
| An organizer sees who got tickets, and another organization does not | `apps/web/e2e/organizer.spec.ts`, `shield.e2e.test.ts` |
| The fee is rounded once for each ticket, and the highest price within a limit is the highest that fits with its fee | Example and property tests (`packages/shared/src/helpers/__test__/booking-fee.spec.ts`) |
| Its ledger entry balances for any amount, and a reversal undoes it exactly | Property tests (`apps/api/src/modules/ledger/domain/__test__/postings.spec.ts`) |
| The buyer is charged price and fee, the organizer's share and reports do not move, and a refund gives back both | `apps/api/test/checkout.e2e.test.ts`, `apps/api/test/sales.e2e.test.ts` |
| A buyer sees the same full price on the event's page and at the checkout, and what the fee is | Browser test, phone and desktop (`apps/web/e2e/buy-tickets.spec.ts`) |
| An organizer sees what buyers will pay while typing a price, and what a refund sends back | Browser test (`apps/web/e2e/organizer.spec.ts`) |
| 1M people in one queue with a flat load on the API | Not yet: `load/`, on a quiet laptop, part 4 |

## 6. What `PLAN.md` said before

| Plan until 2026-12-23 | Here | Why |
|---|---|---|
| Cloudflare Workers | A Node service | Chosen by the owner |
| Position over a live connection | One public answer, asked for every few seconds | D2 |
| Sorted sets in Valkey | Two counters and a computed shuffle | D3 |
| Ed25519 admission tokens | HMAC with one secret | D4 |
| Bound to passkey and device | Bound to the signed-in account | Buyers may also sign in with a mailed code. The limit per person counts accounts, and the check makes each one cost something |
| "Bots blocked" in the fairness report | How many did not get through the check | D35 |

## 7. Known limits

- **Buyers get no GST invoice for the booking fee yet,** only a line in their mail. A tax adviser has to say what it must contain, and a lawyer whether the way prices are shown is enough.
- **An API from before the booking fee and this one must not handle the same sale,** neither while it is rolled out nor after going back. The old one knows one amount: it would count the fee as the organizer's sale, take it from the
  organizer in a refund, or ask Razorpay again for a different amount than ours, and then nobody gets the ticket. Nothing is live yet. If there are real sales by then: first a release with `BOOKING_FEE_BPS = 0`, then one with 300.
- Prices with the fee in them are rarely round: ₹399 is shown as ₹413.12. The event form shows what buyers will pay while a price is typed, so an organizer can choose one that ends well.
- Half a minute spreads the questions of a crowd of some thousands. For hundreds of thousands the event's answer has to come from a CDN too.
- The clocks of two gates may be 5 s apart at most, so an opening that is moved by less than that does not undo the draw.
- A refund that was refused is tried again for all refunds of an order at once, and the page does not know why the provider refused it.
- Changing the bank account pauses payouts for 24 hours before the provider is asked, so a refused change pauses them too. The page says so.
- Slips, names, explanations and sounds were not tried with a screen reader, in Safari or on a real phone. Whether a phone on silent really plays the sounds was not tried either.
- In production Valkey needs a limit for its memory that refuses to write instead of throwing keys away, and an alarm long before it. Neither is written down yet (Phase 8).
- **The check is off until there are real keys,** and the API says so when it starts in production. They need the owner's Cloudflare account, their yes to sending data of buyers' browsers to Cloudflare, and a privacy notice that says so. In Cloudflare the site key must be limited to our own domain, or a check could be solved on any page.
- The check was only tried against our stand-in, which does what Cloudflare's documents say. The first thing to do with real keys is one purchase on a phone and one on a computer.
- A check can be bought, so one person can still have several accounts. The queue is fair between accounts that each cost something, not between people.
- Whoever comes to the opening of the queue solves the check then. For a million people that is a million questions to Cloudflare within minutes. Part 4 has to measure it with the stand-in, and their limit has to be asked for before a sale of that size.
- If Valkey loses its data, the queue starts again and everyone joins anew. It needs saving to disk and a replica in production.
- Nobody is told outside the page that it is their turn. A phone may put a hidden tab to sleep, and then the turn waits, but tickets keep selling. A push message or mail needs its own decision.
- Someone far back is not told how small their chance is. The page says how many are ahead, not how many places are left.
- Every pass still costs one small Postgres query, for the store's name in the address, and a second one once sales are open at an event with a limit for each person. The crowd that joins at the opening is what part 4 has to measure.
- An organization's open rooms are reported one after the other. With hundreds open at the same time, its own queues slow down; others do not.
- With few holds in two seconds, one slow one counts as slow for all of them, and that queue takes some seconds to get its speed back. Part 4 tunes the numbers.
- The organizer's sales figures join orders and ledger lines. Right after a burst of orders Postgres still plans with old statistics, and a
  bad plan took seconds with only 400 orders in the demo. Part 4 keeps the organizer's page open while the crowd buys.
- The gate writes no traces yet, and does not limit requests by address. What it answers without a signed note comes from memory and is
  meant for a CDN. A request it refuses for its speed still costs the check of its note, a small part of a millisecond.
- The gate keeps the ids of the accounts that asked in the last seconds in its memory, to count them, and forgets them with the next one. They are written nowhere.
- There are no refunds for a part of an order. If they come, the count of D26 has to know them: it takes the whole order.
- We know the seed before opening. The published hash shows that it did not change, not that nobody of ours looked at it.
- On Explore the row with a buyer's next ticket comes after the events, and pushes them down by 76 px (138 px on a phone). Whether there is one is only known once the API has answered.
