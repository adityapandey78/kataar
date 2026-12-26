# The buyer's pages

This chapter is about the buyer's way through the browser: finding an event, choosing on the seat map, waiting for a turn, signing in, paying, and showing the ticket at the door.
Asha needs these pages to buy. Every other chapter about selling needs them too, because here a slow network, a wrong clock or a lost answer meets a real person.
The code is in `apps/web/src/modules`, in the folders `explore`, `event`, `checkout`, `tickets` and `auth`. What each file does is in [the file map](../files/web-buyers.md).

A few words first:

- **Canvas:** an empty picture in a web page that a program paints by itself. The browser does not know what is on it.
- **WebGL:** the browser's way to let the graphics card do the painting. **PixiJS** is a library that makes WebGL easy to use.
- **Frame:** one picture of a moving scene. 60 frames in a second look smooth.
- **Hook:** in React, a function that gives a part of the page its data and its memory. Its name begins with `use`.
- **Passkey:** a key that the phone keeps. It opens with a face, a finger or the screen lock, and replaces the code by email.

## What people see

1. Asha opens Explore and presses the parts of the title until it says "Theatre in Pune, this weekend". She opens a play at Rang Bhavan.
2. She sees the whole hall. The colour of a seat is its price. She taps a block, the map goes closer, and she taps seat B12. It turns pink.
3. She has not signed in yet. She presses "Hold 1 ticket", types her email, and gets a code of eight digits. After the code she is back at the map, and B12 is still picked.
4. The seat is held, and the checkout page shows a clock and "Pay ₹517.70". She pays in Razorpay's window.
5. The page says that it waits for the payment, and a moment later it shows her ticket.
6. At the door she opens the ticket. A square code changes every 30 seconds.

For a big show there is one step more, between 1 and 2: "You are number 48,210". She can put the phone away. The name of the tab changes to "Your turn" when she is called.

## The idea in one picture

```mermaid
flowchart LR
  explore["Explore"] --> event["Event page: map and list"]
  event --> room{"Waiting room?"}
  room -->|yes| wait["Wait for the turn"]
  wait --> pick["Pick B12"]
  room -->|no| pick
  pick --> hold["Hold tickets"]
  hold -->|"signed out"| signin["Sign in with a code"]
  signin -->|"B12 is still picked"| pick
  hold --> pay["Checkout"]
  pay --> ticket["Ticket with a changing code"]
  gate(["Gate"]) -.->|"how far is the queue?"| wait
  api(["API"]) -.->|"live seats"| pick
  api -.->|"sold? asked every 2 s"| pay
  rzp(["Razorpay's window"]) -.-> pay
```

**One rule holds for every page: the browser shows, the server decides.** The map may be a second old, the countdown may be off, and Razorpay's window may say "paid". A seat is only held, and a ticket only sold, when the API says so.

## How it works, step by step

### 1. Where a seat is: computed, and not stored

A stadium has 50,000 seats. We could store an x and a y for each. We store a few numbers for each **section** instead: the middle of its front row, how it is turned, and how much its rows bend. This is `Placement`, in `packages/shared/src/contracts/seat-map.ts`.
The API sends the placement and the rows ("row B has 30 seats"), and the browser works out the rest. One unit on the map is the width of one seat.

From `apps/web/src/common/helpers/seat-geometry.ts`:

```ts
export const pointInSection = (
  { x, y, rotation, curveRadius }: Placement,
  along: number,
  depth: number,
): Point & { rotation: number } => {
  const angle = curveRadius ? along / (curveRadius + depth) : 0;
  const side = curveRadius ? (curveRadius + depth) * Math.sin(angle) : along;
  const back = curveRadius ? (curveRadius + depth) * Math.cos(angle) - curveRadius : depth;
  const turn = radians(rotation);
  return {
    x: x + side * Math.cos(turn) - back * Math.sin(turn),
    y: y + side * Math.sin(turn) + back * Math.cos(turn),
    rotation: turn - angle,
  };
};
```

In words: "go `along` seats to the side and `depth` to the back, bend that around a circle if the section is curved, then turn everything and move it to its place in the hall".

