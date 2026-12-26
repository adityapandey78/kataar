# File map: the ground floor of the website

The website is the program that buyers and organizers see. This map covers what all of its pages stand on: its settings, the routes, the shared parts in `apps/web/src/common/`, Storybook, and the three small modules `landing`, `store` and `greeting`.

How these parts work together, and why, is told in [The website](../features/15-website.md).

**How to read it:** one table for each folder. Tests stand in `__test__` folders, and stories (`*.stories.tsx`) stand beside the component they show. Both are about the file next to them and are not listed.

**What is in other maps:** the pages for buyers are in [Website: the buyer's side](web-buyers.md), the pages for organizers in [Website: the organizer's side](web-organizers.md). The demo in `apps/web/demo` and the browser tests in `apps/web/e2e` are in [Tests, tools and servers](tests-tools-servers.md).

## The website's own folder

These files say how the website is built and tested. Open `apps/web/package.json` first: its scripts are the commands you use.

### `apps/web/`

| File | What it does |
|---|---|
| `next.config.ts` | Settings of Next.js: security headers on every page, and no type check during the build, because `pnpm typecheck` does that |
| `package.json` | Scripts and exact package versions. The website runs on port 3100, Storybook on 6106 |
| `playwright.config.ts` | Settings of the browser tests: which devices they pretend to be, and which servers must run first |
| `playwright.demo.config.ts` | The same for the demo without a server |
| `postcss.config.mjs` | Switches on Tailwind, which turns class names such as `mt-4` into styles |
| `tsconfig.json` | TypeScript settings, with the short import paths `@/` (code) and `@e2e/` (browser tests) |
| `vercel.json` | Tells Vercel to build the demo, and not the website that needs our servers |
| `vitest.config.ts` | Settings of the unit tests. The clock stands in Los Angeles, so code that trusts the device's time zone fails |

### `apps/web/.storybook/`

Storybook shows our components one by one, without the pages around them. It is a tool for developers and never part of the site.

| File | What it does |
|---|---|
| `main.ts` | Where the stories are and in which order they stand. Switches off the parts we do not use and the telemetry |
| `manager.ts` | Colours of the frame around the stories |
| `preview.css` | The site's own styles plus the organizer's colours, so a story looks like the real page |
| `preview.tsx` | Draws each story with our fonts and memory of answers, and offers the store, organizer dark and organizer light |
| `storybook.lock` | Written by Storybook's own commands. Do not edit it |

### `apps/web/src/`

| File | What it does |
|---|---|
| `instrumentation.ts` | Runs once when the server starts. In production it stops the program if an address it needs is missing |
| `proxy.ts` | Runs before a page: many addresses of Explore lead to one page, and a wrong spelling is sent to the right one |

## Routes

In Next.js a folder is an address, and `page.tsx` in it is the page. A name in square brackets is a part that changes: `[store]` is `rang-bhavan`. Our route files are short on purpose: they read the address, fetch what is public, and show a page from a module. Open `apps/web/src/app/layout.tsx` first, then the store's `page.tsx`.

`layout.tsx` is the frame around all pages below it. `loading.tsx` is shown while the page is on its way. `error.tsx` is shown when it broke.

### `apps/web/src/app/`

| File | What it does |
|---|---|
| `error.tsx` | What stands there when a page breaks. Says that tickets are safe and offers another try |
| `globals.css` | The look of the whole site: colours, fonts, buttons, posters, paper tickets, the loader and all movements |
| `icon.svg` | The K of the logo, in the browser's tab |
| `layout.tsx` | The frame of every page: fonts, the API's address, the memory of answers, messages, and the script for early presses |
| `not-found.tsx` | What stands there when an address leads nowhere |
| `page.tsx` | `/`: the first page, "What brings you here?". Offers the demo people only when the demo runs |
| `robots.ts` | Tells search engines which addresses to leave alone |
| `sitemap.ts` | The list of public pages for search engines, asked from the API |

### `apps/web/src/app/(demo)/demo/[side]/`

Routes of the demo without a server. Files that end in `.demo.ts` are routes only in its build.

| File | What it does |
|---|---|
| `route.demo.ts` | The two doors, `/demo/buyer` and `/demo/organizer` |

### `apps/web/src/app/(demo)/v1/[...path]/`

| File | What it does |
|---|---|
| `route.demo.ts` | Takes every question that would go to the API and hands it to `packages/demo` |

### `apps/web/src/app/[store]/`

| File | What it does |
|---|---|
| `layout.tsx` | The frame of a store: its name in the header and in the tab's title |
| `page.tsx` | `/rang-bhavan`: the store page, with its picture and title for shared links |

### `apps/web/src/app/[store]/checkout/[holdId]/`

