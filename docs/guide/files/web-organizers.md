# Website: organizers

Every source file of the seven modules in `apps/web/src/modules` that only somebody with a store sees: `dashboard`, `shows`, `orders`, `money`, `team`, `settings` and `docs`.
The last one, the description of our API, is open to everybody.

How they work together is told in [the organizer's pages](../features/17-organizer-pages.md). What they share with the buyer's pages (buttons, fields, asking the API) is in
[the map of the ground floor](web-foundation.md). Signing up and signing in are in [the map for buyers](web-buyers.md).

**How to read a module.** A file in `pages` is one screen: it asks for the data and puts the parts together. `components` are its parts. `hooks` hold what changes while the page is open. `helpers` are plain
functions: checks, sentences, sums. `services` talk to the API. `constants` and `types` hold fixed words and shapes. Unit tests in `__test__` folders and stories (`*.stories.tsx`, one part
shown alone in Storybook) stand beside the file they are about, and are not listed here.

One habit helps to find things: every word that a person reads after pressing a button is in a file that ends in `-messages.ts`, and longer sentences are in files that end in `-text.ts`.

## Dashboard

The frame around all pages of an organizer, and Today, the first page. The frame finds out who is signed in and for which organization, and gives the answer to everything inside.
Open `apps/web/src/modules/dashboard/pages/dashboard-layout.tsx` first.

### `apps/web/src/modules/dashboard/`

| File | What it does |
|---|---|
| `workspace.css` | The colours of the organizer app, each with a light and a dark value, and the look of its tabs, steps and raised button |

### `apps/web/src/modules/dashboard/components/`

| File | What it does |
|---|---|
| `account-menu.tsx` | The button with your initials: who you are, your role, other organizations, settings, sound, log out |
| `choose-organization.tsx` | For somebody who was removed from the team they had open: a list of their other organizations |
| `failed-blocks.tsx` | One message for all parts of Today that did not load, with one "Try again" |
| `first-event.tsx` | What Today shows a store that has no events yet: the way to the first one |
| `latest-orders.tsx` | The newest orders on Today, with a sentence of its own for the very first sale |
| `needs-you.tsx` | What waits for a person, such as refused refunds, stopped events, drafts and open invitations. One link each |
| `next-shows.tsx` | The next five events. Somebody whose role has no permissions reads here what the role is for |
| `selling-now.tsx` | The event on sale as a big picture of its places, and up to two more as small rows |
| `top-bar.tsx` | The name of the organization, the tabs this role may see, "Create event" and the account menu. Also its empty version |
| `your-store.tsx` | The address of the store, to open or copy, and a note while Kataar still has to check the store |
| `yours-after-fees.tsx` | What is left for the organizer after fees, one sum for each currency, with a link to Money |

### `apps/web/src/modules/dashboard/helpers/`

| File | What it does |
|---|---|
| `blocks.ts` | Finds out whether a part of Today has been answered, and which parts are missing |
| `dashboard-messages.ts` | The words after you switch to another organization |
| `detour.ts` | Decides where somebody goes who is signed out (log in) or has no organization (name a store) |

### `apps/web/src/modules/dashboard/hooks/`

| File | What it does |
|---|---|
| `use-switch-account.ts` | Changes the organization or logs out, then loads the whole page anew, so nothing of the one before stays on screen |
| `use-today.ts` | All questions of Today, each with its own rhythm (20 seconds or 5 minutes), and only those this role may ask |

### `apps/web/src/modules/dashboard/pages/`

| File | What it does |
|---|---|
| `dashboard-layout.tsx` | The frame of every page: asks who is signed in and for which organization, and begins anew when that changes |
| `today-page.tsx` | Puts Today together. What stands first depends on what there is: a sale that runs, or no event yet |

### `apps/web/src/modules/dashboard/types/`

| File | What it does |
|---|---|
| `components.ts` | What the part "Needs you" is given |
| `hooks.ts` | The shape of one part of Today: its data, its error, how to ask again, and its name in a sentence |

## Shows

Venues and events: the largest module of the website. It holds the form with four steps, the page of one event with a small form for each thing that can change, and the editor of the seat map.
For the form, open `apps/web/src/modules/shows/pages/event-wizard.tsx`. For the page of an event, `apps/web/src/modules/shows/components/show-panels.tsx`. For the editor,
`apps/web/src/modules/shows/components/map-editor.tsx`.

Three endings of names help here. `-step.tsx` is a step of the big form, `-fields.tsx` are fields that the big form and the event's page both use, and `-panel.tsx` is a box on the event's page.

### `apps/web/src/modules/shows/`

| File | What it does |
|---|---|
| `venue-map.css` | The look of the drawn map. Seats are dashes of a stroke, one unit long, so a row is one shape and not 40 |

### `apps/web/src/modules/shows/components/`

| File | What it does |
|---|---|
| `about-field.tsx` | The text field "About", with a count of the characters |
| `about-panel.tsx` | The box "About" on an event's page, and its small form |
| `add-dates-form.tsx` | Adds more dates to an event that exists. They copy its venue, prices and words, and start as drafts |
| `batch-fields.tsx` | The list of batches of one ticket: add, remove, change. Hides batches that can no longer change |
| `batch-row-fields.tsx` | The fields of one batch: name, price, number, opening, end. Shows only what may still change |
| `batches-panel.tsx` | The box "Batches" on an event's page: how many each batch has sold, and the way to its form |
| `cancel-event.tsx` | The box to cancel an event, and afterwards the progress of all its refunds, with "Try again" for refused ones |
| `change-batches-form.tsx` | The form behind the batches of an event on sale. Refuses to save when it was opened before a batch opened |
| `date-panel.tsx` | Moves an event to another date. First asks how many people hear of it, then asks "Move it?" |
| `dates-panel.tsx` | All dates of a series, those not on sale yet, and the ways to add a date or a season pass |
| `day-and-time-fields.tsx` | One day and one time beside each other, for any moment of the form |
| `details-step.tsx` | The first step of the form: name, type, time, poster, video, words, people, rules |
| `draft-headline.tsx` | The top of a draft's page: put on sale, change, delete |
| `editable-panel.tsx` | A box that shows a thing, and turns into the form for it when "Change" is pressed |
| `end-time-point.tsx` | The question "when does it end?" in the listing check. Confirms our guess, or takes another time |
| `explore-panel.tsx` | Where the event stands on Explore, or why it is not there, and the button to show or hide it |
| `explore-switch.tsx` | The switch "Show it on Explore" in the form, with what it means |
| `fairness-panel.tsx` | After the sale: how many buyers got how many tickets, robots stopped, how long people waited |
| `gate-fields.tsx` | One entrance of a venue: name, how to find it, its point on the map, which sections enter there |
| `greeting.tsx` | One greeting from a performer: a link that waits, a video in preparation, or one to show or delete |
| `greetings-panel.tsx` | All greetings of an event, and the form that makes a link for a performer. The link is shown once |
| `inline-form.tsx` | The frame of every small form on an event's page: "Change", "Save", "Cancel", and one that closes once saved |
| `leave-dialog.tsx` | The question "Leave without saving?" |
| `listing-check.tsx` | What the event still lacks to be found, each point with a way to fix it, and a preview of its card |
| `live-mark.tsx` | The mark "live" on an event's page. Asks for new figures when a seat changes, at most every 3 seconds |
| `map-canvas.tsx` | Draws the map as SVG and passes on what the mouse, finger and keyboard do |
| `map-editor.tsx` | The whole editor: map, fields, Undo, warning about overlaps, save, remove |
| `map-fields.tsx` | The same as fields: place, turn, bend, width, stage. So the map can be drawn without a mouse |
| `map-parts.tsx` | The pieces on the map: stage, section, names, and the handle for turning |
| `new-venue.tsx` | The form for a new venue: name, city, address and sections |
| `opening-and-waiting-room.tsx` | Decides whether the boxes "Opening" and "Waiting room" are shown, and asks for their figures every 3 seconds |
| `opening-fields.tsx` | Fields for when sales open, and the switch of the waiting room |
| `opening-panel.tsx` | The box "Opening" before the sale: time left, change it, or open sales now |
| `people-fields.tsx` | The lists of performers and sponsors: add, order, remove, with a picture each |
| `people-lines.tsx` | Performers and sponsors as two lines of text |
| `people-panel.tsx` | The box "On stage" on an event's page, and its form |
| `place-panel.tsx` | The box "Getting there" of a venue: address, point on the map, gates |
| `point-field.tsx` | Takes the two numbers from Google Maps, or the place where the device is now |
| `poster-field.tsx` | Chooses, sends and shows a picture. Without one, the drawn poster |
| `poster-panel.tsx` | The box "Poster" on an event's page, and its form |
| `price-field.tsx` | A price in rupees, with what buyers pay in the end below it |
| `review-step.tsx` | The last step: everything that was typed, in sentences, each part with "Change" |
| `room-panel.tsx` | The box "Waiting room": how many wait, choose and were let in |
| `rules-fields.tsx` | Fields for the youngest age, the languages and the terms |
| `rules-panel.tsx` | The box "Good to know" on an event's page, and its form |
| `sales-end-fields.tsx` | When online sales end: at the start, at the end, or at a set time |
| `sales-switch.tsx` | "Close sales" or "Reopen sales", each with a question first |
| `section-fields.tsx` | One section of a new venue: standing or numbered, with a small drawing of its rows |
| `section-sales.tsx` | How each section sells, by price. Folds together when there are more than 12 sections |
| `section-ticket.tsx` | The ticket of one section: name, price, number of places, batches |
| `series-fields.tsx` | The dates of a series: weekdays, first and last day, start times, single dates out or in |
| `show-detail-panels.tsx` | The boxes about words and pictures. Sends each change to one date or to all |
| `show-heading.tsx` | The top of an event's page: name, date, state, and links to its public page, box office and copy |
| `show-notices.tsx` | Messages above an event: what became of saving, or that Kataar stopped its sales |
| `show-orders-panel.tsx` | The newest orders of one event |
| `show-panels.tsx` | All boxes of an event's page, in order. Decides which are shown in which state |
| `show-videos.tsx` | Loads the video and the greetings, and asks more often while one is being prepared |
| `status-sentence.tsx` | One sentence below the figures, such as "sold out" or when the money can leave |
| `steps-bar.tsx` | The bar with the four steps. A step opens once those before it are right |
| `ticket-batches.tsx` | The switch "Sell in batches" in the form, with the list below it |
| `ticket-limits.tsx` | Most tickets in one order and for one person, and the minutes to pay |
| `tickets-step.tsx` | The third step: free or paid, tickets, limits, opening and end of sales |
| `type-fields.tsx` | "What is it?": finds the type of an event by a word, or takes a word of your own |
| `type-panel.tsx` | The box "What it is" on an event's page, and its form |
| `upload-notes.tsx` | Says in the form that a picture or video is still on its way, or did not arrive |
| `venue-step.tsx` | The second step: choose a venue or add one. Has a search from seven venues on |
| `video-field.tsx` | Chooses, sends and plays the event's video, with a field for what is said in it |
| `video-panel.tsx` | The box "Video" on an event's page, and its form |
| `visit-fields.tsx` | Questions that depend on the type: level, what is included, what to bring, bad weather, opening hours |
| `visit-panel.tsx` | The box "For your visitors" on an event's page, and its form |
| `visit-summary.tsx` | The answers to those questions as a short list |
| `when-fields.tsx` | One date, several days, or a series, with start, end and doors |
| `wizard-buttons.tsx` | The buttons under a step: back, continue, save as draft, put on sale |
| `wizard-page.tsx` | The frame of the big form: title, steps, and the poster at the side |
| `wizard-step.tsx` | Chooses which step is shown, and gives it the part of the form it needs |

### `apps/web/src/modules/shows/constants/`

| File | What it does |
|---|---|
| `form.ts` | Fixed words of the forms: shape of the dates, end of sales, kinds of movement on the map |
| `save-outcome.ts` | What can become of saving (draft, changed, on sale, not on sale), and what to do next |
| `wizard-step.ts` | The four steps and their order |

### `apps/web/src/modules/shows/helpers/`

| File | What it does |
|---|---|
| `angle.ts` | Degrees into radians and back |
| `batch-errors.ts` | Checks the batches by the rules of the API, and puts each error at the field that breaks the rule |
| `batch-form.ts` | Batches as rows of a form: first rows, new row, form to request and back, and which fields are locked |
| `batch-text.ts` | Batches in sentences, and why a form that was open too long cannot be saved |
| `cancel-text.ts` | The question before an event is cancelled, and how far its refunds are |
| `coming-dates.ts` | Which dates of a series are still to come, and how many of them are drafts |
| `dates-text.ts` | Says the dates of a series in one sentence, such as "every Saturday, 6:00 am, but not on 9 January" |
| `detail-messages.ts` | The words after one box of an event was saved: poster, people, type, batches, end, rules |
| `event-body.ts` | Turns the form into the request for the API. Also makes the request that brings a deleted draft back |
| `event-copies.ts` | Starts a form from another event: a copy without its days, or a season pass with the places left for it |
| `event-errors.ts` | Checks each step, and finds the first one that is not finished |
| `event-form.ts` | The empty form with its usual values, and an event from the API turned into a form |
| `explore-text.ts` | Where an event stands on Explore, or why it is not there, in words |
| `fairness-text.ts` | The figures about who got tickets, in rows and sentences |
| `field-errors.ts` | Small tools for errors: is there one, which are shown, which belong to this part |
| `form-times.ts` | Typed days and times into moments at the venue and back. Fills in an end 3 hours after the start |
| `form-undo-messages.ts` | "Removed" messages with Undo for things inside a form that is not saved yet |
| `listing-card.ts` | Makes the card that the preview shows, from the form or from the saved event |
| `listing-check.ts` | Which points help an event to be found, which are done, and the words for each |
| `map-arrangement.ts` | Puts sections in rows in front of a stage, as a first map. Also adds a stage |
| `map-overlaps.ts` | Finds sections that lie on top of each other |
| `message-parts.ts` | Pieces that many messages share, such as "We could not tell if it was saved" |
| `move-text.ts` | The question before a date is moved, and why it cannot be moved there |
| `notices.ts` | The message above an event after saving, and the warning before the waiting room is switched off |
| `opening-form.ts` | When sales open, read from the form and checked |
| `people-form.ts` | Performers and sponsors in a form: add, move, remove, put back, check, compare |
| `picture-file.ts` | Whether a chosen file can be a picture, before it is sent, and why one was refused |
| `place-form.ts` | Address, point and gates of a venue in a form. Warns when a gate is more than 5 km away |
| `price-groups.ts` | Puts sections with the same ticket and price together, with their sums |
| `price.ts` | Typed rupees into paise and back, and the hint "Buyers pay ..." |
| `put-on-sale-text.ts` | The question before an event goes on sale: what becomes visible, and when buyers can buy |
| `rules-form.ts` | Age, languages and terms in a form, checked, and as a request |
| `save-outcome.ts` | Remembers what became of saving, for the page that opens next |
| `series-form.ts` | From weekdays, first and last day and start times to the list of dates, with those taken out or added |
| `show-messages.ts` | The words after something was done to a whole event: saved, deleted, on sale, closed, moved, cancelled |
| `ticket-errors.ts` | Checks the step "Tickets": names, prices, places, opening and end of sales |
| `ticket-form.ts` | Sections into tickets: those with the same ticket name are one ticket. Also counts places and the highest income |
| `time-errors.ts` | Checks start, end, doors and end of sales against each other and against the clock |
| `times-text.ts` | Doors, end and end of sales in a sentence |
| `type-choice.ts` | The list of event types to search in, best match first, and where each stands on Explore |
| `type-form.ts` | The chosen type, or a word of your own, in a form, checked, and as a request |
| `venue-form.ts` | A new venue in a form: sections, rows, names of rows (A to Z, then AA), checks, request |
| `venue-map.ts` | The steps of drawing, as functions that return a new drawing: move, turn, bend, resize |
| `venue-messages.ts` | The words after a venue, its address or its map was saved. Removing a map can be undone |
| `video-messages.ts` | The words for the event's video, for links to performers and for their greetings |
| `visit-form.ts` | Which questions a type of event is asked, and the answers in a form, checked, and as a request |
| `whole-number.ts` | Reads a typed whole number, or says that it is none |

### `apps/web/src/modules/shows/hooks/`

| File | What it does |
|---|---|
| `use-drawing-camera.ts` | Which part of the map is seen, and how near. Moves only when it must |
| `use-drawing-gestures.ts` | What the pointer does on the map: move a section, turn it, look around. Also the arrow keys |
| `use-drawing.ts` | The drawing and its last 100 steps, so that each can be taken back |
| `use-inline-edit.ts` | Opens and closes the form of a box, and puts the keyboard where it belongs |
| `use-leave-guard.ts` | Asks before typed work is lost: by a link, by Back, or by closing the tab |
| `use-picture-upload.ts` | Sends pictures while the form stays usable. One for a poster, or many for people |
| `use-save-event.ts` | Saves the big form, puts the event on sale if asked, and decides where the person goes next |
| `use-series-scope.tsx` | Asks "only this date, or all dates?" before a change is sent |
| `use-settled-value.ts` | A value that follows only after a pause in typing |
| `use-show-data.ts` | All questions of an event's page with their rhythms, and what may be done to it now |
| `use-touched-fields.ts` | Remembers which fields somebody has left, so that errors come after typing and not before |
| `use-undo-offer.ts` | Shows "Undo" for a change in a form, and takes the offer away when the form is sent or left |
| `use-venue-draft.ts` | The step "Venue": the chosen venue, or the form for a new one, which is saved on its own |
| `use-venue-map.ts` | Loads the map into the editor, saves it, removes it, and puts a removed one back |
| `use-video-upload.ts` | The same as for pictures, for the one video of an event |
| `use-wizard-form.ts` | Everything typed in the big form, with its pictures and video on their way |
| `use-wizard-steps.ts` | Which step is shown. The address says it, so Back leads through the steps |

### `apps/web/src/modules/shows/pages/`

| File | What it does |
|---|---|
| `create-page.tsx` | A new event: empty, as a copy, or as a season pass for a series |
| `edit-page.tsx` | Loads a draft into the big form, also for a copy. Refuses an event that is on sale |
| `event-wizard.tsx` | The big form itself: steps, saving, the question before "on sale", and before leaving |
| `new-venue-page.tsx` | Adds a venue without an event |
| `show-page.tsx` | The page of one event: figures at the top, then its boxes |
| `shows-page.tsx` | The list of events: coming up, drafts, over |
| `venue-page.tsx` | One venue: its map to draw or only to see, the way there, its sections |
| `venues-page.tsx` | The list of venues |

### `apps/web/src/modules/shows/services/`

| File | What it does |
|---|---|
| `pictures-api.ts` | Sends a picture to the storage and waits until it was checked |
| `shows-api.ts` | All calls about events. Many look first whether somebody changed the event since the page was loaded |
| `venues-api.ts` | All calls about venues, their address and their map |
| `videos-api.ts` | Sends a video and waits until it is prepared. Also the calls for greetings |

### `apps/web/src/modules/shows/types/`

| File | What it does |
|---|---|
| `components.ts` | What each part is given by the page around it |
| `helpers.ts` | The shapes of all forms here (event, dates, batches, people, venue, map) and of their errors |
| `hooks.ts` | What the hooks of this module take and give |
| `pages.ts` | What the big form and its frame are given |
| `services.ts` | Names for what the API sends: venue, event, dates, cancellation, greeting |
| `shows.ts` | What every step of the big form is given: errors, and how to change a field |

## Orders

The list of orders with its filters, and the page of one order with its refund. Open `apps/web/src/modules/orders/pages/orders-page.tsx` first, then
`apps/web/src/modules/orders/hooks/use-live-orders.ts`, which keeps the list fresh without moving it under your eyes.

### `apps/web/src/modules/orders/components/`

| File | What it does |
|---|---|
| `all-orders-link.tsx` | The way back to the list |
| `blank-order.tsx` | The page of an order while it loads |
| `order-actions.tsx` | Refund, cancel and print. Only those buttons that make sense for this order and this role |
| `order-filter-bar.tsx` | Search, event, days, and tabs for the status |
| `order-header.tsx` | Who bought it, the number of the order, when, how much, and its status |
| `order-status-note.tsx` | One sentence about what the status means for the buyer |
| `order-ticket.tsx` | The order as a printed ticket: places and prices. A cancelled one is struck through |
| `payment-panel.tsx` | How it was paid, and what is left after the fee and its GST |
| `refund-refused-notice.tsx` | The warning that a refund was refused by the payment company, with the way to try again |
| `refunds-panel.tsx` | All refunds of an order, with their numbers at the payment company |

### `apps/web/src/modules/orders/constants/`

| File | What it does |
|---|---|
| `order-looks.ts` | Sizes that the page and its empty version share, so nothing jumps when the order arrives |

### `apps/web/src/modules/orders/helpers/`

| File | What it does |
|---|---|
| `order-filters.ts` | Filters from the address and back into it, into a request, and the words for an empty list |
| `order-messages.ts` | The words after a refund or a new try |
| `order-permissions.ts` | Whether this order can be refunded, cancelled or tried again, by this role |

### `apps/web/src/modules/orders/hooks/`

| File | What it does |
|---|---|
| `use-live-orders.ts` | New orders every 15 seconds. Somebody who reads further down is told how many are new instead |
| `use-order-search.ts` | Searches after a pause of 350 milliseconds in typing, and follows the Back button |
| `use-refund-refused-toast.ts` | Says it at once when a refund is refused while somebody watches the order |

### `apps/web/src/modules/orders/pages/`

| File | What it does |
|---|---|
| `order-page.tsx` | One order. Asks every 5 seconds while a refund is on its way |
| `orders-page.tsx` | The list. Its filters are in the address, so a link shows the same list |

### `apps/web/src/modules/orders/services/`

| File | What it does |
|---|---|
| `orders-api.ts` | Asks for the list, refunds an order, tries a refused refund again |

### `apps/web/src/modules/orders/types/`

| File | What it does |
|---|---|
| `components.ts` | What the filters and the buttons of an order are given |
| `helpers.ts` | The words of an empty list, and the facts that a refund message needs |

## Money

What was earned, what was paid out, the bank account, and the sales report. Nothing here calculates money: the sums come from the ledger in the API (the book of all money, see
[money](../features/05-money.md)). Open `apps/web/src/modules/money/pages/payouts-page.tsx` first.

### `apps/web/src/modules/money/`

| File | What it does |
|---|---|
| `money.css` | The strokes that show the sales of each day |

### `apps/web/src/modules/money/components/`

| File | What it does |
|---|---|
| `account-form.tsx` | The frame of both bank forms: the problem, the button, and what happens next |
| `bank-account-panel.tsx` | The account in use, by its last 4 digits, and its state. Only an owner sees the way to change it |
| `change-account-form.tsx` | Another bank account for an organizer who has one. Asks before it sends |
| `day-strokes.tsx` | Tickets sold on each day as strokes, to read with mouse, keyboard or screen reader |
| `download-orders.tsx` | The button for the file with all orders, and a warning that it holds names |
| `money-by-event.tsx` | One row for each event: sold, given back, fee, yours |
| `money-tabs.tsx` | The tabs Earned, Payouts and Sales report, for those who may see them |
| `new-account-form.tsx` | The first set-up of payouts: the business, its PAN (tax number) and its bank account |
| `payee-fields.tsx` | The fields that both bank forms share. The browser is told not to remember them |
| `payout-notices.tsx` | Messages above the payouts: saved, no account yet, or the account was refused |
| `payout-rows.tsx` | The payouts so far. Each opens into a slip with its events and the bank's number |
| `report-filter-bar.tsx` | The period and the event of the report |
| `report-result.tsx` | The report itself: tickets sold, days, money, events. Also when there is nothing |
| `sales-by-day-table.tsx` | The same days as a table, folded away until somebody wants numbers |
| `unpaid-money.tsx` | What is not paid out yet, and when it can leave. Also money that we do not pay out automatically |

### `apps/web/src/modules/money/constants/`

| File | What it does |
|---|---|
| `period.ts` | The ready periods of the report, such as "last 30 days" |
| `saved.ts` | Whether a bank account was new or changed, as the next page reads it from the address |

### `apps/web/src/modules/money/helpers/`

| File | What it does |
|---|---|
| `daily-sales.ts` | Days into strokes, each with a sentence. More than 92 days become weeks |
| `money-messages.ts` | All words about bank details, payouts and the download |
| `payee-form.ts` | Checks PAN, bank code and account number, and makes the request |
| `payout-summary.ts` | One sentence about why money waits, or when it leaves |
| `period.ts` | The filters of the report from the address and back, and a period into days |

### `apps/web/src/modules/money/hooks/`

| File | What it does |
|---|---|
| `use-validated-form.ts` | A form whose errors show after the first try to send it. The keyboard goes to the first one |

### `apps/web/src/modules/money/pages/`

| File | What it does |
|---|---|
| `money-page.tsx` | The tab "Earned": the sum for each currency, and the events behind it |
| `payout-account-page.tsx` | The bank details, for owners only. Shows the form for a first account or for another one |
| `payouts-page.tsx` | The tab "Payouts": what waits, the account, and what was paid |
| `report-page.tsx` | The tab "Sales report". Its filters are in the address |

### `apps/web/src/modules/money/services/`

| File | What it does |
|---|---|
| `payouts-api.ts` | Asks for payouts, sets them up, changes the bank account |
| `report-api.ts` | Asks for the report, and fetches the whole file of orders before it is saved |

### `apps/web/src/modules/money/types/`

| File | What it does |
|---|---|
| `components.ts` | What the bank fields and the rows of events are given |
| `helpers.ts` | Shapes for errors, strokes and the filters of the report |
| `services.ts` | Names for what the API sends (payouts, account, report), and the bank details that we send |

## Team

One page: who is on the team, with which role, and who was invited. Open `apps/web/src/modules/team/pages/team-page.tsx`.

### `apps/web/src/modules/team/components/`

| File | What it does |
|---|---|
| `invitations-panel.tsx` | Open invitations, with "Send again" and "Cancel" |
| `invite-form.tsx` | The form to invite somebody. "Event manager" is chosen at first |
| `member-actions.tsx` | Changes the role of one person, or removes them. A role counts only after its button is pressed |
| `members-panel.tsx` | The list of people with their roles |

### `apps/web/src/modules/team/constants/`

| File | What it does |
|---|---|
| `team.ts` | Why a change of role cannot be undone: the person is gone, or another account is open by now |

### `apps/web/src/modules/team/helpers/`

| File | What it does |
|---|---|
| `team-messages.ts` | All words about invitations, roles and removals, with the Undo of a role |

### `apps/web/src/modules/team/pages/`

| File | What it does |
|---|---|
| `team-page.tsx` | The page. Each change ends with a new list, so nobody acts on an old one |

### `apps/web/src/modules/team/services/`

| File | What it does |
|---|---|
| `team-api.ts` | Invite, change a role, remove. The undo of a role looks first whether it is still the same |

### `apps/web/src/modules/team/types/`

| File | What it does |
|---|---|
| `components.ts` | What the form to invite and the buttons of a person are given |
| `services.ts` | An open invitation, and a change of role from one to another |

## Settings

Settings of a person (name, sign-in, look) and of the organization (who sells, API keys, webhooks, activity). Open `apps/web/src/modules/settings/pages/settings-layout.tsx` for the tabs, and
`apps/web/src/modules/settings/helpers/activity-sentences.ts` for how the log becomes text.

### `apps/web/src/modules/settings/components/`

| File | What it does |
|---|---|
| `activity-filter-bar.tsx` | Filters of the activity: person, kind, days |
| `activity-row.tsx` | One entry of the activity as a sentence with links, and its time |
| `api-keys.tsx` | The list of API keys: create one, copy it once, revoke it |
| `delivery-row.tsx` | One message we sent to an organizer's software: its state, and "Send again" |
| `devices-panel.tsx` | Where this person is signed in, with "Log out" for one device or all others |
| `new-api-key-form.tsx` | The form that names a new API key |
| `organizer-profile-panel.tsx` | Who sells: legal name, address, contact and GSTIN (tax number). Buyers read it on every event |
| `passkeys-panel.tsx` | Adds and removes passkeys (sign-in by face, finger or screen lock) |
| `password-panel.tsx` | Changes the password, or mails a link to add one |
| `settings-form.tsx` | The frame of small forms here: sends, shows the error, holds the button |
| `webhook-deliveries.tsx` | What was sent to one address, with a filter for what failed |
| `webhook-form.tsx` | The address and the kinds of messages, for a new webhook and for a change |
| `webhook-test-panel.tsx` | The button that sends a made-up booking as a test |
| `webhooks.tsx` | The list of addresses, a new one, and its secret, which is shown once |

### `apps/web/src/modules/settings/helpers/`

| File | What it does |
|---|---|
| `activity-filters.ts` | Filters of the activity from the address and back. Sales are left out unless asked for |
| `activity-sentences.ts` | One sentence for each kind of entry. A new kind without a sentence fails the typecheck |
| `activity-text.ts` | Who did it, links to what it was about, and headings such as "Yesterday" |
| `device-name.ts` | Reads "Chrome on a Mac" from what a browser says about itself |
| `settings-messages.ts` | All words after something was saved, removed or sent in the settings |
| `webhook-path.ts` | The address of the page of one webhook |
| `webhook-text.ts` | The state of webhooks and messages in words. Also reads and checks their form |

### `apps/web/src/modules/settings/hooks/`

| File | What it does |
|---|---|
| `use-deliveries.ts` | The messages of one webhook. Asks every 3 seconds for half a minute after somebody sent one |

### `apps/web/src/modules/settings/pages/`

| File | What it does |
|---|---|
| `activity-page.tsx` | Who did what, day by day |
| `developers-page.tsx` | API keys and webhooks |
| `organization-page.tsx` | The name of the organization, who sells, and leaving it |
| `preferences-page.tsx` | Light or dark, 12 or 24 hours, and the time zone, for this person |
| `profile-page.tsx` | Your name and your address |
| `security-page.tsx` | Password, passkeys and devices |
| `settings-layout.tsx` | The frame with the tabs, and which role sees which |
| `webhook-page.tsx` | One webhook: change it, test it, turn it off, remove it, and what was sent |

### `apps/web/src/modules/settings/services/`

| File | What it does |
|---|---|
| `activity-api.ts` | Asks for the activity, and for everybody who can stand in it |
| `developers-api.ts` | Lists, creates and revokes API keys |
| `settings-api.ts` | Saves preferences, names, who sells, password and passkeys, and ends sessions |
| `webhooks-api.ts` | All calls about webhooks: list, change, test, send again |

### `apps/web/src/modules/settings/types/`

| File | What it does |
|---|---|
| `components.ts` | What the two forms here are given |
| `helpers.ts` | A sentence of the activity with its links, and the facts it is made of |
| `services.ts` | Names for what the API sends: key, entry, webhook, message, device |

## Docs

The public page at `/docs`, for developers of an organizer. It reads the description that the API gives of itself, so a new field appears here without work. Five guides are written by hand.
Open `apps/web/src/modules/docs/helpers/reference.ts` first.

### `apps/web/src/modules/docs/components/`

| File | What it does |
|---|---|
| `call-section.tsx` | One call of the API: its method, address, fields and answer |
| `code.tsx` | A box with code that scrolls sideways, also by keyboard |
| `docs-navigation.tsx` | The list "On this page": guides and calls |
| `fields.tsx` | The fields of a call or an answer, folded, with the fields inside them |
| `guides.tsx` | The five guides: start, errors, never twice, lists and money, webhooks |

### `apps/web/src/modules/docs/constants/`

| File | What it does |
|---|---|
| `guide.ts` | The five guides and their titles |
| `openapi.ts` | The fixed words of OpenAPI, the standard form for describing an API |

### `apps/web/src/modules/docs/helpers/`

| File | What it does |
|---|---|
| `reference.ts` | Turns the description into groups of calls, and types into words such as "whole number, 1 to 10" |

### `apps/web/src/modules/docs/pages/`

| File | What it does |
|---|---|
| `docs-page.tsx` | Puts the guides and all calls on one page |

### `apps/web/src/modules/docs/types/`

| File | What it does |
|---|---|
| `docs.ts` | The part of OpenAPI that this page reads |
| `helpers.ts` | A call and a field, ready to be drawn |