### 2. Which seat is under the finger: the same formula backwards

Asha taps a point. Which of the 50,000 seats is it? The slow way is to compare the point with every seat. We run the formula backwards: from the point back to "how far along, how deep". Then the row and the seat are only a rounding. From the same file:

```ts
const findSeat = ({ placement, rows }: PlacedSection, point: Point): FoundSeat | null => {
  const { along, depth } = locateInSection(placement, point);
  const row = rows[Math.round(depth / ROW_PITCH)];
  if (!row) {
    return null;
  }
  const offset = Math.round(along + (row.seats - 1) / 2);
  const isInRow = offset >= 0 && offset < row.seats;
  return isInRow ? { index: row.firstIndex + offset, row: row.label, number: offset + 1 } : null;
};
```

`ROW_PITCH` is 1.2, the distance between two rows. The only loop goes over the sections, and it first asks whether the point is in the section's box. So a stadium with 72 sections needs at most 72 cheap checks, however many seats it has.

### 3. Painting: one container for each section

The painting is in `apps/web/src/modules/event/helpers/venue-map-scene.ts`. It knows nothing of React, fingers or the network. It gets a camera and the state of each seat.

- **A particle** is a small picture that PixiJS can paint by the thousand. Each seat is one.
- **Three pictures on one sheet:** free (white, coloured by the price), taken (a cross), yours (pink with a little chair). Because all seats use the same sheet, the graphics card paints a whole section in one go.
- **One `ParticleContainer` for each section.** To move the map we change two values of the whole world, its place and its size. No seat is touched.
- **When a seat changes,** only its section is sent to the graphics card again. From `updateBlock`, shortened:

```ts
      const state = stateOf(index);
      if (states[position] === state) {
        continue;
      }
      states[position] = state;
      // ...
      particle.texture = textures[state];
      particle.tint = state === SEAT_STATE.FREE ? colour : WHITE;
      hasChanged = true;
  // ...
  if (hasChanged) {
    container.update(); // sends this section alone to the graphics card again
  }
```

Sections outside the view are not painted. And while nothing changes, nothing is painted at all: `use-map-camera.ts` asks the browser for one frame when something has moved, and then stops. The camera is kept outside React, because it changes in every frame and only the canvas needs to know.

**How fast is it?** A stadium with 50,544 seats was dragged and zoomed for 6 seconds each, while about 6,000 seat changes arrived. It ran at 60 and 59.7 frames a second. The processor was slowed four times, but the graphics card was that of a fast laptop
([numbers](../../benchmarks/phase-3.md)).

### 4. Fingers, mouse and a small seat

On a phone the map stands in the middle of a long page. If the map took every touch, people would get stuck there. So there are rules, in `use-map-gestures.ts`:

| What the person does | What happens |
|---|---|
| One finger, whole hall in view | The page scrolls |
| One finger, closer | The map moves |
| Two fingers | The map moves and zooms, and stays under both fingers |
| Mouse wheel | The page scrolls. With Ctrl or Cmd, or a pinch on a trackpad, the map zooms |
| A tap (moved less than 6 pixels) | See below |

What a tap means depends on how close the map is. That is a plain function, `findMapTarget` in `apps/web/src/modules/event/helpers/map-target.ts`. If a seat is smaller than 18 pixels, nobody can hit the right one. Then a tap **goes closer** and picks nothing.
From 18 pixels on, a tap picks a free seat, or says why it cannot: "Balcony, row B, seat 12, taken".

### 5. The list is the complete way to buy, the map is an extra

A screen reader cannot read a canvas, and a keyboard cannot reach into it. So the map can do nothing that the list below it cannot do. The list shows each section with its price and what is left. A press opens a sheet with the seats as a grid of real elements, each with its name, in `seat-grid.tsx`: the arrow keys move, Page Up and Page Down jump ten rows, and "Find a free seat" goes to the next one.