| File | What it does |
|---|---|
| `page.tsx` | Paying for a hold |

### `apps/web/src/app/[store]/events/[eventId]/`

| File | What it does |
|---|---|
| `loading.tsx` | The blank page of an event. The right poster is there at once, because the id is enough to draw it |
| `page.tsx` | An event: fetches it and its other dates, and writes the title, share picture and facts for search engines |

### `apps/web/src/app/[store]/events/[eventId]/calendar.ics/`

| File | What it does |
|---|---|
| `route.ts` | Answers with a calendar file instead of a page. There is none for a pass or a cancelled event |

### `apps/web/src/app/[store]/series/[seriesId]/`

| File | What it does |
|---|---|
| `page.tsx` | Shows nothing itself: sends the visitor to the next date of the series that has places |

### `apps/web/src/app/[store]/sign-in/`

| File | What it does |
|---|---|
| `page.tsx` | Sign-in for buyers inside a store |

### `apps/web/src/app/[store]/tickets/`

| File | What it does |
|---|---|
| `page.tsx` | A buyer's tickets in this store |

### `apps/web/src/app/[store]/tickets/[ticketId]/`

| File | What it does |
|---|---|
| `loading.tsx` | A blank ticket while the page is on its way |
| `page.tsx` | One ticket with its entry code |

### `apps/web/src/app/dashboard/`

| File | What it does |
|---|---|
| `error.tsx` | A page of the dashboard broke. The bar stays, so the person can go elsewhere |
| `layout.tsx` | The frame of all pages for organizers. Keeps search engines away |
| `page.tsx` | Today: what is on and what needs attention |

### `apps/web/src/app/dashboard/[...rest]/`

| File | What it does |
|---|---|
| `page.tsx` | Any other address below the dashboard: "not found", but with the dashboard's bar still there |

### `apps/web/src/app/dashboard/money/`

| File | What it does |
|---|---|
| `page.tsx` | What came in and what is paid out |

### `apps/web/src/app/dashboard/money/payouts/`

| File | What it does |
|---|---|
| `page.tsx` | The list of payouts |

### `apps/web/src/app/dashboard/money/payouts/account/`

| File | What it does |
|---|---|
| `page.tsx` | The bank account that payouts go to |

### `apps/web/src/app/dashboard/money/report/`

| File | What it does |
|---|---|
| `page.tsx` | The sales report, to read or to download |

### `apps/web/src/app/dashboard/orders/`

| File | What it does |
|---|---|
| `page.tsx` | All orders, with search and filters |

### `apps/web/src/app/dashboard/orders/[orderId]/`

| File | What it does |
|---|---|
| `page.tsx` | One order |

### `apps/web/src/app/dashboard/settings/`

| File | What it does |
|---|---|
| `layout.tsx` | The tabs above all settings pages |
| `page.tsx` | Profile: the person's own name and email address |

### `apps/web/src/app/dashboard/settings/activity/`

| File | What it does |
|---|---|
| `page.tsx` | Who did what in this organization |

### `apps/web/src/app/dashboard/settings/developers/`

| File | What it does |
|---|---|
| `page.tsx` | API keys and webhooks |

### `apps/web/src/app/dashboard/settings/developers/webhooks/[webhookId]/`

| File | What it does |
|---|---|
| `page.tsx` | One webhook and its deliveries |

### `apps/web/src/app/dashboard/settings/organization/`

| File | What it does |
|---|---|
| `page.tsx` | The organization's name, and who it is by law |

### `apps/web/src/app/dashboard/settings/preferences/`

| File | What it does |
|---|---|
| `page.tsx` | How the dashboard looks and writes times, for this person |

### `apps/web/src/app/dashboard/settings/security/`

| File | What it does |
|---|---|
| `page.tsx` | Password, passkeys and signed-in devices |

### `apps/web/src/app/dashboard/shows/`

| File | What it does |
|---|---|
| `page.tsx` | The organizer's events |

### `apps/web/src/app/dashboard/shows/[eventId]/`

| File | What it does |
|---|---|
| `page.tsx` | One event and its sales |

### `apps/web/src/app/dashboard/shows/[eventId]/box-office/`

| File | What it does |
|---|---|
| `page.tsx` | Selling at the counter for this event. The seat map is the buyer's, so the page is in the module `event` |

### `apps/web/src/app/dashboard/shows/[eventId]/edit/`

| File | What it does |
|---|---|
| `page.tsx` | The form that changes an event |

### `apps/web/src/app/dashboard/shows/box-office/`

| File | What it does |
|---|---|
| `page.tsx` | Choosing the event to sell at the counter. Selling itself is the page with the event's id in its address |

### `apps/web/src/app/dashboard/shows/new/`

