# File map: the website for buyers

This map covers what a buyer sees in the browser: the event page with its seat map and waiting room, Explore, the checkout, the tickets, and signing in. Two parts are for organizers and are marked: the box office in `event`, and most pages of `auth`.

How it works and why is told in [the buyer's pages](../features/16-buyer-pages.md). The server's side is in [the live seat map](../features/07-live-seat-map.md), [the waiting room](../features/08-waiting-room.md), [checkout and payments](../features/04-checkout-and-payments.md), [tickets and batches](../features/06-tickets-and-batches.md) and [finding events](../features/11-finding-events.md).

**How to read it:** one table for each folder. Tests stand in `__test__` folders, and the pictures of single parts for Storybook in `*.stories.tsx`, beside the file they are about. They are not listed.

All five modules have the same folders. `pages` fetches and decides, `components` draws, `hooks` holds what changes over time, `helpers` are plain functions without React, `services` talks to the API, `constants` and `types` hold fixed words and shapes.

## Module `event`

The page of one event: facts, dates, seat map, list of sections, waiting room, and holding tickets. The box office of an organizer is here too, because it sells from the same map and list. Open `apps/web/src/modules/event/pages/event-page.tsx` first, and then `apps/web/src/modules/event/components/event-screen.tsx`.

### `apps/web/src/modules/event/`

| File | What it does |
|---|---|
| `event.css` | Styles of the date tickets and passes: one row to push on a phone, several rows on a wide screen |

### `apps/web/src/modules/event/components/`

| File | What it does |
|---|---|
| `about.tsx` | The organizer's text. "Read more" shows only when something is cut off |
| `batch-prices.tsx` | The prices of all batches, so that nobody finds out about the next price by paying it |
| `counter-places.tsx` | Box office: map, list and seats for the next person at the counter |
| `date-tickets.tsx` | The dates of a series as small tickets, with their times and passes |
| `event-frame.tsx` | Poster, way back to Explore and facts. Also used while the event loads |
| `event-header.tsx` | Name, dates, place, and the buttons to save and share |
| `event-prompts.tsx` | Two boxes: "you are holding tickets, pay first" and "you have tickets already" |
| `event-screen.tsx` | The whole event page, drawn from what it is given. It asks the API nothing |
| `event-verdict.tsx` | Large words when nothing can be bought: cancelled, over, stopped, closed or sold out |
| `event-videos.tsx` | The event's video, and greetings from performers |
| `fact.tsx` | One fact: a word and its value |
| `folded.tsx` | A part of the page that a press opens and closes |
| `good-to-know.tsx` | Age, languages, the way there, the gates and the organizer's terms |
| `map-overlays.tsx` | What lies over the map: the note at a seat, the zoom buttons, the colours with their prices |
| `notify-when-available.tsx` | The button "tell me if tickets come back" |
| `on-stage.tsx` | Performers with their pictures, and sponsors |
| `opening.tsx` | Countdown before sales open, for an event without a waiting room |
| `payment-form.tsx` | Box office: how was it paid, the buyer's name and email, sell or let go |
| `places-section.tsx` | Puts prices, map and list together, and says why somebody cannot choose now |
| `prompt.tsx` | The empty box for `event-prompts.tsx`. It stands in the page, so it never covers the map |
| `queue-picture.tsx` | Draws the queue as strokes that get fewer as it moves |
| `recent-sales.tsx` | Box office: the last five sales, to print or cancel |
| `report-event.tsx` | "Report this event": the button, the window around the form, and the thanks |
| `report-form.tsx` | The form in that window: a reason, words and an email |
| `seat-grid.tsx` | The seats of one section as a grid for keyboard and screen reader |
| `seat-sheet.tsx` | The window that opens over the page with the seats of one section |
| `section-list.tsx` | The list of all sections: the complete way to buy without the map |
| `section-row.tsx` | One section in it: price, what is left, and a button or a counter |
| `selection-bar.tsx` | What is picked, the total and "Hold tickets", at the edge of the screen |
| `seller.tsx` | Who sells: the store, and the organizer's legal details |
| `share-event.tsx` | The phone's own share window, or "copy link" where there is a mouse |
| `stepper.tsx` | Minus and plus for the number of standing places |
| `turn-time.tsx` | How much of the 10 minutes of a turn is left |
| `venue-map.tsx` | The place of the seat map in the page. Joins drawing, camera, fingers and presses |
| `visit-facts.tsx` | Facts of an outing or an exhibition: how hard, what to bring, when open |
| `waiting-moments.tsx` | Words, number and button for each step of the waiting room |
| `waiting-room.tsx` | Shows the right moment, and keeps the keyboard where it was |
| `waiting-stage.tsx` | The fixed frame of these moments, with large digits. Nothing below it moves |

### `apps/web/src/modules/event/constants/`

| File | What it does |
|---|---|
| `dates.ts` | The words on a date that cannot be bought: cancelled, sold out, closed |
| `page-state.ts` | The states of the page, such as on sale, sold out or cancelled |
| `seat-map.ts` | Sizes and times of the map: from which size a tap picks, how long it glides |
| `seats.ts` | The states of a seat, and what a press on the map can mean |
| `waiting-room.ts` | The steps of the waiting room, the gate's refusals, and the 30 seconds over which a crowd spreads |

### `apps/web/src/modules/event/helpers/`

| File | What it does |
|---|---|
| `batches.ts` | Which batch sells now, when the next price comes, and the words for a price that went up |
| `box-office.ts` | Counter prices without the booking fee, typed digits, and the words for a sale |
| `dates.ts` | Groups the dates of a series by day, and finds the same show time on another day |
| `event-messages.ts` | What the page says after holding, joining or changing the date, and why it failed |
| `event-screen-state.ts` | Decides from all facts which state the page shows, and whether one can choose |
| `good-to-know.ts` | Puts age, languages and gates into words |
| `hold-failure.ts` | What to do with each way in which a hold fails, also when no answer came |
| `map-drag.ts` | Moves the camera so that the map stays under one finger or two |
| `map-target.ts` | What is under this point of the map, and what a press there does |
| `own-tickets.ts` | Finds the buyer's hold and tickets for this event among all of theirs |
| `place-store.ts` | Keeps the place in the queue in the browser, for this account only |
| `places-left.ts` | How many places a section has left, or that nobody knows yet |
| `queue-strokes.ts` | How many strokes stand for so many people. At most 40 |
| `report.ts` | The reasons for a report in words, and what is sent |
| `room.ts` | The rules of the waiting room: which step, how long to wait before asking, how fast it moves |
| `search-engines.ts` | The summary and the data about the event for search engines |
| `seat-keys.ts` | Which seat an arrow key leads to, and where the next free one is |
| `selection.ts` | Picked seats and places: add, take away, limit, count, and the words when some are gone |
| `venue-map-scene.ts` | Draws the venue with PixiJS. Knows no React, no fingers and no data |

### `apps/web/src/modules/event/hooks/`

| File | What it does |
|---|---|
| `use-batches.ts` | Changes the prices at the right second, by the server's clock |
| `use-buyer-selection.ts` | What a buyer has picked. Survives signing in and another date, and says what was lost |
| `use-chosen-date.ts` | Puts another date of a series in place of this one, without a new page |
| `use-counter-places.ts` | Box office: what is picked at the counter, by finger or number keys |
| `use-door-hold.ts` | Box office: holds the places. The same try keeps its key, so it never holds twice |
| `use-door-sale.ts` | Box office: sells what is held. After a lost answer it sends the same sale again |
| `use-drawn-position.ts` | Works out one's own position in the queue from the draw |
| `use-event-sales.ts` | Brings event, waiting room, live seats and prices together |
| `use-event.ts` | Keeps the event fresh on a page that is open for hours, without loading the page again |
| `use-hold-tickets.ts` | The press on "Hold tickets": sign in, or hold and go to checkout |
| `use-join-room.ts` | The press on "Join": a pass from the API, then a place from the gate |
| `use-map-camera.ts` | Where the map looks. Asks for one new picture when something moved |
| `use-map-gestures.ts` | Turns fingers, mouse and wheel into moving, zooming and tapping |
| `use-map-presses.ts` | Does what `map-target.ts` found: go closer, pick, or explain |
| `use-number-keys.ts` | Box office: typing "12" means twelve tickets |
| `use-opening.ts` | When sales open. Asks once a minute whether the organizer moved it |
| `use-own-tickets.ts` | The buyer's hold and tickets for this event. Looks again when the hold ends |
| `use-place-storage.ts` | Writes the place to the browser whenever it changes |
| `use-room-entry.ts` | Asks the gate to let the buyer in, but only while the page is visible |
| `use-room-polling.ts` | Asks the gate again and again how far the queue is |
| `use-room.ts` | The whole waiting room of one buyer, put together from the hooks around it |
| `use-seat-selection.ts` | Seat map and picked seats, for buyers and box office. Drops seats that others took |
| `use-seen-price.ts` | Notices when the picked tickets cost more than the buyer has read |
| `use-turn-signal.ts` | Changes the name of the tab and rings a bell when it is their turn |
| `use-venue-map-scene.ts` | Loads PixiJS, starts the drawing, and gives it the state of the seats |

### `apps/web/src/modules/event/pages/`

| File | What it does |
|---|---|
| `box-office-page.tsx` | For organizers: which event to sell at the door, and the till of the day |
| `event-loading.tsx` | What stands there until the event has come: its poster and grey bars |
| `event-page.tsx` | The event page. Joins sales, picks, own tickets and the hold |
| `sell-page.tsx` | For organizers: the counter for one event, sale after sale |

### `apps/web/src/modules/event/services/`

| File | What it does |
|---|---|
| `box-office-api.ts` | Requests of the box office: hold, sell, let go, and the till |
| `event-api.ts` | Requests from the browser: event, seat map, hold, and the pass for the waiting room |
| `fetch-event.ts` | The same event, asked for by our web server when it draws the page |
| `gate-api.ts` | The three requests to the gate. They carry no cookie |

### `apps/web/src/modules/event/types/`

| File | What it does |
|---|---|
| `components.ts` | What each component is given |
| `event.ts` | The large shapes: what the event page is given, and the steps of the waiting room |
| `helpers.ts` | Shapes for the plain functions, such as a selection or a stored place |
| `hooks.ts` | What the hooks take and give |
| `pages.ts` | What the pages are given, and what is kept while somebody signs in |
| `services.ts` | What is sent to the API and comes back, where the shared package has no type |

## Module `explore`

The public lists of events of all stores: search, filters, shelves and days. The address holds all filters, and the server draws each list. Open `apps/web/src/modules/explore/pages/explore-page.tsx` first, and then `apps/web/src/modules/explore/helpers/address.ts`.

### `apps/web/src/modules/explore/`

| File | What it does |
|---|---|
| `explore.css` | Styles for the title that can be pressed, the rows to push, the days, months and shelves |

### `apps/web/src/modules/explore/components/`

| File | What it does |
|---|---|
| `active-filter-chips.tsx` | The filters that are set, each with a cross to take it away |
| `blank-results.tsx` | Grey bars in the shape of the list that is coming |
| `category-drawing.tsx` | A drawing of strokes for each category, such as a skyline for nightlife |
| `category-row.tsx` | The categories as a row under the search box |
| `day-list.tsx` | Events under their day or weekend, with "See all" where a day has more |
| `event-rows.tsx` | Three ways to show the events of a shelf: posters, one large over a row of posters, and lines with a stub |
| `filter-menu.tsx` | The menu with price, language, children, place and order |
| `found-events.tsx` | What was found: one large event, a list, or "nothing" with ways on |
| `hold-or-next-ticket.tsx` | A slim card for buyers who are signed in: finish paying, or the next ticket |
| `level-buttons.tsx` | For treks and walks: how hard may it be? |
| `list-header.tsx` | Everything above the list: title, search box, categories and filters |
| `list-link.tsx` | A link to another list. It changes this page, and tells crawlers which lists to leave out |
| `month-list.tsx` | Festivals by month, with the days of the month drawn as strokes |
| `nothing-found.tsx` | Says why the list is empty, and offers what to change |
| `result-list.tsx` | The list with its next pages. Picks the layout: days, weekends, months, posters or rows |
| `result-summary.tsx` | The line above the list: how many events, and the filters that are set |
| `search-box.tsx` | The search field with its suggestions |
| `shelf.tsx` | The frame of a shelf: title, a sentence, and "See all" |
| `shelves.tsx` | Which shelves stand on the page, in which order, and how each one looks |
| `tile-shelf.tsx` | "By city" and "By kind": tiles with the number of events |
| `title-choice.tsx` | The title as a sentence. What, where and when can each be pressed and changed |
| `type-links.tsx` | The types inside a category, such as treks and camps, as links |
| `weekend-shelf.tsx` | "This weekend", a column for each day, or a row when one day is left |

### `apps/web/src/modules/explore/constants/`

| File | What it does |
|---|---|
| `category-texts.ts` | For each category a title, one sentence, and a sentence for when nothing is on |
| `filter-names.ts` | What the filters are called on the page |
| `filters.ts` | The values of the filters for days and prices, and six events for each day |
| `page.ts` | Fixed words of the page: the layouts, the parts of the title, what a line of a shelf begins with |
| `shelves.ts` | Which filters the "See all" of each shelf sets |
| `weekdays.ts` | The numbers of Saturday and Sunday |

### `apps/web/src/modules/explore/helpers/`

| File | What it does |
|---|---|
| `address.ts` | Turns filters into an address such as `/explore/pune/comedy`, and an address into filters |
| `choices.ts` | Which categories and cities can be chosen, with their number of events |
| `day-range.ts` | Turns "this weekend" into two dates, by the days of India |
| `days.ts` | Puts the events of all loaded pages under their day, and names the days |
| `discover-query.ts` | Turns the filters into the question for the API |
| `drawing.ts` | Works out the strokes of the drawing for each category |
| `empty-result.ts` | Finds the reason why nothing was found, and the next steps to offer |
| `event-line.ts` | The words of one line of a shelf, such as its price or its day |
| `filter-choices.ts` | Which prices, languages and places are worth offering. A choice that changes nothing is left out |
| `filters.ts` | "No filters", the list of those that are set, and taking them away |
| `months.ts` | Groups festivals by month, and works out the days to draw |
| `page-layout.ts` | Which layout a list gets, and whether it is long enough for search and filters |
| `search-engines.ts` | Which lists search engines may keep, with their titles and descriptions |
| `search-params.ts` | Reads and writes the part of the address behind the `?` |
| `tiles.ts` | Which cities or kinds get a tile, the fullest first |
| `suggestions.ts` | Turns the API's suggestions into groups of links |
| `title.ts` | Builds the title sentence, and the sentence that counts the events |
| `weekends.ts` | Joins a Saturday and its Sunday into one group |

### `apps/web/src/modules/explore/hooks/`

| File | What it does |
|---|---|
| `use-explore-navigation.ts` | Goes to the address of the next list, and shows the press before the answer is there |
| `use-latest-counts.ts` | Remembers the last counts when an error brings none |
| `use-suggestions.ts` | Asks for suggestions after a pause of 150 ms in typing |

### `apps/web/src/modules/explore/pages/`

| File | What it does |
|---|---|
| `explore-page.tsx` | The page for every list, also while it loads and after an error |
| `how-page.tsx` | The public page that explains how events are ordered |

### `apps/web/src/modules/explore/services/`

| File | What it does |
|---|---|
| `explore-api.ts` | Asks for the next pages of a list, and for suggestions. The server asks for the first page |

### `apps/web/src/modules/explore/types/`

| File | What it does |
|---|---|
| `components.ts` | What each component is given |
| `explore.ts` | The filters, and the API's answers as they arrive in the browser |
| `helpers.ts` | Shapes for the plain functions: a day with its events, a part of the title, a stroke |
| `pages.ts` | What the page is given by the server |

## Module `checkout`

The page between "held" and "sold": the clock, the total, Razorpay's window, and waiting for proof. Open `apps/web/src/modules/checkout/hooks/use-checkout-order.ts` first. It never decides that something was paid. It asks the API.

### `apps/web/src/modules/checkout/components/`

| File | What it does |
|---|---|
| `checkout-loading.tsx` | The page before anything is known, or when the order cannot be shown |
| `checkout-outcome.tsx` | What stands there once paying is over: confirming, tickets, too late, money on its way |
| `checkout-screen.tsx` | The whole page: the ticket on one side, paying or the outcome on the other |
| `payment-panel.tsx` | The clock, the price with the booking fee, "Pay", and letting the tickets go |
| `problem-notice.tsx` | One box for a problem, with a way to sign in if that helps |

### `apps/web/src/modules/checkout/constants/`

| File | What it does |
|---|---|
| `checkout.ts` | The seven states of the page, and the three of Razorpay's window |
| `purchase.ts` | The name under which all toasts of a purchase replace each other |
| `timing.ts` | How often the page asks: 2 seconds while paying, 15 otherwise |

### `apps/web/src/modules/checkout/helpers/`

| File | What it does |
|---|---|
| `checkout-messages.ts` | What the page says when paying fails or nobody knows. Never "nothing was charged" without being sure |
| `checkout-state.ts` | Works out the state of the page from hold, checkout and payment window |
| `order.ts` | Counts and lists the tickets of the order, and finds the new ticket |
| `paid-storage.ts` | Keeps in the tab that Razorpay said "paid", so that a page loaded again does not ask for the money twice |
| `refund-text.ts` | Words for money that goes back after a late payment or a cancelled event |

### `apps/web/src/modules/checkout/hooks/`

| File | What it does |
|---|---|
| `use-checkout-order.ts` | Asks for the order again and again, and starts the payment |
| `use-purchase-toasts.ts` | A short message when the tickets have come. Takes old error messages away once the page itself says what happened |

### `apps/web/src/modules/checkout/pages/`

| File | What it does |
|---|---|
| `checkout-page.tsx` | Joins who is signed in, the order and the new ticket, and hands them to the screen |

### `apps/web/src/modules/checkout/services/`

| File | What it does |
|---|---|
| `checkout-api.ts` | Requests to our API: hold, checkout, free tickets, let go |
| `razorpay.ts` | Loads Razorpay's script, opens its window, and says how it was closed |

### `apps/web/src/modules/checkout/types/`

| File | What it does |
|---|---|
| `checkout.ts` | Hold, checkout and order as the page knows them |
| `components.ts` | What the screen and its loading page are given |
| `helpers.ts` | A problem to show, and what is known about a try to pay |
| `services.ts` | The options that Razorpay's window takes |

## Module `tickets`

"My tickets", the tickets of one store, and the single ticket with its changing code. Open `apps/web/src/modules/tickets/hooks/use-current-code.ts` for the code, and `apps/web/src/modules/tickets/pages/my-tickets-page.tsx` for the overview.

### `apps/web/src/modules/tickets/components/`

| File | What it does |
|---|---|
| `blank-next-up.tsx` | Grey bars in place of the next ticket. Nothing on it looks like a real one |
| `blank-ticket-screen.tsx` | The same for the page of a single ticket |
| `event-tickets.tsx` | All tickets for one event under its name, date and place |
| `held-seats.tsx` | Seats that are held and not paid, with their clock. Stands first on the page |
| `live-entry-code.tsx` | The square code, the seconds until the next one, or what to do without a signal |
| `more-from-store.tsx` | Other events of a store where the buyer has bought |
| `moved-notice.tsx` | "This event was moved", with a button to give the tickets back |
| `my-tickets-frame.tsx` | The frame of "My tickets", in the colour of the next event |
| `next-up.tsx` | The next event, large, with its first ticket and "Show code" |
| `no-tickets.tsx` | An empty ticket as a picture, for a page without any |
| `nothing-coming.tsx` | "My tickets" with nothing ahead: never bought, or only past shows |
| `on-the-day.tsx` | What to know on the day: meeting time, what to bring, opening hours |
| `passkey-offer.tsx` | Offers a passkey to buyers who have none, where the browser knows them |
| `refund-list.tsx` | Money that comes back, and how far it is |
| `show-lists.tsx` | Two lists: later shows, and past shows folded away |
| `store-tickets-screen.tsx` | The tickets of one store, by event |
| `ticket-place.tsx` | Section, row and seat as they stand on a ticket |
| `ticket-screen.tsx` | The page of one ticket: code, place, way there, and the others of the order |
| `ticket-stubs.tsx` | Tickets as small stubs in a list, each a link |
| `tickets-frame.tsx` | The plain frame for a store's tickets and a single ticket |
| `wished-events.tsx` | Saved events, and those for which a mail was asked for |

### `apps/web/src/modules/tickets/helpers/`

| File | What it does |
|---|---|
| `entrance-directions.ts` | Leads the map link to the ticket's own gate if its place is known, else to the venue |
| `more-shows.ts` | Picks at most three stores and four of their events to suggest |
| `moved-orders.ts` | Finds orders for a moved event, and says what can be given back |
| `refund-text.ts` | Words for the reason and the progress of a refund |
| `ticket-messages.ts` | What is said after giving tickets back or stopping mails |

### `apps/web/src/modules/tickets/hooks/`

| File | What it does |
|---|---|
| `use-current-code.ts` | Fetches codes for five minutes ahead, and picks the one for this second |
| `use-focus-after-removal.ts` | Puts the keyboard back in the list when an entry disappears |
| `use-scroll-to-hash.ts` | Scrolls to a part such as `#saved` that loads later than the page |
| `use-store-tickets.ts` | Who is signed in, and their tickets from one store |

### `apps/web/src/modules/tickets/pages/`

| File | What it does |
|---|---|
| `my-tickets-page.tsx` | All tickets of a buyer from all stores, the next one first |
| `stop-mails-page.tsx` | Where the link in a mail leads to stop these mails. Needs a press |
| `store-tickets-page.tsx` | The tickets from one store |
| `ticket-page.tsx` | One ticket, or the message that it is in another account |

### `apps/web/src/modules/tickets/services/`

| File | What it does |
|---|---|
| `tickets-api.ts` | Requests for tickets, codes and the store's events, for giving back and stopping mails |

### `apps/web/src/modules/tickets/types/`

| File | What it does |
|---|---|
| `components.ts` | What each component is given |
| `helpers.ts` | An order whose event was moved |
| `hooks.ts` | What the hooks give back: the tickets of a store, and the code of the moment |
| `pages.ts` | What the overview is given |
| `tickets.ts` | A ticket and its codes, as they arrive in the browser |

## Module `auth`

Everything about getting in. Buyers have one page, `apps/web/src/modules/auth/pages/sign-in-page.tsx`, so open it first. The other pages are for organizers. The library behind it is better-auth, and only `auth-api.ts` calls it from here.

### `apps/web/src/modules/auth/components/`

| File | What it does |
|---|---|
| `code-entrance.tsx` | For organizers: the whole step "Check your email", with its requests |
| `code-step.tsx` | The form for the eight digits, used by buyers and organizers. Sends itself off when complete |
| `email-field.tsx` | The field for an email address, so that the browser offers the known ones |
| `entrance.tsx` | The frame of all organizer pages here: title, error and a queue that gets shorter |
| `invitation-steps.tsx` | An invitation to a team: sign in first, join or decline, or not for you |
| `login-forms.tsx` | For organizers: email and password, and the buttons for a code or a passkey |
| `sign-in-screen.tsx` | For buyers: email first, then the code, or a passkey. No password |
| `signup-form.tsx` | For new organizers: name and email |
| `store-form.tsx` | The name and the address of a new store. Suggests the address from the name |

### `apps/web/src/modules/auth/helpers/`

| File | What it does |
|---|---|
| `auth-messages.ts` | What is said after each step. Never whether an email address is known |
| `read-field.ts` | Reads one field of a form as text |
| `slug-problem.ts` | Says what is wrong with a store's address |

### `apps/web/src/modules/auth/hooks/`

| File | What it does |
|---|---|
| `use-confirmed-viewer.ts` | Asks once more who is signed in, before the page sends them on |
| `use-redirect.ts` | Leaves with a full page load, so the next page remembers nothing old |
| `use-resend-countdown.ts` | Counts down until a new code may be asked for |

### `apps/web/src/modules/auth/pages/`

| File | What it does |
|---|---|
| `forgot-password-page.tsx` | For organizers: asks for a mail with a link to a new password |
| `invitation-page.tsx` | Where the link in an invitation to a team leads |
| `login-page.tsx` | For organizers: password, code or passkey |
| `reset-password-page.tsx` | For organizers: where that link leads, to type the new password |
| `sign-in-page.tsx` | For buyers: code or passkey, then back to where they were |
| `signup-page.tsx` | For new organizers: an account by a code, without a password |
| `welcome-page.tsx` | The next step after it: opening the store |

### `apps/web/src/modules/auth/services/`

| File | What it does |
|---|---|
| `auth-api.ts` | Codes, passkeys, new passwords, invitations and new organizations, through better-auth |

### `apps/web/src/modules/auth/types/`

| File | What it does |
|---|---|
| `components.ts` | What each component is given |
| `services.ts` | An invitation as the page knows it |