This also solves the other problem: some browsers have no WebGL. PixiJS is only loaded when a venue has a map, with `await import(...)` in `use-venue-map-scene.ts`. If loading or starting fails, the map goes away and the list stays. The comment in the code says it: "No WebGL, most likely. The list below still sells every seat".
With more than 12 sections the list is folded under the map.

A phone may also take the graphics memory away from a tab in the background. The browser tells us when it is back, and the map is painted again.

### 6. Live seats arrive

[The live seat map](./07-live-seat-map.md) explains the server's side. In the browser, `apps/web/src/common/hooks/use-live-availability.ts` opens an `EventSource`:

- **`snapshot`** is the whole state, one bit for each seat. It replaces what was there.
- **`delta`** is what changed. It is worked into the last state.
- After a break the last picture stays, and "Updates live" becomes "Reconnecting". The browser connects again by itself. Only after an error answer it gives up, and then we open a new connection after 3 to 6 seconds.

**What if somebody takes B12 while Asha is still thinking?** `use-seat-selection.ts` compares her picks with every new state. B12 leaves her selection, and she reads "Seat B12 has been taken". The name matters: a second loss must not look like the first.

There is one trap. When Asha herself holds B12, it also turns up as taken. So this check is paused while her hold is on its way, and also when its answer was lost.

### 7. The page of the waiting room

The queue itself is in [the waiting room](./08-waiting-room.md). This is what the page does. All pieces come together in `use-room.ts`, and the rules are plain functions in `apps/web/src/modules/event/helpers/room.ts`.

**The browser keeps the place.** The signed note goes into `localStorage`, under `kataar:place:<event id>`, with the email it belongs to. A reload or a closed tab loses nothing. The fingerprint (hash) of the draw is kept with it. If the gate shows another fingerprint, the old queue is gone, and the page offers to join the new one.

**It asks again and again (this is called polling), with a pause that fits the moment,** `getPollDelay`:

| The queue is | Next question after |
|---|---|
| Not open yet | The time until the opening, but 1 to 30 seconds, plus up to 2 by chance |
| Moving | 4 to 6 seconds |
| Sold out, or closed | 10 to 15 seconds |
| Not answering | 2 to 4 seconds |

The chance spreads the crowd. Without it a hundred thousand pages would ask in the same moment. The answer is the same for everybody. Each browser works out its own position from its number and the seed of the draw, in `use-drawn-position.ts`.

**It asks for the admission only when somebody looks.** The 10 minutes of a turn begin when the admission is given. If Asha is reading something in another tab, they would run out unseen. From `apps/web/src/modules/event/hooks/use-room-entry.ts`:

```ts
    const enter = async () => {
      if (isEntering || document.visibilityState !== 'visible') {
        return;
      }
      // ...
        const admission = await enterRoom(eventId, calledPlace);
        // ...
    };
    const enterWhenVisible = () => void enter();
    enterWhenVisible();
    document.addEventListener('visibilitychange', enterWhenVisible);
```

Until then the tab is called "Your turn: ..." and a bell rings. The admission is only in memory. After a reload the page asks again and gets the same one.

**People who wait ask the API nothing.** They see the map and the prices, but not which seats are free. The live connection starts with the turn. Otherwise the crowd that we keep away from the API would be there after all.

### 8. Choose first, sign in at "Hold tickets"

Everybody can pick seats once they are on sale. Only the hold needs an account. (In a waiting room it is the other way round: to join it, one has to be signed in.)

When somebody who is signed out presses "Hold tickets", `use-hold-tickets.ts` saves the picks and leads to the sign-in page. The picks go into `sessionStorage`, which belongs to this one tab. They are good for 15 minutes and are read once (`apps/web/src/common/helpers/after-sign-in.ts`). They are not in the address, because people share addresses. When Asha is back, the page compares her picks with the live seats, and names what others took meanwhile. The bar has warned her before: "What you picked stays picked, but others can still take it."

**Signing in** has two ways:

- **A code by email.** Eight digits, sent off by itself when the last one is typed. It is one real input under eight drawn boxes, so pasting and the phone's "code from mail" both work. The first sign-in creates the account. There is no password.
- **A passkey.** Offered on "My tickets" once somebody is signed in, and only where the browser knows passkeys. The code by email always keeps working, because a lost phone must not mean lost tickets.