| File | What it does |
|---|---|
| `page.tsx` | The form for a new event |

### `apps/web/src/app/dashboard/shows/venues/`

| File | What it does |
|---|---|
| `page.tsx` | The organizer's venues |

### `apps/web/src/app/dashboard/shows/venues/[venueId]/`

| File | What it does |
|---|---|
| `page.tsx` | One venue and its map |

### `apps/web/src/app/dashboard/shows/venues/new/`

| File | What it does |
|---|---|
| `page.tsx` | The form for a new venue |

### `apps/web/src/app/dashboard/team/`

| File | What it does |
|---|---|
| `page.tsx` | Members, roles and invitations |

### `apps/web/src/app/docs/`

| File | What it does |
|---|---|
| `layout.tsx` | Our own header and footer around the API's documentation |
| `page.tsx` | The API's documentation, drawn from the description that the API itself sends |

### `apps/web/src/app/explore/`

| File | What it does |
|---|---|
| `layout.tsx` | The frame around Explore |
| `loading.tsx` | Explore while it searches: the filters from the address are there already, the results are blank |
| `page.tsx` | Searches on the server, chooses the title, and says whether search engines may list this page |

### `apps/web/src/app/explore/how/`

| File | What it does |
|---|---|
| `page.tsx` | How Explore decides which event stands first |

### `apps/web/src/app/forgot-password/`

| File | What it does |
|---|---|
| `page.tsx` | Asks for a mail with a link to a new password |

### `apps/web/src/app/greeting/[token]/`

| File | What it does |
|---|---|
| `page.tsx` | A performer's secret link. Hidden from search engines, and other sites never learn the address |

### `apps/web/src/app/invitations/[id]/`

| File | What it does |
|---|---|
| `page.tsx` | Accepting or declining an invitation to a team |

### `apps/web/src/app/login/`

| File | What it does |
|---|---|
| `page.tsx` | Sign-in for organizers. Buyers have their own page, `sign-in` |

### `apps/web/src/app/organizers/`

| File | What it does |
|---|---|
| `page.tsx` | The landing page for people who want to sell tickets |

### `apps/web/src/app/reset-password/`

| File | What it does |
|---|---|
| `page.tsx` | Choosing a new password after the mailed link |

### `apps/web/src/app/sign-in/`

| File | What it does |
|---|---|
| `layout.tsx` | Our own header and footer, because no store is around this page |
| `page.tsx` | Sign-in for buyers who did not come from a store |

### `apps/web/src/app/signup/`

| File | What it does |
|---|---|
| `page.tsx` | A new account for an organizer |

### `apps/web/src/app/tickets/`

| File | What it does |
|---|---|
| `layout.tsx` | Our own header and footer around "My tickets" |
| `page.tsx` | A buyer's tickets from all stores |

### `apps/web/src/app/tickets/stop/`

| File | What it does |
|---|---|
| `page.tsx` | The link in a "tickets are back" mail that stops these mails |

### `apps/web/src/app/welcome/`

| File | What it does |
|---|---|
| `page.tsx` | After sign-up: naming the store and choosing its address |

## Shared code

What two modules need lives here, and nothing here knows a module. Open `apps/web/src/common/services/api.ts` first, then `use-api-query.ts` and `use-action.ts` in the hooks folder. With these three you can read any page.

### `apps/web/src/common/components/`

Parts that are drawn. Three files look alike: `button.tsx` is the raised main button, `text-button.tsx` is for everything else one can press, `text-link.tsx` is a link inside a sentence. And `loader.tsx` is only the drawing of our loader, while `waiting.tsx` decides when it is shown.