After signing in, the page moves on only when the session has really loaded. It goes only to addresses of our own site, so a link cannot send people to a site that looks like ours (`pathWithin` in `apps/web/src/common/helpers/sign-in-path.ts`).

**The hold carries the price she saw** (`expectedTotalMinor`). If it costs more by now, nothing is held, and she is asked.

### 9. The countdown runs by the server's clock

A phone can be five minutes wrong. Then "4:59 left" would be a lie. So answers with a countdown bring the server's time, `now`. From `apps/web/src/common/hooks/use-server-time.ts`:

```ts
/** How far this device's clock is behind the server's, from a `now` in an answer that just arrived. */
export const clockOffset = (serverNow: string) => Date.parse(serverNow) - Date.now();
```

The page adds this difference to its own clock. In the waiting room many answers come, and each is a little old when it arrives. The quickest one is the most right, and that is the one with the **largest** difference. So `useServerClock` keeps the largest, and the clock never jumps back.

### 10. Checkout, and answers that get lost

[Checkout and payments](./04-checkout-and-payments.md) tells what the API does. The page, `apps/web/src/modules/checkout/hooks/use-checkout-order.ts`, does three things:

1. It asks the API to start the checkout, and gets an order number of Razorpay.
2. It loads Razorpay's script and opens the window. The script is loaded only now, so nobody else pays for it.
3. It asks the API what became of it: every 2 seconds while a payment is open, else every 15.

The window gives three answers. **None is proof:**

| Razorpay's window | The page says |
|---|---|
| "Paid" | We wait for the confirmation. After 30 seconds: you can close this page |
| Closed | "No payment has reached us. If money left your account, wait here and do not pay again." |
| Did not open | "Nothing was charged", but only if no window was open before |

`getCheckoutState` in `apps/web/src/modules/checkout/helpers/checkout-state.ts` decides what to show. It looks at the API's answer first, and at the window last. "Paid" is kept in the tab, so the page still says "do not pay again" when Asha loads it again before the webhook has come (`apps/web/src/modules/checkout/helpers/paid-storage.ts`). A page that has expired still asks, because a late payment can arrive and is then refunded.

**A lost answer is not a "no".** If Asha presses "Hold" in a tunnel, the seat may be hers although the page heard nothing. So the code knows three results: it worked, it was refused, and **we could not tell** (`isOutcomeUnknown` in `apps/web/src/common/services/api.ts`). In the third case her seats stay picked, nobody tells her that somebody else took them, and the page asks which tickets she is holding.

### 11. The ticket with its changing code

`apps/web/src/modules/tickets/hooks/use-current-code.ts` gets the codes of the next five minutes at once, and asks again every minute, also in a hidden tab. So at least four minutes are always in hand when the signal goes. Each second it takes the first code that is not over yet, by the server's clock. The square is drawn as one SVG path in the page, so no picture has to be loaded.

If a refresh fails while a good code is on screen, the page says nothing. Nobody should worry at the door about an error that has no effect.

### 12. Explore: the address is the memory

`/explore/pune/comedy/this-weekend` is the city, the kind and the days. Everything finer stands behind the `?`. The page keeps no filters of its own: a press goes to another address, and the server draws the list for it (`use-explore-navigation.ts`). So Back works, a link can be shared, and search engines find "Comedy in Pune".

- **It answers at once.** What was pressed shows immediately (`useOptimistic` of React), and the events follow.
- **One page stands behind all addresses.** `apps/web/src/proxy.ts` reads the address and hands it on as a query. Other ways to write it, such as `?city=Bangalore`, are sent on to the one right address with a 308 ("moved for good").
- **The layout follows the list:** days for most, weekends for treks, months for festivals. A city with fewer than 8 events gets no search and no filters, so it does not look like an empty large city.
- How the search finds things is in [finding events](./11-finding-events.md).

## The data

The website has no database. This is what the browser keeps:

| What | Where | How long | Why there |
|---|---|---|---|
| Place in the queue, with the email and the draw's fingerprint | `localStorage`, `kataar:place:<event>` | Until the turn is over, or signing out | It must survive a closed tab |
| Admission to buy | Memory | Until a reload | It can be asked for again, and is the same |
| Picked seats, before signing in | `sessionStorage`, `kataar:picked` | 15 minutes, read once | Only this tab, and not in the address |
| "Razorpay said that it was paid" | `sessionStorage`, `kataar:paid:<hold>` | Until the tab is closed, or signing out | A page that is loaded again must not ask for the money twice |
| Filters of Explore | The address | For ever | To share and to go back |
| Entry codes | Memory | 5 minutes each time | They are worth nothing later |
| Who is signed in | A cookie that our code cannot read | See [accounts](./01-accounts-and-organizations.md) | A script on the page cannot steal it |

Signing out removes everything that begins with `kataar:` (`apps/web/src/common/helpers/personal-storage.ts`), so the next person at this computer finds nothing.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| The browser has no WebGL, or PixiJS does not load | The map goes away, the list sells everything | `apps/web/src/modules/event/hooks/use-venue-map-scene.ts` |
| Somebody takes a picked seat | It leaves the selection, and a message names it | `apps/web/src/modules/event/hooks/use-seat-selection.ts` |
| The live connection breaks | The last picture stays, the page says so, and it connects again | `apps/web/src/common/hooks/use-live-availability.ts` |
| The answer to "Hold" gets lost | The seats stay picked, and the page asks whether there is a hold | `apps/web/src/modules/event/helpers/hold-failure.ts` |
| The price went up while she was choosing | Nothing is held. The new total is shown, and she decides | `apps/web/src/modules/event/hooks/use-seen-price.ts` |
| The gate lost the whole queue | Another fingerprint, or three times "no such room": the place is dropped and she can join again | `apps/web/src/modules/event/helpers/room.ts` |
| Sales close while thousands wait | No page loads itself again. The event is asked for at a random moment within 30 seconds | `apps/web/src/modules/event/hooks/use-event.ts` |
| Razorpay's window is closed, but the money left | The page goes on asking, and never says "nothing was charged" | `apps/web/src/modules/checkout/helpers/checkout-messages.ts` |
| No signal at the door | The codes in hand go on for at least four minutes | `apps/web/src/modules/tickets/hooks/use-current-code.ts` |
| The phone's clock is wrong | All countdowns and codes use the server's clock | `apps/web/src/common/hooks/use-server-time.ts` |

The browser tests `apps/web/e2e/venue-map.spec.ts` and `apps/web/e2e/buy-tickets.spec.ts` try most of these in Chrome, for example "without WebGL the list still sells".

## Why this way, and not the popular other way

The reasons are in `docs/decisions/phase-3.md` (D16 to D29), `docs/decisions/phase-5.md` (D12 to D18), `docs/decisions/phase-5.5.md` (D14, D17) and `docs/decisions/phase-6.5.md` (B13).

| Other way | What is good about it | Why not here | When we would |
|---|---|---|---|
| **SVG or HTML for each seat** | Easy to build, and each seat can be styled and clicked | 50,000 elements are too many for a browser to move | For halls with a few hundred seats |
| **Plain canvas, without WebGL** | No library to load | Every seat is painted again in every frame | For small maps. PixiJS costs about 85 KB, by D25 |
| **One container for the whole venue** | Less code | One sold seat would send 50,000 to the graphics card again | Never for a stadium |
| **Store a position for each seat** | Any shape is possible, also gaps | A large download that repeats one formula. And finding a seat would need a search | When a hall has rows that our formula cannot describe |
| **A map only,** as many ticket sites have | One thing to build | People with a screen reader or a keyboard could not buy, and nobody without WebGL | Never |
| **The website's server asks the API** for the browser | One address, no rules for other origins | One more part that must grow with the crowd, and can fail | If the API had to be hidden |
| **Our server remembers the place** in the queue | It is there on every device at once | A question to Valkey for each visitor. Now only joining is one. The cost: on a second device Asha presses "Join" again, and gets the same place | If people often changed the device |
| **Sign in first** | Simpler: everybody has an account from the start | People leave there. This was our first version | Outside a waiting room it is still so: no turn without an account |
| **Filters in the page's memory** | Faster, no new address | A link would lose them, and so would Back | For filters that nobody shares |