| File | What it does |
|---|---|
| `add-to-calendar.tsx` | Two links that put an event into a calendar: a file, and Google Calendar |
| `amount.tsx` | A large amount of money that shrinks until it fits its column |
| `batch-list.tsx` | The price steps of a ticket, such as "Early bird", each with its state |
| `behind-the-demo.tsx` | Only in the demo: after a ticket or a refund, tells what is behind it and where to read more |
| `blank-text.tsx` | A grey bar where a word will stand |
| `bot-check.tsx` | Room for Cloudflare's check. Unseen until it wants to ask the person something |
| `button.tsx` | The raised main button and the link that looks like it, with a turning sign while it works |
| `cancel-order.tsx` | Button and question for cancelling an order that was not paid through Kataar |
| `capacity-bar.tsx` | A bar of small strokes: how much is sold, held and free |
| `check-chips.tsx` | Small pressable labels and larger cards, for choosing one thing or several |
| `connection.tsx` | Says "Updates live" or "Reconnecting" |
| `controls.css` | Look and place of lists, calendars and menus, also as a sheet from below on a phone |
| `controls.tsx` | The only door to lists, calendars, menus and explanations. Loads their code after the page and keeps their place |
| `copy-button.tsx` | Copies a text and says that it did |
| `create-event.tsx` | The link "Create event", the same everywhere |
| `dialog.tsx` | The question before something that cannot be undone. The keyboard starts on the button that changes nothing |
| `digits.tsx` | Gives each digit its own cell, so a clock does not shiver while it counts |
| `empty.tsx` | "Nothing here", with a drawing that tells why: none yet, nothing fits, all done, not allowed |
| `event-glow.tsx` | A soft light behind the page in the colour of the event's poster |
| `event-times.tsx` | When an event starts and ends and when its doors open, as short lines |
| `everywhere.tsx` | What stands once around all pages: messages, button names on hover, and sounds |
| `field.tsx` | Text field, text area and search field, each with a hint and our own words for a mistake |
| `file-field.tsx` | Choosing or dropping a file, how much of it is sent, and a way to stop |
| `headline.tsx` | A large title that finds the size at which it fits |
| `icons.tsx` | All our icons, drawn on one grid with one stroke |
| `lead-event.tsx` | The large event at the top of a store |
| `level-bars.tsx` | Four small bars that show how hard an outing is |
| `loader.tsx` | Our loader: a window in the shape of a ticket with posters passing by |
| `long-list.tsx` | A list that loads two more pages by itself and then offers "Show more" |
| `maps-link.tsx` | A link that opens a place in a map app |
| `messages.css` | Look and movement of the messages that slide in |
| `missing.tsx` | "We could not find this", with a way back, on an organizer's page |
| `moods.tsx` | The small ticket faces and signs that stand in messages |
| `logo.tsx` | The logo as drawing: the K alone, and with the name |
| `navigation-indicator.tsx` | Marks a pressed link at once and shows a strip of ink until the next page is there |
| `no-access.tsx` | Says that this person's role may not see something, and who may |
| `notice.tsx` | A message inside the page that stays, unlike a toast |
| `order-rows.tsx` | Orders as rows for the organizer, and the same rows blank |
| `outing-facts.tsx` | Level, length and age of an outing in one line |
| `page.tsx` | Width and margins of an organizer's page |
| `page-title.tsx` | The large title of an organizer's page |
| `panel.tsx` | A titled part of an organizer's page, its rows, and both of them blank |
| `poster.tsx` | A whole poster: art, name, date. Also a pile of posters for a series, and a blank one |
| `poster-art.tsx` | The seven drawings that a poster can have |
| `poster-picture.tsx` | The organizer's own picture on a poster. If it does not load, the drawn poster stays |
| `poster-shelf.tsx` | A title above a grid of posters |
| `print-tickets.css` | Hides everything but the tickets when they are printed |
| `print-tickets.tsx` | Prints an order's tickets without entry codes. Asks for the order again first, so a cancelled one is not printed |
| `query-provider.tsx` | The memory of answers around every page. Empties what is private when the API says "signed out" or "not allowed" |
| `queue.tsx` | A row of small strokes that shows how much time or room is left |
| `receipt.tsx` | A paper slip of money: sales, refunds, fee and tax, each explained |
| `save-event.tsx` | The heart that saves an event for later |
| `secret-once.tsx` | Shows a secret one time, until the person says they have saved it |
| `shell.tsx` | Header and menu for buyers, the footer under the page, and the link that jumps to the content |
| `shell-layout.tsx` | The same shell as a route's frame, for our own pages without a store |
| `show-card.tsx` | An event as a poster with name, place and price, for shelves and lists |
| `show-hero.tsx` | The top of an event's page for organizers: poster, name, how much is sold |
| `show-label.tsx` | The state of an event in one or two words |
| `show-row.tsx` | An event as one row in an organizer's list |
| `site-footer.tsx` | The foot of our own pages, as the lower half of a ticket, and the small one of a store |
| `sound-switch.tsx` | The switch for sounds on this device |
| `switch.tsx` | An on and off switch |
| `tabs.tsx` | Tabs that are links, so Back works and an open tab can be shared |
| `text-button.tsx` | Buttons and links without a raised body, a way back, and a button that asks first |
| `text-link.tsx` | An underlined link inside a text |
| `ticket.tsx` | The paper ticket with seats and entry code, and the same ticket blank |
| `tilt.tsx` | Lets a poster or ticket lean toward the mouse |
| `toast-card.tsx` | One message: its words, its clock, "Undo", and how it is swiped away |
| `toasts.tsx` | Which messages are on screen, when they hide, and what a screen reader hears |
| `video-player.css` | Look of the video player |
| `video-player.tsx` | Our own controls around the browser's video |
| `waiting.tsx` | Decides what is shown while something loads, and what when it did not |
| `zoom-buttons.tsx` | Plus, minus and "whole map" in the corner of a map |