## Limits today

- **Checked in Chrome only,** and never with a real crowd. Safari, a real screen reader and a real scanner at the door are still to be tried by hand (`docs/decisions/phase-3.md`).
- **The map** was not measured on a weak graphics card, and it cannot draw a row with a gap or an uneven bend.
- **Only this tab knows about "paid".** On another device, or if she loads the page while Razorpay's window is still open, Asha sees "Pay" until the webhook has come. A second payment would be refunded by the API.
- **Only Razorpay's window can be opened.** The API can use Stripe, the website cannot yet.
- **A stricter rule for scripts** (one that forbids `eval`) needs a special import of PixiJS first.

## Questions you may be asked

**How do you draw 50,000 seats in a browser?**
With WebGL, through PixiJS. All seats use three small pictures on one sheet, and each section is one container. Moving the map changes only the position and size of the whole. We measured 60 frames a second with 50,544 seats, with a slowed processor but a good graphics card.

**How do you know which seat was clicked?**
I do not search. The position of a seat comes from a formula with the section's place, turn and bend. I run that formula backwards for the point of the click and get the row and the seat by rounding. It costs the same for 50 seats and for 50,000.

**Is a canvas not bad for people who cannot see?**
Yes, alone it would be. So the map is only an extra. Below it is a list that can do everything, with a name for each seat, and by keyboard too. The same list helps when the browser has no WebGL. We have not yet tested it with a real screen reader, so I would do that before the first real sale.

**Razorpay's window says "paid". Why do you not show the ticket?**
Because the browser is in the buyer's hands, and anybody can call that function. Only the signed webhook to our API is proof. The page uses "paid" for one thing: it shows a waiting text and asks the API every two seconds.

**The connection breaks right after "Hold" was pressed. What does the page do?**
It does not know whether the seat is held, and it says so. It treats this as a third result, beside "yes" and "no". The seats stay picked, and the page asks the API for the buyer's holds. If there is one, it leads to paying. If it had said "failed", the buyer would try again and read that somebody else has the seat, when it was their own.

**Why does the admission wait until the tab is visible?**
A turn lasts 10 minutes and starts when the admission is given. People do not stare at a queue for an hour, they look at something else. So the page changes the tab's name and rings, and asks for the admission only when they look. The cost: some people are called and never look. So the gate keeps their room free for 30 seconds only, and then calls the next one.

**How do you stop a crowd of open pages from hurting your own servers?**
Each question has a random part in its pause, so pages do not ask together. People who wait talk only to the gate, whose answer is the same for all. And no page loads itself again when something changes. When a sale closes, the page asks for the event at a random moment within 30 seconds.

## Read the code in this order

1. `apps/web/src/common/helpers/seat-geometry.ts`: the formula for a seat, and the same backwards.
2. `apps/web/src/modules/event/helpers/venue-map-scene.ts`: how PixiJS paints a venue.
3. `apps/web/src/modules/event/helpers/map-target.ts`: what a tap means, as one plain function.
4. `apps/web/src/modules/event/pages/event-page.tsx`: how sales, picks, own tickets and the hold come together.
5. `apps/web/src/modules/event/hooks/use-room.ts`: the waiting room in the browser.
6. `apps/web/src/modules/event/helpers/hold-failure.ts`: every way in which a hold can fail.
7. `apps/web/src/modules/checkout/hooks/use-checkout-order.ts`: paying, asking and lost answers.
8. `apps/web/src/modules/tickets/hooks/use-current-code.ts`: the changing code.
9. `apps/web/src/modules/explore/helpers/address.ts`: how a list becomes an address, and back.
10. `apps/web/e2e/buy-tickets.spec.ts`: the whole way, tried in a real browser.