### `apps/web/src/common/components/aria/`

Controls made with React Aria, a library that does the keyboard, the roles and what a screen reader hears. Only this folder may import it. Everybody else takes them from `apps/web/src/common/components/controls.tsx`.

| File | What it does |
|---|---|
| `copy-by-hand.tsx` | Shows a text already selected, for a browser that does not let us copy |
| `date-picker.tsx` | A calendar for one day, or for a first and a last day |
| `days-filter.tsx` | A short list of days, "This weekend" and so on, that can turn into the calendar |
| `drop.tsx` | What all of these share: the button, the popup, the menu, and its place on the screen |
| `help.tsx` | A question mark that opens a short explanation |
| `inline-select.tsx` | A choice that stands inside a sentence, as in Explore's title |
| `seek-bar.tsx` | The bar that shows and changes the place in a video |
| `select.tsx` | A list to choose from. Above 10 choices it has a search box |
| `suggest.tsx` | A search box with suggestions while somebody types |
| `time-picker.tsx` | A time that can be typed or chosen |

### `apps/web/src/common/constants/`

Fixed words and numbers. `looks.ts` names how things look, `progress.ts` names how far something has come.

| File | What it does |
|---|---|
| `account.ts` | Says "signed in" to buyers and "logged in" to organizers |
| `booking-fee.ts` | Kataar's fee, written as a percentage |
| `buttons.ts` | Names of second buttons, so that only the pressed one turns |
| `categories.ts` | Name and icon of each kind of event |
| `currency.ts` | The currency we sell in, INR |
| `day-names.ts` | "Today" and "Tomorrow" |
| `demo.ts` | Whether this is the demo without a server, and its two doors |
| `keyboard.ts` | Names of keys, and of the mouse as a pointer |
| `looks.ts` | Names of looks: tones of a button, shapes of a card, reasons for "nothing here" |
| `moods.ts` | Names of the faces and signs in messages |
| `order-filter.ts` | The states of an order that one can filter by, plus "refund refused" |
| `progress.ts` | Names of steps: an action, an upload, a video, a copy, a price step |
| `roles.ts` | Name and short description of each role in a team |
| `routes.ts` | Every address of our own site, in one place |
| `shelf-titles.ts` | The title of each shelf of Explore, for the page itself and for the organizer who reads where an event stands |
| `show-state.ts` | The states an event can be in, as an organizer sees it |
| `site.ts` | The addresses of our code and of the text about it |
| `sounds.ts` | What each sound is made of: tones, noise, and how the phone shakes |
| `time.ts` | India's time zone, and the last minute of a day |
| `visit.ts` | Words for visitors: how hard, what if it rains, indoors or outdoors |
| `web-url.ts` | The website's own address, for the server only |

### `apps/web/src/common/helpers/`

Plain functions. Most have a test beside them. Four are easy to mix up. `calendar.ts` counts whole days and knows no time zone. `wall-clock.ts` turns the clock on a wall into a moment and back. `when.ts` writes a moment the way an organizer chose. `event-days.ts` writes the dates of an event for buyers.

| File | What it does |
|---|---|
| `account-messages.ts` | Words after signing in, signing out and similar |
| `add-to-calendar.ts` | Writes the calendar file and the link for Google Calendar |
| `after-sign-in.ts` | Remembers for 15 minutes what somebody wanted to do before we asked them to sign in |
| `age.ts` | Who may come, in words |
| `announce-result.ts` | Decides what is said after an operation: done, refused, or "we could not tell" |
| `auth-message.ts` | Turns the codes of sign-in errors into plain words, and knows which need no message |
| `availability.ts` | Reads the live state of all seats and counts the free ones |
| `batch-text.ts` | The lines about price steps: what is on sale, what comes next |
| `blank-shimmer.ts` | Lets all blank bars glow together, however late each one appears |
| `bot-check.ts` | Sends a request again with the solved check, and knows the errors that ask for one |
| `calendar.ts` | Counts with days written as `2027-01-02`, without any time zone |
| `camera.ts` | The mathematics of moving and zooming a map |
| `capacity-bar.ts` | How many strokes of the bar are sold, held and free |
| `clamp.ts` | Keeps a number between two others |
| `drop-place.ts` | Whether a popup opens below or above, and how far the page must move for it |
| `early-press.ts` | Remembers a press that came before our code, and keeps the browser from sending forms by itself |
| `event-days.ts` | The dates of an event in words, for cards, titles and headings |
| `event-label.ts` | The kind of an event in words. A kind it does not know breaks nothing |
| `event-name-storage.ts` | Keeps the event name that somebody typed on the landing page, until they have a store |
| `event-options.ts` | Turns events into the choices of a filter |
| `featured-event.ts` | Which event leads, and what its button says |
| `field-problem.ts` | Our words for each mistake that the browser finds in a field |
| `focus.ts` | Moves the keyboard: to the page, to the first mistake, or back when its place is gone |
| `format.ts` | Money, counts, dates and plurals, the way they are written in India |
| `languages.ts` | Names of the languages an event can be in |
| `load-script.ts` | Loads a script of another company once, and can try again after a failure |
| `log-failure.ts` | Writes a failure to the console, once. The only file that may write there |
| `maps-link.ts` | The address that opens a place in a map app |
| `missing-addresses.ts` | Which of the addresses that the server needs are not set |
| `motion.ts` | Whether this person asked their device for less movement |
| `my-shows.ts` | Groups a buyer's tickets by event, and sorts them into coming and past |
| `never-changes.ts` | Lets React read what only the browser knows and what stays the same |
| `opens-elsewhere.ts` | Whether a press on a link opens a new tab, so that we do not react to it |
| `option-search.ts` | Searches a list without minding accents. What begins with the word comes first |
| `order-text.ts` | The state of an order and of its refund in words, and the question before cancelling |
| `payout-day.ts` | The day on which money is paid out, in words |
| `personal-storage.ts` | Clears what this browser remembers of a person when they sign out |
| `place-note.ts` | Puts the name of a button, with its arrow, beside the button |
| `poster-fit.ts` | How an organizer's picture lies on the poster: filling it, or whole with a border |
| `poster-seed.ts` | Turns an event's id into colours, a drawing and the size of the letters |
| `price-colours.ts` | The colour of each price on the seat map |
| `qr.ts` | Turns an entry code into the shape of a QR code |
| `query-string.ts` | Builds the part of an address after the question mark, without empty values |
| `seat-geometry.ts` | Where each seat stands, and which seat is under a finger |
| `seat-text.ts` | "C12", and all seats of an order in one line |
| `show-state.ts` | Works out the state of an event for its organizer, and the words for it |
| `sign-in-path.ts` | The addresses of the sign-in pages. Refuses to send anybody on to another site |
| `sound.ts` | Plays our sounds and knows when to be silent |
| `stadium.ts` | The blocks of an example cricket ground, for the landing page and a test |
| `standing-lines.ts` | Turns "3 standing" into three ticket lines |
| `tab-storage.ts` | Remembers something until the tab is closed. A browser that refuses breaks nothing |
| `toast.ts` | The list of messages: how long each stays, "Undo", and what survives a change of page |
| `tooltips.ts` | Shows the name of a drawn button when the mouse rests on it |
| `typed-time.ts` | Understands "7.42pm" and offers every quarter of an hour |
| `video-file.ts` | Checks a video before it is sent, and says what is wrong with it |
| `visit-text.ts` | The facts for a visitor in words: how long, where to meet, valid until |
| `wait-clock.ts` | Remembers when a wait began, so that two waits in a row look like one |
| `wall-clock.ts` | Turns a day and time at a venue into a moment, and back |
| `when.ts` | Writes a moment in the time zone and clock that the organizer chose |
| `wish-messages.ts` | Words after saving an event or asking to be told about it |

### `apps/web/src/common/hooks/`

A hook is a function that gives a React component something that lives longer than one drawing: an answer, a clock, a state.

| File | What it does |
|---|---|
| `use-account.ts` | Inside the dashboard: who is signed in, for which organization, and what they may do |
| `use-action.ts` | Runs a change: button busy, message after it, and old private answers forgotten |
| `use-api-list.ts` | Asks for a list page by page |
| `use-api-query.ts` | Asks for one answer and remembers it. Puts person and organization in front of every key in the dashboard |
| `use-bot-check.tsx` | Gives a form Cloudflare's check when the API asks for it |
| `use-field-problem.ts` | Catches what the browser finds wrong with a field and shows it in our words |
| `use-file-upload.ts` | Sends a file, says how far it is, and can stop |
| `use-has-elapsed.ts` | True once so much time has passed |
| `use-heading-focus.ts` | Puts the keyboard on the title of a page that just opened |
| `use-interval.ts` | Calls something again and again while it is switched on |
| `use-last-explore.ts` | Leads back to Explore as it was left: filters, place and opened pages |
| `use-live-availability.ts` | The live connection for free seats. Connects again after 3 to 6 seconds |
| `use-my-tickets.ts` | Asks for the signed-in buyer's tickets. Nothing while nobody is signed in |
| `use-passkey-support.ts` | Whether this browser can sign in with a passkey |
| `use-scrolled-past.ts` | Whether the page has been scrolled further than so many pixels |
| `use-server-time.ts` | The server's clock, and the seconds left until a moment |
| `use-signed-in.ts` | Sends somebody who is not signed in to the sign-in page, and back afterwards |
| `use-swipe-away.ts` | Follows a finger that pushes a message off the screen |
| `use-toast-exit.ts` | How a message leaves: by its clock, by Escape or by hand, and where the keyboard goes |
| `use-video-player.ts` | Runs a video: one at a time, and it stops when out of view |
| `use-wishes.ts` | Saved events and "tell me". Shown at once, and put back if the API refuses |

### `apps/web/src/common/services/`

Everything that leaves the browser or the server. Two files look alike: `fetch-public.ts` is for pages drawn on the server and turns "not there" into our page for that. `visitor.ts` stands below it and tells the API which visitor asks.

| File | What it does |
|---|---|
| `account.ts` | The question "who is signed in", and signing in, out, and changing the organization |
| `api.ts` | Every call to the API goes through here: time limit, cookie, and errors in words for people |
| `auth-client.ts` | The browser's half of Better Auth, for passkeys and sessions, with the same time limit |
| `fetch-public.ts` | Fetches public data while the server draws a page, once however many parts ask |
| `my-tickets.ts` | The question for a buyer's tickets, with the difference between their clock and ours |
| `passkeys.ts` | The question for somebody's passkeys |
| `sales.ts` | Questions of organizers about events, orders, sales and money |
| `send-file.ts` | Sends a file: asks for an address, puts it into storage, waits until it is checked |
| `team.ts` | The question for the team, shared by several modules |
| `turnstile.ts` | Loads Cloudflare's check and gets an answer from it, for at most 20 seconds |
| `visitor.ts` | Asks the API from our server and passes on the visitor's address, so each keeps their own limit |
| `wishes.ts` | Saved events and the lists of people who want to be told |

### `apps/web/src/common/types/`

Types say which shape a value has. They are gone once the site is built.

| File | What it does |
|---|---|
| `components.ts` | What the shared components are given |
| `event.ts` | Events as they arrive from the API, where a date is a text |
| `helpers.ts` | Shapes for the shared functions: points on a map, days, messages, posters |
| `hooks.ts` | Questions, answers and the options of the shared hooks |
| `services.ts` | Answers of the API that several modules read, uploads, and Cloudflare's script |
| `sound.ts` | The parts of a sound |
| `suggestion.ts` | A suggestion under a search box, and a group of them |
| `viewer.ts` | Who looks at the page: an address, or nobody |

## Stories

Stories that show several parts of the site at once: all icons, all sounds, all messages. The stories themselves are not listed. Nothing outside this folder may import from it.

### `apps/web/src/stories/`

| File | What it does |
|---|---|
| `icon-names.ts` | Every icon with the one meaning it has on the site |
| `stories.css` | The look of the story pages. Plain CSS, so that nothing of it gets into the site |

## Module `greeting`

A performer gets a secret link and records a short video for the people who bought tickets. This module is the page behind that link. Open `apps/web/src/modules/greeting/pages/greeting-page.tsx` first. The whole feature is in [Pictures, videos and greetings](../features/13-pictures-videos-greetings.md).

### `apps/web/src/modules/greeting/components/`

| File | What it does |
|---|---|
| `greeting-form.tsx` | Choosing the video, writing what is said in it, and sending it |
| `greeting-frame.tsx` | Width of the page and its title, which takes the keyboard at each step |

### `apps/web/src/modules/greeting/hooks/`

| File | What it does |
|---|---|
| `use-greeting-link.ts` | Loads what the link stands for, sends the video, and asks every 4 seconds while it is checked |

### `apps/web/src/modules/greeting/pages/`

| File | What it does |
|---|---|
| `greeting-page.tsx` | What the performer sees: the form, a thank you, or that the link is over |

### `apps/web/src/modules/greeting/services/`

| File | What it does |
|---|---|
| `greeting-api.ts` | The calls behind a greeting link. A refusal means that the link is over |

### `apps/web/src/modules/greeting/types/`

| File | What it does |
|---|---|
| `services.ts` | What the API says about a greeting link |

## Module `landing`

Two pages. The first page, `/`, asks what brings you here. The landing page, `/organizers`, shows Kataar to people who sell tickets, with a small sale that runs in the browser and never asks the API. Open `apps/web/src/modules/landing/pages/landing-page.tsx` first, then `sale.ts` in the helpers folder.

### `apps/web/src/modules/landing/`

| File | What it does |
|---|---|
| `first-page.css` | The look of the first page |
| `landing.css` | The look and movements of the landing page |

### `apps/web/src/modules/landing/components/`

| File | What it does |
|---|---|
| `choice-art.tsx` | The two drawings on the first page: one for buyers, one for organizers |
| `live-ticket.tsx` | A ticket whose code changes, and a button that shows why a screenshot is worth nothing |
| `opening.tsx` | The top: type the name of your event and watch its poster change |
| `room-zoom.tsx` | A stadium with a slider, from the whole ground down to single seats |
| `sale-counter.tsx` | Beside the example map: seats left, your hold with its clock, and paying |
| `sale-floor.tsx` | The seat map of the example sale, also usable with the arrow keys |
| `show.tsx` | Shares the typed name, its poster and the chosen seat with all parts of the page |
| `side-choice.tsx` | One half of the first page: its drawing, its button, and the demo when it runs |
| `visitor.tsx` | Knows whether the visitor has a store already, and offers to open it |

### `apps/web/src/modules/landing/constants/`

| File | What it does |
|---|---|
| `example-house.ts` | The example hall: 98 seats, prices, 20 seconds to pay, at most 4 seats |
| `sale.ts` | Fixed words of the example sale and of the two sides of the first page |

### `apps/web/src/modules/landing/helpers/`

`stadium.ts` decides where the seats are. `stadium-drawing.ts` paints them.

| File | What it does |
|---|---|
| `organization.ts` | Which of somebody's organizations the button opens |
| `sale.ts` | The rules of the example sale as one plain function: what was, what happened, what is now |
| `seat-name.ts` | The name of a seat in the example hall |
| `stadium.ts` | Places all seats of the example ground and counts them |
| `stadium-drawing.ts` | Paints the ground on a canvas, as blocks from far away and as seats from near |

### `apps/web/src/modules/landing/hooks/`

| File | What it does |
|---|---|
| `use-demo-entry.ts` | Signs a visitor in as one of the demo people. Only when `pnpm demo` runs |
| `use-example-code.ts` | The changing code of the example ticket |
| `use-example-sale.ts` | Runs the example sale: the clock, the made-up buyers, and your presses |
| `use-show-name.ts` | The typed name, the examples before it, and the short pause before the poster changes |
| `use-visible.ts` | Whether a part of the page is on screen, so that nothing runs unseen |

### `apps/web/src/modules/landing/pages/`

| File | What it does |
|---|---|
| `first-page.tsx` | `/`: "I want tickets" or "I run events" |
| `landing-page.tsx` | `/organizers`: all parts of the landing page in their order |

### `apps/web/src/modules/landing/types/`

| File | What it does |
|---|---|
| `components.ts` | What the parts of the landing page are given, and the shapes of the stadium |
| `helpers.ts` | The state of the example sale, and everything that can happen in it |
| `landing.ts` | The two sides, buyer and organizer, and the demo people |
| `pages.ts` | What the first page is given |

## Module `store`

The page of one organizer, such as `/rang-bhavan`: one event large, the others on shelves. Open `apps/web/src/modules/store/pages/store-page.tsx` first.

### `apps/web/src/modules/store/helpers/`

| File | What it does |
|---|---|
| `shelves.ts` | Decides which event leads, which are on sale, and which are closed |

### `apps/web/src/modules/store/pages/`

| File | What it does |
|---|---|
| `store-page.tsx` | The store page, drawn on the server |

### `apps/web/src/modules/store/services/`

| File | What it does |
|---|---|
| `fetch-store.ts` | Fetches a store by the name in its address, once for each page |

### `apps/web/src/modules/store/types/`

| File | What it does |
|---|---|
| `helpers.ts` | The leading event and the two shelves, "on sale" and "closed" |
| `store.ts` | A store as the API sends it |

## The demo's popup and strip

Only in the build of the demo without a server (`docs/decisions/phase-8.md`, D10).

### `apps/web/src/modules/demo/`

| File | What it does |
|---|---|
| `demo.css` | How the people in the popup's drawing move up |

### `apps/web/src/modules/demo/components/`

| File | What it does |
|---|---|
| `demo-notice.tsx` | Decides when the popup opens, and draws the strip at the top with its way out |
| `queue-drawing.tsx` | Our servers, waiting in the queue |
| `welcome.tsx` | The popup itself |

### `apps/web/src/modules/demo/constants/`

| File | What it does |
|---|---|
| `demo.ts` | The words of the popup for each side, and the two cookies that remember what was closed |

### `apps/web/src/modules/demo/helpers/`

| File | What it does |
|---|---|
| `read-notice.ts` | Reads from the cookies whose popup is due, and whether the strip was closed |

### `apps/web/src/modules/demo/types/`

| File | What it does |
|---|---|
| `demo.ts` | The words of a popup, and what the notice gets |
