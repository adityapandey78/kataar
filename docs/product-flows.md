# Product flows: buyer side and organizer side

Written 2026-12-23, revised the same day after the first person used it. For the people building the screens and the API.
**P0** is built now, **P1** is next. Both are listed in section 8. Everything before section 8 is P0, except 3.8 to 3.12 and what
belongs to them: the business tools, part 3 of Phase 4.

## 0. Rules for every screen

- **Two sides, one house.** Buyers and organizers never share a page, a header or a menu. The first page `/` asks which side
  somebody wants. Besides it only two links lead across, both for whoever is not signed in or has read to the end: "Sell tickets" in the header and one list of the footer (D30 in `docs/decisions/phase-5.5.md`). Same type, posters, strokes and dark ground on both sides.
- **Dark first.** The organizer app defaults to dark. Light and "follow device" stay in Preferences.
- **Pink:** for buyers, "yours" or "act". In the organizer app, only a seat being bought right now. Organizer buttons stay ink on paper.
- **Amber** (`alert`) is for "few left", "needs you", a lost connection and form errors.
- **"Updates live"** is an ink lamp with a halo, on both sides, and has no colour of its own. It sends out light as long as news arrives by itself.
  When news stops it becomes an amber sign for no connection and "Reconnecting". Nothing shows until the first answer.
- **The mouse over a venue map** shows what a click does: a hand on a seat that can be picked and on a standing section, a magnifier where it goes closer, an open hand
  where the map can be moved, and "not allowed" on a seat that is taken.
- **The house line** is the chart for places, and `DayStrokes` (section 7) the one for days. The listing check (3.3) counts its points with the same strokes. No others. The house line is
  the `Queue` strokes, tall for sold, pink for being paid for, short for free. Counts always stand
  beside it as text. A house with more places than strokes is drawn in proportion. In the organizer app it stands up once, when it arrives.
- **The queue picture** (2.4.2) is made of the same strokes, for buyers who wait. It is no chart: each stroke is a person ahead of them.
- **The category drawing** is their third use: a sound level for music, a ridge for outdoors, above the list of one category on Explore. It moves into its shape once, the way that thing does. It means nothing and says nothing to a screen reader. Never beside a number, and never on an event, an order or in the waiting room.
- **Words:** the interface says **event** on both sides, because it now covers workshops and matches too. Change "show" to "event" (the noun
  only) wherever a screen still says it. Addresses stay as they are: `/dashboard/shows`.
- **Words for waiting:** the **waiting room** is the feature, the **queue** the order in it, a **turn** the time to choose. Kataar means queue. Never line, slot or admission.
- **No browser controls.** Every select, date, time and question uses the components of section 7.
- **Times:** event times, and when sales open, in the venue's timezone (`formatDayTime`), everything else in the person's (`formatWhen`).
- **An event is over** 12 hours after it ends (`SHOW_OVER_AFTER_HOURS` in `packages/shared`), or after it starts if nobody said when it ends. Events run late, and people still need
  their ticket.
- **An event of several days** shows its first and its last day on cards and rows, "Sat 2 to Sun 3 Jan", and "Until Sun 14 Feb" once it runs. Its page and its tickets say every time there is, line by line:
  "Sat 2 Jan 2027, 12 noon", "to Mon 4 Jan 2027, 1:00 am", "Doors open 11:00 am". A night belongs to the day it began until 6 in the morning. The forms of a date are in `docs/listing/content.md`, 5.1.
- **While something loads,** its place is there from the start and nothing below it moves when it arrives. Words are quiet bars, as long as the words will
  be. A poster is a blank sheet with crop marks and a strip of the posters' inks; a ticket is one with nothing on it. Headings, labels and filters that are known are never drawn as bars.
  Never an invented name, picture, price or code, and no button that does nothing. An event's drawn poster and light are known from its address, so they are never blank.
  - All blank parts glow together: one slow light crosses the page every 2.6 seconds, with a rest in between.
  - **Where nothing is known yet,** not even the layout, our loader stands alone in the middle of the page or of the box that waits: a window in the shape of a ticket, with our poster patterns
    passing behind it. One on a screen, and never blank parts after it. After 2 seconds it says "Getting {what}".
  - Nothing shows for the first 400 ms, counted from the press, so a fast answer does not flash. After 8 seconds the page's main part says "Still getting {what}. This is taking longer than it
    should." After 20 seconds it becomes an error with "Try again". With reduced motion everything stands still. A change (buying, saving) is never given up by us, because nobody would know whether it happened.
- **A pressed link answers at once.** A poster stays lit while the others go dark, a tab takes its line, a button stays down, any other link fades. After 300 ms the inks of the next sheet hang from
  the top edge of the window until the page is there. Filters on the same page answer in place instead.
- **When something did not load,** that part says "{What} did not load. {Why}" with "Try again", and the rest of the page goes on. The button says "Trying again" while it does, and the page tries by
  itself once the connection is back. Not being able to ask who somebody is never counts as signed out: they stay where they are.
- **A page that was opened before** stands there at once with what it said last, and asks again. If that does not work, it says so above what it remembers, and "Try again" stands beside it. After a change
  nothing old comes up again. A form never starts from memory. Nothing is written to the device.
  When somebody else signs in in another tab, or the session is over, the dashboard finds out as soon as it is looked at again, and shows nothing of the one before.
- **A long list** goes on by itself twice, a little before its end is on screen. Then "Show more", so that the foot of the page can be reached. If the next page does not come, the reason stands above "Show more", the
  rows stay, and nothing asks again until somebody presses. How many are shown is read out, and after a press the keyboard goes on at the first new entry.
- **When there is nothing,** the title says so, one sentence says what puts something here, and at most one button leads there. A queue of 40 strokes shows why at a glance: all low for nothing yet,
  a gap in the middle for nothing that matches, all tall for nothing left to do, tall behind a rope for not yours to see. On the first visit to My tickets and in a store without events a blank ticket
  or a blank poster stands there instead.
- **A poster** is a sheet of 4 to 5. The organizer's own picture is never cut, and nothing is printed over it: one of nearly this shape is the whole sheet, any other lies on the sheet that we draw for the event, and one that is too
  small for a page keeps its own size. Without a picture, or when it does not come, the drawn sheet has the name on it. Tickets, the queue and the lists on Money show the drawing, because there it is only a sign to know the event by.
- **Icons** are our own set (`common/components/icons.tsx`), and one drawing means one thing everywhere. They stand to the left of the words, 20 px beside text and in buttons, 16 px in chips, filters and small
  text, 24 px beside facts and headings. The words or the button's label always say it all, because icons are not read out. While a button works, the spinner takes the icon's place. Empty places,
  "Whole venue" and "Updates live" have none.
- **A wrong field** says so under itself when the form is sent, with our own words and never in the browser's box: what to do, in amber, with the sign for a note. All wrong fields say it at once and the first has the
  keyboard. The words go as soon as they are no longer true, nothing new is said while typing, and the line stays, so that the button does not move.
- **Sounds** are soft keys and ticket paper, barely there, and answer a press: a raised button or a switch, a seat taken or given back, no further at the ticket limit. Four mark what somebody waited for:
  seats held, tickets yours, an event or its sales opened, your turn. Never for typing, links, tabs, menus, failures, refunds or cancellations, in a hidden tab, over an entry code or while the
  payment window is open. A sound never says what cannot also be seen. The switch "Sounds" is in both account menus, and at the foot of every page without one. It belongs to the
  device: on with a mouse, off on a phone until it is asked for, because a phone set to silent may still play them.
- **Permissions:** hide what a person may not do. A page opened by its address says which permission is missing. The API still refuses.

**Event state**, one helper, first match wins:

| State | Rule | Label |
|---|---|---|
| Draft | `status = draft` | Draft |
| Over | `startsAt` + 12 h has passed | Over |
| Started | `startsAt` has passed: buyers can no longer buy online | Started |
| Closed | `status = closed` | Sales closed |
| Opens later | `salesOpenAt` is still ahead | Opens 2 Jan, 12 noon |
| Sold out | `available = 0` and `held = 0` | Sold out |
| All taken | `available = 0` and `held > 0` | All taken, 6 being paid for |
| Nearly gone | `available` is at most 10% of `capacity` | 5 left |
| On sale | the rest | On sale |

"Selling now" is extra to the state: the event is not over and `held > 0` or `soldLastHour > 0`.

**Categories**, in this order everywhere (`EVENT_CATEGORIES`): Music, Nightlife, Comedy, Theatre, Dance, Sports, Outdoors, Festivals, Workshops, Food, Talks, Exhibitions, Other.
An organizer chooses one of 62 **types**, such as Trek or Garba, and the category follows from it (`packages/shared/src/constants/event-types.ts`). Seven types
are found under a second category too: Garba under Festivals and Dance. "Something else" is Other, which has no chip: such an event is under All and in the search.
On one event the label is its type in the singular: Trek, Garba night. Without a type it is the category: Festival, Workshop, Talk.

**Addresses**

| Address | Side | Page | |
|---|---|---|---|
| `/` | both | First page | rebuilt |
| `/explore` | buyer | All events on sale | new |
| `/explore/outdoors`, `/explore/festivals` | buyer | Outings by weekend, festivals by month | section 2.3 |
| `/explore/how` | buyer | How we order events | new |
| `/tickets` | buyer | My tickets | exists |
| `/tickets/stop#<code>` | whoever has the link from our mail | No more mails about tickets that come back for one event | exists |
| `/sign-in` | buyer | Sign in | exists |
| `/<store>`, `/<store>/events/<id>`, `/<store>/checkout/<holdId>`, `/<store>/tickets/<id>` | buyer | One organizer's store, and buying | exists, new header |
| `/organizers` | organizer | What Kataar does for organizers | the old landing page, moved |
| `/login`, `/signup`, `/welcome` | organizer | Log in, open a store | exists |
| `/dashboard/*` | organizer | The app | exists |
| `/dashboard/shows/new` | organizer | Create event | new |
| `/dashboard/shows/<id>/edit` | organizer | Change a draft | new |
| `/dashboard/shows/venues`, `/dashboard/shows/venues/new`, `/dashboard/shows/venues/<id>` | organizer | Venues and their maps | new, 3.13 |
| `/dashboard/money/payouts`, `/dashboard/money/payouts/account` | organizer | Payouts, and where they go | new, 3.8 |
| `/dashboard/money/report` | organizer | Sales report | new, 3.9 |
| `/dashboard/settings/developers`, `/dashboard/settings/developers/webhooks/<id>` | organizer | API keys and webhooks | new, 3.10, 3.11 |
| `/dashboard/settings/activity` | organizer | Who did what | new, 3.12 |

No store can take these addresses (`packages/shared/src/helpers/store-slug.ts`). Reserved for later as well: `activities`, `artists`, `buyers`, `categories`, `checkout`, `cities`, `collections`, `create`, `discover`, `festivals`, `orders`, `organizer`, `outdoors`, `performers`, `picks`, `series`, `shows`, `venues`, `weekend`.

## 1. First page (`/`)

**Question:** are you here to buy, or to sell? **Permission:** none. One screen, no scrolling on a wide screen, and on a phone both
choices are visible without scrolling at 390 x 844.

| Order | Block | Exact content |
|---|---|---|
| 1 | Wordmark | Kataar. No navigation, no header links |
| 2 | Heading | "What brings you here?" |
| 3 | Buyer choice | "I want tickets". "Find something to go to, and keep every ticket in one place." One button |
| 4 | Organizer choice | "I run events". "Create events, watch the seats sell, and look after your orders." One button |
| 5 | Last line, small | "New to selling tickets? See what Kataar does for organizers", to `/organizers` |

Nothing else: no "Name your show", no posters that look like events to click, no demo store button. The two choices have equal weight.

**Buttons**

| Who is looking | Buyer button | Organizer button |
|---|---|---|
| Signed out, or the account request failed | "Continue as a buyer", to `/sign-in?next=/explore` | "Continue as an organizer", to `/login?next=/dashboard` |
| Signed in, no organization | "Continue as {name, or email}", to `/explore` | "Start selling tickets", to `/organizers` |
| Signed in, has an organization | "Continue as {name, or email}", to `/explore` | "Open {active organization}", to `/dashboard` |

Signed in, one more line under block 5: "Signed in as {email}. Sign out". The page never forwards anyone by itself. It is drawn as signed out
and changes in place when `GET /v1/account` answers, so `/sign-in` and `/login` must pass a signed-in person straight on to `next`.

**In the demo** (only when `pnpm demo` sets the `NEXT_PUBLIC_DEMO_*` values) the one button of each choice is the demo entry, and the button of
the table above becomes an underlined link below it. Signed out, that link reads "Use my own email".

**In the demo without a server** (`DEMO=1`) each choice has that one button and nothing below it: nobody has an email address of their own there.

| | Button | Leads to | Small text under it |
|---|---|---|---|
| Buyer | Enter as Asha, demo buyer | `/explore` | Tickets, a refund and seats on hold are already there. |
| Organizer | Enter as Meera, demo organizer | `/dashboard` | Owner of Rang Bhavan Presents, with events, orders and money. |

- Pressing it signs in with the password and loads the target afresh, whoever was signed in before. If that person is already signed in, it
  only opens the page and leaves out its link.
- **Loading:** the pressed button shows it is working, the other is disabled. **Error:** the sign-in message under the pressed button, both usable
  again. **Empty:** cannot happen.

**Phone order:** as in the table. **Primary action:** the two buttons, both ink on paper, so that neither shouts louder.

### 1.1 For organizers (`/organizers`)

The old landing page, moved whole except for these changes. **Question:** why sell with Kataar? **Permission:** none.

| Order | Block | Change |
|---|---|---|
| 1 | Header | "Kataar" to `/`, "Log in" to `/login`, "Open your store" to `/signup`. "My tickets" goes. Signed in with an organization: only "Open {organization}" to `/dashboard` |
| 2 | Opening, with "Name your show" | Label becomes "Name your event". What is typed waits in this tab, and is the name in the first "Create event" form opened after signing up. Main button "Open your store" to `/signup`, second "See a sale" to `#sale`. The demo store button goes |
| 3 | Doors | Removed. They are the first page now |
| 4 | Sale, ticket, room | Same |
| 5 | Closing | "Open your store" only |

Signed in without an organization, "Open your store" leads to `/welcome`. On `/welcome` the way out becomes "Not here to sell? Go back", to `/`.

## 2. Buyer flow

```
/  ->  /sign-in  ->  /explore  ->  /<store>/events/<id>  ->  /<store>/checkout/<holdId>  ->  the ticket
          |             ^   |              |                                                     |
          |-- look around   |              |-- Back to Explore, with the same filters            |
                            |-- /tickets  <------------------------------------------------------|
```

**Browsing needs no login: yes, open to all.** Organizers share links, search engines read them, and the API is public. The first page
still leads through sign-in, because the seats a buyer holds need a name, and the account shows their own things. Someone who does not want to
yet uses "Look around first". Login is asked again only where something needs a name: at "Hold tickets", at the heart, and at "Tell me if tickets come back". What was picked or pressed is still there afterwards.

**This replaces an older decision.** `docs/product-proposal.md`, section 6, rejected a list of all events. The user has decided otherwise. Every
published event is listed; letting an organizer keep one off the list is P1.

### 2.1 Header, on every buyer page, stores included

| Place | Content |
|---|---|
| Left | On `/explore`, `/tickets`, `/sign-in`: the logo, to `/explore`. On a phone only the K. In a store: the store's name, to `/<store>` |
| Right | "Explore", "My tickets" (always `/tickets`), then the account button, or "Sign in" when signed out. Signed out on a wide screen also "Sell tickets", to `/organizers`. In a store without "Sell tickets". In a checkout only the account button. On `/sign-in` only "Explore" |
| Account menu | Email, the switch "Sounds". Then "Sign out", which leads to `/` |
| Phone | Same, without icons, and with "Tickets" for "My tickets". In a store without "Explore". A long store name is cut, the links never are |

- The current page's word is marked. Signed out, "My tickets" leads to `/sign-in?next=/tickets`.
- The "{organization}, backstage" link goes. Someone who also sells gets one line in the menu, "Switch to selling", to `/`. The organizer menu has
  "Switch to buying", also to `/`. In the demo Asha has no organization, so she never sees it.
- The store wallet `/<store>/tickets` keeps working for old links, but nothing leads there except its own tickets.
- **Footer** on our own pages, except `/sign-in` and the page behind a performer's link, which have the small one of a store. It is the lower half of a ticket: the logo, "Every event on Explore sells its tickets on Kataar. So the price is the real one, and "Few left" is a count and not a push.", then three lists.
  "Going out": Find an event, This weekend, Free events, Your tickets, How we order events. "Putting on a show": How selling works, Open your store, Log in as an organizer, API for your software. "Kataar": See the code on GitHub.
  Under them "Kataar (कतार) is Hindi for queue. You have reached the end of this one." and the switch "Sounds".
- Footer in a store: the K and "Ticketing by Kataar", to `/explore`. In the dashboard: the K, "How we order events" and "API for your software".

### 2.2 Sign in (`/sign-in`)

As it is, with: `next` accepts `/explore` (the default) and `/tickets`, and keeps the query. Under the form: "Look around first", to `next` when that is
Explore, else `/explore`. Last line: "Your tickets are kept under this email address."

### 2.3 Explore (`/explore`)

**Question:** what can I go to? **Permission:** none. **Data:** `GET /v1/discover`; signed in also `GET /v1/account/tickets`. First page of results
rendered on the server, so links and search engines work.

| Order | Block | Exact content |
|---|---|---|
| 1 | Title | A sentence whose words can be pressed: "What's on across India, any day", "Comedy in Pune, this weekend", "This weekend in Pune, all events". What is not set stands last, in grey. Under it one sentence about the category, or the dates that "this weekend" means |
| 2 | What a word opens | "What would you like to do?": the categories with events here, the fullest first, each with its count. "Which city?": a box "City or suburb", then the cities with events. "When?": the usual days, or a calendar. On a phone a sheet from below |
| 3 | Search and "Filters" | Box with the placeholder "Artist, event or place". While typing, pages are suggested under it: "Kinds of events", "Cities", "Events", "Artists" (a name searches for it, because nobody on stage has a page yet), "Organizers", and last "Search for "{word}"". On a phone they take all the room over the keyboard. "Filters" holds the price, the language, the place, whether it is for children and the order, and shows how many are set. Both stay at the top while scrolling |
| 4 | Kinds | "All events", then the categories with events here, each with its picture, always in the same order. One row to push on a phone. Left out when nothing is on |
| 5 | Types | Only in a category, once two of its types have three events: "All outdoors", "Treks and hikes", "Camping" as words. Beside them the category's drawing |
| 6 | Count | "588 events in 73 cities, soonest first". Beside it what is set under "Filters", each with a cross, and "Clear all" from two on. With shelves on the page also "Everything, by date", which jumps to the full list |
| 7 | Yours | Only signed in, and only with no filter or search set. One slim row: seats on hold first ("{event}, {n} tickets on hold, {countdown}", "Finish paying"), otherwise the next ticket ("Next: {event}, {date}, {venue}", "Show ticket"). Nothing to show: no block |
| 8 | Shelves | Only when nothing is set but a city. First "This weekend", a column for each day, with "See all 71". Then those of the table below. A shelf with fewer than four events is left out, and no event stands on two |
| 9 | Results | By date: under their days, "Today", "Tomorrow", then "19 Saturday January". Six for each day, then "See all 38 on Saturday". By price or newest: cards, 4 to a row on wide, 3 on medium, 2 on a phone |
| 10 | More | A long list (section 0) |
| 11 | Foot | The footer (2.1), with "How we order events" |

**The shelves,** from the top. "See all" leads to the whole list. From 50 events on all of them, and from 8 on the tiles and five: "This weekend", "Picked by Kataar", "Under ₹500", "For children" and "New this week" (D29):

| Shelf | Under the title | How it looks |
|---|---|---|
| This weekend | The dates | A column for each day, one large event and the others beside it. With one day left, a row of posters |
| Picked by Kataar | "Chosen by a person. Nobody paid for it." | One large event, posters under it |
| Under ₹500 | "The cheapest ticket, with the booking fee already in it" | Lines with the price on a stub |
| For children | "Made for them. You may enjoy it too." | Posters |
| By city, or in a city By kind | "Where most is on", "What there is most of here" | Tiles with the number of events, eight at most and six on a phone |
| Next weekend | The dates | Lines with the day on a stub |
| New this week | "Went on sale in the last 7 days" | Posters |
| Festivals | "Book the train before it is full" | Lines with the date on a stub |
| Under the open sky | "Treks, runs and more" | Posters |
| In {language}, only in a city | "Where nobody has to translate" | Lines |

**A city with 1 to 7 events** has only the city in its title, and under it "5 events in Guwahati, soonest first. More from other cities below." No search, kinds or shelves. The next event stands large, the others under their days, and at the end "Elsewhere in India" with
"See every city". "Filters" shows from 12 events on, or when one is set. The rules of the shelves are in `docs/decisions/phase-5.5.md`, D20 and D29.

**Outdoors** (`/explore/outdoors`, or with a city: "Outdoor activities near Pune, any day"). Under the title "Each card says how hard it is. Please believe it.", and four buttons: "For everyone", "Easy", "Needs fitness", "Needs experience", each with its strokes. A press narrows the list and shows the sentence that says what the word asks of somebody.
The list stands by weekend, "19 Weekend, Sat 19 and Sun 20 Jan", and what is on in the week under its day. A card says how hard, how long, from which age, and "Meet at Fort Gate, Pune, 5:30 am". An outing that does not say how hard it is and what happens in bad weather is on Explore, and not here (D25).

**Festivals** (`/explore/festivals`): from six festivals on the list stands by month, across India, and the title says "any month". Beside each festival stands its month as 28 to 31 strokes, its own days tall and weekends half high, and a second strip when it goes on into the next month. "Which month?" offers the months with festivals. With fewer than six it is a page like every other category.

**Primary action:** opening an event. No pink button on the page except "Finish paying".

**Filters and the address.** Every filter is in the address, so Back, reload and sharing work: `/explore/pune/comedy/this-weekend?sort=price`. Defaults are left out. Unknown values behind the `?` are ignored, and an unknown word before it is a page that
does not exist. Every other way to write a list leads to its one address (`docs/decisions/phase-5.5.md`, D17).

| Filter | Choices | In the address | To the API |
|---|---|---|---|
| Search | free text, 80 characters at most | `q=` | `q` |
| Category | All events, and those of the twelve that have events | `/music`; `category=other` | `category` |
| Kind | No choice in the title. From a suggestion or a link | `/garba` for festivals, else `type=treks` | `type` |
| City | "Across India", then `counts.cities` from the answer. Typing finds every city we know, also by a suburb, another name or its state | `/jaipur`; a city that only its organizer knows `city=Hampi+Bazaar` | `city` |
| When | Any day, Today, Tomorrow, This weekend, Next weekend, Next 7 days, Choose dates | `/today`, `/tomorrow`, `/this-weekend`, `/next-weekend`, `/next-7-days`, or `from=2027-01-10&to=2027-01-12` | `from`, `to` as moments; `to` is the start of the day after |
| Price | Any price, Free, Up to ₹500, Up to ₹1,000, Up to ₹2,500. Only those that leave something out here | `/free`, or `price=500`, `1000`, `2500` | `maxPriceMinor`: 0, 50000, 100000, 250000 |
| Language | Any language, then those spoken at something here. Left out when there is only one, and for outings | `language=mr` | `language` |
| Children | For anybody, For children. Only where it leaves something out | `children=yes` | `forChildren=true` |
| Place | Any place, Indoors, Outdoors. Only where it leaves something out | `setting=outdoors` | `setting` |
| How hard | The four buttons of Outdoors | `level=easy` | `level` |
| Picked by Kataar | No choice. From "See all" on its shelf | `picked=yes` | `picked=true` |
| Sort | Soonest first, Lowest price first, Newly added | `sort=price`, `new` | `sort` |

- Days are days in India (`Asia/Kolkata`), whatever the device says. The weekend is Saturday and Sunday; on a Sunday it is what is left of today.
- A filter applies at once, and a search with Enter. Both add a step for Back. While somebody types only the suggestions change (D18).
- The search looks for every word: in names of events, venues, cities and stores, for cities by all their names, and for what an event is ("dandiya"). `docs/decisions/phase-5.5.md`, D16.
- "Place" is covered by City and by search, which matches venue names. A venue's name on an event page leads to `/explore?q={venue}`.
- The cursor is not in the address. Changing any filter starts at the top.

**Result card**, one link over the whole card, to `/<store>/events/<id>`:

| Line | Content |
|---|---|
| Poster | 4:5. The organizer's own picture, or else ours with the name on it (section 0). What it is as a small label (section 0). On its upper right corner a heart, which is a button of its own and opens nothing: "Save", and full once it is saved |
| 1 | Name, at most 2 lines |
| 2 | "Sat 10 Jan, 7:30 pm" |
| 3 | "{venue}, {city}"; without a city only the venue |
| 4 | "From ₹900", always with "From", or "Free" |
| 5 | "by {store}", quiet |
| 4, before sales open | "From ₹900", and beside it "Opens 2 Jan, 12 noon" in ink, in place of "Few left". The poster keeps its colour. The same on store pages and under My tickets |
| State | `left = few`: "Few left" in amber. `left = none`: "Sold out" in place of the price, poster in grey. It stays in the list and still opens, because places come back |

**States**

| State | What is shown |
|---|---|
| Loading | On opening: heading, search, filters and the row with every category stand there at once, and eight blank sheets where the posters will be. Nothing can be pressed or typed until the events are there, because the page that brings them would lose it. After a filter: old results stay, dimmed, the count says "Looking", and no blank sheets |
| Nothing matches | Why, and the way out: "Nothing for "raga" in Pune", "But 3 events in other cities.", "Look in every city". "Nothing under Food in Pune right now", with what else there is. "A quiet Wednesday in Pune", "See any day". When several things stand in the way: "Nothing with these filters", "Tap one to take it away.", and each with a cross. All of them in `apps/web/src/modules/explore/helpers/empty-result.ts` |
| A city nobody knows | "What's on somewhere", "We do not know this city yet", "See every city". What the address says is not repeated in the title |
| No events at all | "Nothing on sale right now", "An empty stage. New events show up here as organizers add them." |
| Error | The message and "Try again" where the results were. Filters stay as set |
| No suggestions come | Only "Search for "{word}"", without a word about it |
| "Yours" or the shelves fail | Left out without a word |
| "Show more" fails | Message beside the button, results stay |

**Phone order:** 1 to 7. Every word of the title and "Filters" open as sheets from below. The search and "Filters" stay at the top while scrolling.

### 2.4 The event page and the way back

`/<store>/events/<id>` stays as it is, with these additions:

- Above the title: "Back to Explore", to the last Explore address with its filters (kept in `sessionStorage`), shown once Explore was opened in this
  tab. It goes back in the browser's history where it can, so the list opens at the same place, with every page that was opened.
- Under the title: category, then "{venue}, {city}".
- After date and venue: "About", with `description`, line breaks kept, plain text only, folded after 6 lines with "Read more". No description, no heading.
- **An event on several dates** has "Choose your date" under the one date, or "Choose your Saturday" when all of them are one: a small ticket for each, "Sat 2 Jan", with what is left on it, in a row that can be pushed sideways, and "All {n} dates" for a long one. The page belongs to the date in its address, and choosing another changes it in place, with the tickets
  that were picked. If the other date has fewer places, it says so: "Sat 9 Jan has fewer places left", "1 of your 3 places is still picked. Choose others, or another date." Two times on one day are chosen after the day, under "Choose a time". A date that does not load leaves the page as it was.
  A date at another venue says "Tue 22 Jan is at another venue", and nothing is picked. Under the dates stand the season passes, each an event with a page of its own. `/<store>/series/<id>` leads to the next date with places: the address for a printed poster.
- After "About": **the video**, if there is one. Its still picture with one button, "Play, 0:42". Nothing loads and nothing plays before that is pressed. Then our own controls: play and pause, where it is, the time, sound, full screen. It pauses when it leaves the screen, when the tab is hidden and when another one plays. Under it "What is said", folded, if the organizer wrote it down. It does not come: "This video did not load. Check your connection, then try again.", with "Try again".
- After that: **"A greeting"**, or "Greetings", each with the performer's name and the same player. Greetings of a series stand on every date that names their performer. With a waiting room, video and greetings stand after the places, as "About" does.
- Under them, if the organizer gave either: "From 18 years. In Hindi and English", in one line, because it decides whether to read on.
- After about: **"On stage"**, the performers in the order of the bill, each with a picture or a small drawn sheet, the name, and what they do. From seven names on six stand there, and "Show all 12 names" opens the rest. Left out when nobody is named.
- **Outings, classes and exhibitions** say more. Under date and venue an outing has its level in strokes, how long it takes and the youngest age, and from "Needs fitness" on "Trouble with heart, lungs or knees, or pregnant? Ask your doctor and the organizer before you book." An exhibition has "Open" with its hours and "One ticket, any one day you like."
  "Good to know" begins with "Meet at", "Be there at" ("5:30 am. We leave on time."), "Back by", "How hard" ("Who it is for" for a class), "Included", "Not included", "Bring" and "If the weather is bad". What its organizer did not say is left out. A pass for several dates has no "Be there at", no "Back by" and no hours: its times are those of the first and the last.
- After the sections: **"Good to know"**. Age ("From {n} years" or "All ages"), language, "Getting there" (venue, address, "Open in Google Maps") and "Gates", each with whom it lets in, its note and its own link.
  Then "Terms" in the organizer's words, folded after 6 lines like "About".
- Google Maps opens in a tab of its own, with directions to the coordinates, or to the name and the address when there are none. Google hears nothing before somebody presses it.
- Then, small: **"Supported by"**, the sponsors. One with a page of its own is a link to it in a new tab, marked as paid for (`rel="sponsored"`).
- Last on the page: "Sold by {store}. See everything they sell", to `/<store>`, and under it who that is: legal name, address, email, phone and GSTIN, once the organizer has filled them in (Settings, Organization, "Who sells").
- Below that, quietly: "Report this event". It opens a sheet, "What is wrong with it?", with five reasons, "What did you see?" and "Your email, if you want an answer. The organizer never sees it." Nobody has to sign in. What was typed stays when the sheet is closed or the report does not go out. Then "Thank you. A person reads this."
- **Stopped by Kataar:** in place of everything about buying stands "You cannot buy tickets here right now. Kataar has stopped the sales of this event while we check something with the organizer.", and "See what's on in {city}". Whoever has a ticket reads "We are checking this event" instead: the ticket stays, the money is not paid out until it is settled, please do not set out before we write. No reason and nobody to blame, on neither. Off Explore, the page says nothing at all.
- **Cancelled:** "{date} is cancelled" for one date of several, "This event is cancelled" for a single one. "The organizer called it off. Everyone with a ticket gets all their money back. The other dates go ahead." and "See the other dates" (`/<store>/series/<id>`), or "What {store} has on".
  Under it, unless everything was free: "Had a ticket? See where your money is", to My tickets. Among the dates of a series the cancelled one stays, struck through, and cannot be chosen.
- **"Save" and "Share"** under the date and the venue. "Save" is a heart, and full it says "Saved". Toasts: "Saved: {event}" with "See saved", "Not saved any more: {event}" with "Undo". Signed out it asks to sign in, and has saved it when they are back. "Share" opens the phone's own sheet;
  with a mouse it is "Copy link". Of a series both mean the date that is shown.
- **They have tickets for it:** below date and venue, "You are going", "2 tickets, Stalls B4, B5", with "Show ticket", and under that "Add to calendar" and "Google Calendar", not for a pass. More can be bought as usual.
- **It is over:** "This one is over" in place of the sections, with where and when it was and "What {store} has on". Who had tickets reads how many, with "My tickets". A page that was left open until then says so as soon as it asks again.
- **They are holding tickets for it:** in the same place, "You already hold tickets here", with "Finish paying". It goes away by
  itself when their time runs out. Nothing is asked for those who are signed out.
- **Signed out, everything can be picked,** on the map and in the list. Under the button stands "You sign in next. What you picked stays picked, but others can still take it." "Hold tickets" leads to the sign-in page and back to the seats, where the same places are picked again. What others took meanwhile is said as below.
  Only what is picked waits in this tab, for 15 minutes, and none of it is in the address.
- **Somebody else takes a seat they had chosen:** "Seat C12 has been taken. Choose another." More than two are counted instead of named.
- **"Find a free seat"** marks the seat it found, for a finger and a mouse as well as for the keyboard.
- **The map** opens with the whole venue in view. A tap where nobody sits goes to the nearest seats.
- **Sold out:** "Every place is taken. If one comes back, it shows here by itself, so there is no need to refresh." Under it, unless they are going or hold tickets: "Not here all day? Tickets come back when somebody does not pay or returns theirs. We can write to you then, in the order people asked.", with "Tell me if tickets come back".
  Pressed: "We tell you if tickets come back. We write to {email} at most once a day, until you stop it or have a ticket.", with "Stop telling me". In a waiting room it stands there too while every place is taken.
  Refused, a toast says why: "There are places right now. Choose yours on the page of the event.", or "You have tickets for this event already. We write only to people who have none."
- **How many one person may have** stands under the sections: "Up to 10 tickets each time.", with a limit per person "Up to 4 tickets each time, and no more than 10 per person.", and "Up to 4 tickets per person." when both
  numbers are the same. All orders of the account count together, and what was refunded no longer does.
  - *Some are left:* nothing is held and what was picked stays. "You can take 1 more ticket for this event. Your places are still picked. Remove some, then press Hold tickets again."
  - *None is left:* the seat sheet closes, what was picked is let go, and nothing can be chosen any more. "You have 4 tickets for this event, the most for one person. What you picked was not held.", with "My tickets".
- **Held 10 times without paying, within the time of 20 holds and at least an hour:** "You have held tickets 10 times without buying. Try again later." What was picked stays.
- **The check for robots** (`docs/decisions/phase-5.md`, D34) starts with "Hold tickets", or with joining the waiting room. Most people never see it, the button is only busy a moment longer. When it wants something, a dialog opens above
  everything: "One quick check", "Show that you are not a robot, and we go on at once.", with "Not now". Once solved, the page goes on by itself. What was picked stays, whatever happens:
  - *Left:* "The check comes first. Press the button again when you are ready."
  - *Failed:* "The check did not work. Try again."
  - *Not loaded:* "The check could not load. Turn off your ad blocker for this page, or try another browser."
- After buying, the confirmed checkout page offers "Show ticket" first, "Back to Explore" second.

The store page `/<store>` gains the header, city and category on its cards, when sales open, and what is sold out (2.3). It leads with the first event that still has tickets. When every event is sold
out it leads with the first one, in grey, and its button says "Sold out, see the event" and is not pink. A store without events says "Nothing on sale right now", "When {store} adds an event, it shows up
here.", with "See what else is on" to `/explore`.

**When there is something to wait for,** one block stands between date and venue and the rest: the **moment**. It always has the same parts in the same places, so nothing
below it moves when a new moment comes:

| Part | Content |
|---|---|
| Title | One line, small and bold |
| Figure | One number or up to four words, as large as the column allows, always the same height |
| Under it | What the figure counts |
| Picture | The queue picture, 2.4.2 |
| Words | What happens next, at most three sentences |
| Button | Only when there is something to do. On a phone it stays at the bottom of the screen while the block is in view |

**Phone order:** poster (shorter than usual, and tall enough to see a picture of the organizer's whole), name, category, date and venue, moment, places and prices, about. Without a waiting room, about stays before the places.
On a wide screen the poster stays at the right.

#### 2.4.1 Before sales open, without a waiting room

**Question:** when can I buy, and am I ready? **Permission:** none.

| When | Title | Figure | Under it | Words | Button |
|---|---|---|---|---|---|
| Before | Sales open Fri 2 Jan, 12 noon | "9 days" while two or more are left, then "11:42:09", then "4:12" | to go | This page opens by itself, so there is no need to refresh. Until then, look at the places and prices below. | None |
| Before, signed out | same | same | same | and: Sign in now, and you can choose at once. | Sign in to be ready |
| At zero, for whoever saw the countdown | Sales are open | On sale | Choose, then hold | A place is yours once you hold it. Then you have time to pay. | Choose your place, which leads to the places. Gone once something is chosen |
| Sold out after that | Every place is taken right now | Sold out | Places can still come back | As on every sold-out event | None |

- Before the opening the heading is "Places and prices" in place of "Choose your place". The map can be moved and prices read. Tapping a seat answers "Sales open 2 Jan, 12 noon".
  There are no steppers and no "Pick seats". Which places are free is known here, since the box office may already sell, and is shown as usual.
- At zero the page unlocks in place. It does not reload or scroll, and the block keeps its height, so the seats do not move just when people reach for them.
- Whoever opens the page after the opening finds the usual page without this block. When the organizer moves the time, the countdown follows, also when it was put off at the last moment.

#### 2.4.1a Tickets in batches

**Question:** what does it cost now, and what later? **Permission:** none. Only for an event with batches (`docs/decisions/phase-5.5.md`, D2 and D3). Every other page looks as it did.

- **The list,** above the places and before sales open too: one entry for each batch, with its name, price and what to know now: "On sale now, 200 tickets, until Fri 2 Jan, 12 noon", "When sales open", "From Fri 2 Jan, 12 noon", "After Early bird",
  "Sold out", "Over". With more than one kind of ticket, a list for each under its name.
- **Everywhere else** stands the price that counts now: sections, seats, the sum, the sheet, cards in Explore and in the store. All of them, and those of the list, are full prices with the booking fee. While the page is open it goes on by the clock, and with the news that the last ticket of a batch is gone.
- **The price has changed since they looked:** nothing is held, what they picked stays, and above the button: "Early bird has just sold out", "4 tickets are ₹11,592.32 now, not ₹8,279.04. Nothing is held yet." The button has the new sum, and pressing it is the answer.
  When some are left, only not enough: "Early bird has only 3 left for one order", and "Choose 3 or fewer for the old price." When it got cheaper, nobody is asked.
- **Between two batches** the page is as before the first opening (2.4.1 or 2.4.2): "Next tickets Fri 2 Jan, 12 noon", the countdown, "The next 500 tickets open then." Cards say "Next tickets" in place of "Opens".
- **In the waiting room** a new draw begins then. While the last tickets of a batch are only held, it says "Sold out" as in 2.4.2 and "Next tickets Fri 2 Jan, 12 noon, with a new draw." Nobody is offered "Tell me if tickets come back", because more are coming.
- **An event that is cancelled** shows neither the list nor a countdown.

#### 2.4.2 The waiting room

**Question:** where do I stand, how long will it take, and what do I have to do? **Permission:** looking is open to all, joining needs sign-in.

**The queue picture.** One idea, carried through every step: you stand in a queue, and the show is at the end of it. The strokes are the people ahead, smaller with the distance, and at the
far end hangs the event's own poster, first the size of a stamp. You are the pink stroke in front. Each time the queue in front of you halves, two strokes go and the poster grows
by about a seventh, and for the last eight people every stroke is one person. When it is your turn nothing is left in between, and the poster fills the picture.
It moves only when the queue has moved, for about a second, and otherwise stands still.

| Step | Title | Figure | Under it | Picture | Words | Button |
|---|---|---|---|---|---|---|
| `asking`, before the opening | as `outside`, without the button | | | | | |
| `asking`, after it | Waiting room | One moment | Looking for your place | A queue without you | None | None |
| `outside`, before the opening | Sales open Fri 2 Jan, 12 noon | Countdown as in 2.4.1 | left to join the draw | A crowd in no order, smaller towards the poster, which stands behind them at a third of its size | Everyone who joins by then gets a random place in the queue. Coming first or refreshing gains nothing. | Join the waiting room |
| `outside`, after it | Sales are open | Join the queue | You go in when it is your turn | A queue without you | You start at the end, and when it is your turn you have 10 minutes to choose. Joined on another device already? Join here too: it is the same place. | Join the queue |
| `outside`, sold out | Every ticket is taken right now | Sold out | Tickets can still come back | A queue without you, the poster in grey | They come back when someone does not pay, and go to whoever is next in the queue. If you join, you start at the end. | Join the queue |
| `lobby` | You are in the draw | Countdown | Sales open Fri 2 Jan, 12 noon | You walk into the crowd | Then everyone here gets a random place in the queue, and this page shows yours. You can close it and come back, on another device too: your account stays in the draw. | None |
| `drawing` | Sales are open | Drawing places | This takes a moment | The crowd forms a queue, and you are in it | Everyone who was here by the opening gets a random place in the queue. | None |
| `line` | You are number 48,210 | 31,400 | ahead of you, and at the far end "About 12 minutes" | The queue, as long as it is | When it is your turn, this page lets you in by itself, and you have 10 minutes to choose. You can look at something else: the name of this tab tells you when, and your turn waits for you. Tickets keep selling meanwhile. | None |
| `line`, nobody ahead | same | You are next | About a minute | You and the poster | same | None |
| `called` | Your wait is over | Your turn | You are being let in | same | If this takes a moment, everyone inside is still choosing. You are among the next to go in. | None |
| `inside` | It is your turn | 9:58, pink in the last minute | to choose | The poster fills it | One order, of up to {maxTicketsPerHold} tickets. Once they are held, you get separate time to pay. | In the bar, see below |
| `inside`, all taken | same | same | same | The poster in grey | Every place is taken right now. When someone does not pay, their places come back here by themselves. | None |
| `over` | Thank you for waiting | Your turn is over | Want more tickets? Join again | You walk out of the queue | A turn ends after 10 minutes, or once you have bought. If you join again, you start at the end of the queue. What you bought is in My tickets. | Join again |
| `over`, with tickets | You have your tickets | You are going | Want more tickets? Join again | The poster fills it | Stalls B4, B5. If you join again, you start at the end of the queue. | Show ticket, Join again |
| any, with the most tickets for one person | You have your tickets | You are going | No need to wait again | The poster fills it | You have 4 tickets for this event, the most for one person. Your entry codes are in My tickets. | My tickets |
| `sold_out` | Every ticket is taken right now | Sold out | You stay number 48,210 | The queue as long as it was, the poster in grey | Tickets come back when someone does not pay. The queue then moves on, and this page moves with it. | None |

- **Signed out:** the button is "Sign in to join" and leads back here. Before the opening the words end with "Sign in to join: it is one place for each account."
- **How long:** "Working out the wait" until there is something to guess from, then "About a minute", "About 12 minutes", and "More than an hour" above 60. It is always called about.
- **The room does not answer:** the words become "The waiting room does not answer at the moment. This page keeps trying by itself. If you have joined, your place is kept." The rest stays.
- **Joining fails:** the message stands between words and button. The button can be pressed again. Whoever already has the most tickets for one person hears it here, once sales are open, and not after the wait.
- **Too many windows of one account ask at once:** the button stays busy and the page asks again after 10 seconds by itself. A place in the queue is never lost over it.
- **Until their turn** the heading below is "Places and prices", with "Have a look around while you wait. Which places are free shows when it is your turn." A section says how many places it
  has in all, never how many are left. The map shows none as taken, leaves "Taken" out of its legend, and answers a tap with "Choose when it is your turn". No "Updates live" mark.
- **The bar.** From the first moment of a turn it stays at the bottom, over the seat sheet too: the time left with its strokes, and "Choose your place", which becomes "Hold 2 tickets". In the last
  minute the time turns pink and says "Last minute to choose".
- **When the turn ends** an open seat sheet closes and what was chosen is let go. Nothing had been held.
- **Screen readers** hear each step once ("You are number 48,210 in the queue"), the turn and its last minute at once, and never the counting.

#### 2.4.3 While the event page loads

- **Pressed in a list:** the event's poster and light stand there at once, with bars for name, category, date and venue. What comes below them differs from event to event, so it is not guessed.
- **An event that does not exist answers 200 with `noindex`,** not 404, because the page has started by the time we know. Accepted: a poster at once is worth more, and search engines leave the page out
  either way. An unknown store still answers 404.
- **The map** has its place from the first moment (`hasMap`), so the list of sections below it never moves. If it does not come, the box says "The map did not load. You can still choose from the list."
  with "Try again". "Pick seats" opens the sheet at once, with the loader in it until the seats are there.
- **Places left** are a bar until the number is known. When live updates do not arrive, the line goes away instead of promising a number.
- **Until we know who somebody is,** and when we cannot find out, the page is as for someone signed in. Holding seats asks then. The header keeps the place of "Sign in" free and shows it only once it is
  certain.

#### 2.4.4 The checkout (`/<store>/checkout/<holdId>`)

| State | What is shown |
|---|---|
| Loading | The loader alone. No ticket, clock or button: nobody should think one is broken |
| Kataar does not answer, before the order is known | "We cannot reach Kataar right now. This page keeps trying." |
| Kataar does not answer, while tickets are held | "No connection right now. This page keeps trying. Your tickets stay held until your time runs out." It says so after the second lost answer, and asks again every 3 to 6 seconds |
| No such order | The API's message, and "See what this store has on" |
| Tickets are held | Clock, ticket, and a card with "2 tickets", the seats by name on a phone (it covers the ticket there), the total, "₹5,000 and a booking fee of ₹177, GST included", "Pay ₹5,177" and "Let these tickets go" |
| Paying has started | Instead of "Let these tickets go", which the API now refuses: "You have started to pay, so these tickets stay held until the time runs out. If you do not finish, they go back on sale by themselves." |
| Razorpay's window was closed | "The payment window is closed, and no payment has reached us. If money left your account, wait here and do not pay again." It can be opened again |
| Paid | "You are in", at the top of the screen wherever they were, with "Show ticket" and "Back to Explore" |
| Paid too late | "Refund on its way", "Refund sent" once it is, or "Refund not sent yet" when the provider refused it: "You are still owed this money." |
| The organizer refunded it | "This order was refunded". "Its tickets no longer work. The refund is under My tickets." Button "My tickets" |
| The event is cancelled | "This event is cancelled". "The organizer called it off, so there are no tickets any more. Whatever you have paid goes back to you, and My tickets says where it is." Button "My tickets". Whoever paid while it was cancelled reads "Refund on its way", with "The organizer has cancelled this event, so there are no tickets." |
| Razorpay's window did not open | "The payment window did not open. Nothing was charged. Check your connection and try again." The order can be paid again |
| Razorpay says it was paid, and its signed message has not reached us | "Confirming your payment", "Razorpay says you have paid, and we are waiting for its confirmation. Do not pay again. This page changes by itself." No button |
| The same after 30 seconds | "Still waiting for Razorpay. You can close this page. If the payment came in time, your tickets are in My tickets and in your email. If it came too late, you get all of it back." |
| Any page broke | "This page did not load", "Something went wrong on our side. Tickets you have bought are safe. If you are holding tickets, their clock keeps running, so try again now." |

#### 2.4.5 The page behind a performer's link (`/greeting/<token>`)

For somebody without an account, most often on a phone. In no list and in no search engine.

- "A greeting for {event}", "{performer}, {organizer} asks you for a short video. Say hello to the people who are coming.", when and where it is, that the organizer looks at it first and then anybody can see it, to use only one's own pictures and music, and until when the link is good. One field, "Your video".
- **Sent:** "Thank you", "We have your video, {performer}, and prepare it now. That takes a minute or two, and you can close this page." Then "Your video is there, {performer}." Opened again, it says the same. Who wants it back asks the organizer, or Kataar's support, whose address stands there. When the page hears nothing after that, "Thank you" stays.
- **We cannot use the file:** the form is back with the reason, and the link is still good. Only when preparing it took too long is the link used up: "We could not use your video", and to ask for a new link.
- **The link ran out, was taken back, or the event is over, cancelled or stopped:** "This link is over", with one sentence why.

### 2.5 My tickets (`/tickets`)

**Question:** what do I have, and what is next? **Permission:** signed in, own data only. **Data:** `GET /v1/account/tickets`, `GET /v1/account/wishes` and `/wishes/events` (blocks 5 and 6).

| Order | Block | Exact content | Shown when |
|---|---|---|---|
| 1 | Finish paying | Event name, store name, "{n} tickets, {total}", countdown to `expiresAt` with the strokes. Button "Finish paying" (pink); for a free hold "Get tickets" | A hold is active |
| 2 | Next up | The soonest event not over, as the large printed ticket: poster, name, date, time, venue, store name, "{n} tickets". Button "Show code" opens its first valid ticket. Other tickets of that event follow as stubs | There is one |
| 3 | Also coming | One group per event, soonest first: name, date, venue, store name, then the existing stubs | More than one event |
| 4 | Money coming back | Event, store, amount, reason in words, status in words, date asked | A refund exists that is not `succeeded`, or succeeded in the last 30 days |
| 5 | We tell you about | Sold out events they wait for, as cards, each with "Stop telling me" | Any that is not over |
| 6 | Saved | What they saved, as cards, the next one first. The heart takes a card off, with "Undo" | Any that is not over, also without tickets |
| 7 | More from {store} | Up to 4 posters with name, date and "From ₹900". Existing `GET /v1/store/:slug`, for at most 3 stores the person has tickets from. Events they already have, and sold-out ones, are left out | Any left |
| 8 | Been and gone | Folded. Groups as in block 3, newest first, in grey. Cancelled tickets keep their stamp | Any past event |

**After an event was moved,** "This event was moved" stands above its tickets: the old and the new date, and for 7 days or until it starts "Can you not come? Give them back by {time} and get all of your money back." with "Give back" for each order, which asks with the modal of section 7. For what was paid to the organizer: "What you paid at the box office only the organizer can give back. Ask them if you cannot come."

An event whose tickets are all cancelled goes to block 8, never to "Next up". The passkey offer stays under block 2.

Refund words:

| `reason` | Text |
|---|---|
| `late_payment` | Your payment arrived after the seats were let go. No ticket was sold, and all of it goes back. |
| `duplicate_payment` | You were charged twice. The second payment goes back. |
| `organizer_request` | {store} refunded this order. |
| Any but a second payment, once the event is cancelled | {store} cancelled this event. You get back everything you paid. (Paid too late for a ticket: No ticket was sold, and all of it goes back.) |

| `status` | Text |
|---|---|
| `pending` | On its way. Banks usually take 5 to 7 working days. You do not need to pay again. |
| `succeeded` | Sent back on {updatedAt}. |
| `failed` | The payment company could not send it yet. You are still owed this money. |

| State | What is shown |
|---|---|
| Signed out | On to `/sign-in?next=/tickets`. Only when that is certain: without a connection the page stays and says so |
| Loading | Bars where the next event will stand, and one blank ticket. Nothing on it could be taken for a real one |
| Error | "My tickets", the message and "Try again". Tickets already on screen stay |
| Never bought | "No tickets yet". "Nothing in your pocket so far. When you buy a ticket, it lands here with its entry code." Button "Explore events", to `/explore`. Beside it a blank ticket with the name "You" |
| Only past events | "Nothing coming up". "What you had before is further down. Ready for the next one?" Button "Explore events" |
| `/<store>/tickets`, nothing from there | "No tickets from this store yet". "When you buy one, it lands here with its entry code." Button "See what this store has on" |
| `/<store>/tickets/<id>` | Under the code, "Enter by {gate}" with how to find it, or the venue's name when any gate will do. Then the address, and "Open in Google Maps" to that gate, or to the venue |
| `/<store>/tickets/<id>`, an outing or a class | "Meet at" in place of "Venue", and under the code "Be there at", "Back by" (neither for a pass) and "Bring" |
| `/<store>/tickets/<id>`, an exhibition over several days | "Good for one visit, any day until Sun 17 Feb.", and "Open" with its hours |
| `/<store>/tickets/<id>`, not theirs | "This ticket is not in your account". "It may be under another email address. You are signed in as {email}." Button "All your tickets" |
| `/<store>/tickets/<id>`, the event is over (12 hours after its end, by the server's clock) | The ticket in grey with "Over", and no code. "This one is over. We hope it was a good one." |
| `/tickets/stop#<code>`, from a mail | "Stop these mails?" with "Stop them", for whoever holds the link, signed in or not. Then "No more of these" |
| Block 5, 6 or 7 fails | The block is left out. Tickets matter more |

**Phone order:** 1 to 8 in one column. On a wide screen, 2 is on the left and 1 and 4 are beside it.

## 3. Organizer flow

```
/dashboard                      Today         exists
/dashboard/shows                Events        exists
/dashboard/shows/new            Create event  new, section 3.7
/dashboard/shows/<eventId>      One event     exists
/dashboard/shows/<eventId>/edit Change draft  new, section 3.7
/dashboard/shows/<eventId>/box-office  Selling at the door  section 3.14
/dashboard/shows/box-office     Box office    section 3.14, from a link on Events
/dashboard/shows/venues         Venues        new, section 3.13, from a link on Events
/dashboard/shows/venues/new     New venue     new, section 3.13
/dashboard/shows/venues/<id>    One venue     new, section 3.13, with the map editor
/dashboard/orders               Orders        exists
/dashboard/orders/<orderId>     One order     exists
/dashboard/money                Money         exists, first tab of three
/dashboard/money/payouts        Payouts       new, section 3.8, second tab
/dashboard/money/payouts/account  Set up payouts  new, section 3.8
/dashboard/money/report         Sales report  new, section 3.9, third tab
/dashboard/team                 Team          exists
/dashboard/settings/*           Settings      exists, in the account menu
/dashboard/settings/developers  Developers    new, sections 3.10 and 3.11, fifth tab
/dashboard/settings/activity    Activity      new, section 3.12, sixth tab
```

**Header, on every page of the app:** organization name (to `/dashboard`), Today, Events, Orders, Money, Team, then **"+ Create event"** as a raised button,
then the account button. Orders and Money need `order.read`, Team needs `team.manage`, Create event needs `catalog.write`. The button is left out
on the Create event page itself.
**Phone:** line 1 is the name, "+ Create" (read out as "Create event") and the account button. Line 2 is the five words, scrolling sideways if it must.
**Before we know who somebody is** the header stands there in bars, the page's title in words, since the address tells it, and the loader under it. If we cannot find out, both stay, with "Your dashboard did not load. {Why}",
"Try again" and "Log out". **A wrong address under `/dashboard`** keeps the header: "We could not find this page", with "Back to today". So does a page that breaks: "This page did not load".
**An event, order, venue or webhook that is not there:** "We could not find this {event}", "It may belong to another organization of yours, or the link is not complete.", and the link to its list.
**Account menu:** name, email, role, "Switch to {other organization}", Settings, Add an organization, "Switch to buying" to `/`, Log out to `/`. "My tickets" goes.

**No sixth word in the header.** Payouts and the report answer questions about money, so Money gets tabs: "Earned", "Payouts" (`payout.read`), "Sales report". API keys, webhooks and the
activity are looked at rarely, so they are tabs of Settings after "Organization": "Developers" (`api_key.manage` or `webhook.manage`) and "Activity" (`audit.read`). A tab the person may not open is left
out, and one tab alone is not drawn. On a phone these tabs scroll sideways. The places in the header do not: there the icon
stands over its word, so that all five fit.

| Role | Sees | Create event |
|---|---|---|
| Owner | Everything | yes |
| Admin | Everything, but only an owner sets up payouts or changes the bank account | yes |
| Event manager | All but Team, Payouts, Developers and Activity. No refund button | yes |
| Finance | As event manager, and Payouts to read. Can refund, cannot publish | no |
| Support | As event manager. Can refund, cannot publish | no |
| Gate staff | Today and Events, with places but no money, orders or buyers | no |

### 3.1 Today (`/dashboard`)

**Question:** is a sale running, what needs me, how is each event doing? **Permission:** any member; blocks as marked.
**Data:** `GET /v1/events?when=upcoming`, `GET /v1/events?when=draft`, `GET /v1/orders?limit=5`, `GET /v1/orders?refundRefused=true&limit=5`,
`GET /v1/money`, `GET /v1/team`, `GET /v1/payouts`. While the page is visible, what is coming up and the latest orders are asked for again every 20 s, and the rest every 5 minutes.

| Order | Block | Exact content | Permission |
|---|---|---|---|
| 1 | Selling now | Up to 3 events, most `soldLastHour` first: poster strip, "Selling now" (or the state's label once it can no longer be bought, such as "Sold out"), name, house line, "{sold} of {capacity} sold", "{held} being paid for", "{soldLastHour} in the last hour". The whole band opens the event | any |
| 2 | Needs you | One row each. Refused refund: "{amount} did not reach {email}", Open order (`order.read`). Kataar has stopped its sales, or taken it off Explore: which event, with the reason, Open event (any). Not on Explore yet, because something is missing: "Your store is not on Explore yet" with what it is, Open settings (any). Draft: "{name} is a draft", Open event (`catalog.write`). Invitation: as today (`team.manage`). Payouts (`payout_account.manage`): "Razorpay will not pay your bank account yet", Check details; or, once money is due without an account, "{amount} is ready to be paid out", Set up payouts | as marked |
| 3 | Next events | 5 rows, soonest first: poster chip, name, date and venue, house line, "{sold} of {capacity}", state label. Link "All events" | any |
| 4 | Latest orders | 5 rows: buyer, event, tickets, total, status, time. Link "All orders". While the first sale is the only one: "Your first ticket is out. Somebody is coming." | `order.read` |
| 5 | Yours after fees | `yoursMinor` per currency, large. "From {n} events". Link "See how it adds up" | `order.read` |
| 6 | Your store | As today: address, Open store, Copy link. While we check it: "We are checking your store. It is on Explore within a working day, and your link works meanwhile." | any |

The "Your role" panel goes. The account menu already says it, and gate staff see their one-line summary under block 3.
**Primary action:** none of its own; "+ Create event" is in the header. **Wide:** 1 across, then 2, 3, 4 left and 5, 6 right.
**Phone:** 1, 2, 3, 4, 5, 6.

| State | What is shown |
|---|---|
| Nothing selling | Block 1 is left out, not empty |
| Nothing needs you | Block 2 is left out |
| Loading | The place of block 1, in bars. If nothing turns out to be selling, "Today" takes it. The blocks below come together, once it is known whether something needs you, because that stands above them |
| No events at all | "No events yet" beside a blank poster, and an empty house line with "These are places. They stand up as you sell them." With `catalog.write`: "A name, a date, a venue and a price: then the first one can go on sale.", button "Create event", link "Invite your team" for `team.manage`. Others: "They show up here once your team creates one." Blocks 3, 4 and 5 are left out |
| Nothing coming up, no orders yet, no money yet | Their blocks say so: "Nothing coming up" with "Create event" for `catalog.write`, "No orders yet", "No money yet" |
| Some requests fail | Their blocks are left out. One message at the top names them all, "Your latest orders and your money did not load. {Why}", with one "Try again" |

### 3.2 Events (`/dashboard/shows`)

**Question:** how is every event doing? **Permission:** any member. **Data:** `GET /v1/events`.

1. Three words as tabs, kept in the address: Coming up, Drafts, Over (`?when=`).
2. Rows: poster chip, name, date and venue, house line, "{sold} of {capacity} sold", "{held} being paid for" when above 0, state label, where it stands with Explore ("On Explore", "By link only", "Being checked", or in amber "Answer our email" and "Off Explore") until it starts, and `grossMinor` with `order.read`.
3. A long list (section 0).
4. An event on several dates is one row, a pile of posters: "Sat 2 Jan, 6:00 am and 11 more dates", with the places and the money of all of them. A pass has its own row. The filters on Orders and Money keep the single dates.
5. Above the list the links "Venues" and "Box office" (`order.read`). Beside each row, two sheets: "Make a copy of {name}" (`catalog.write`, not for a pass). Of a series it copies the date that the row shows.

**Primary action:** "+ Create event" in the header. The line about the Kataar API at the end of the page goes.
**Empty:** Coming up "Nothing coming up", "Events that are on sale stand here until they are over.", with "Create event" for `catalog.write`. Drafts "No drafts", "An event you save without putting it on sale
waits here." Over "Nothing is over yet", "Events move here 12 hours after they end."
**Phone:** name and state on line 1, date on line 2, house line and counts on line 3.

### 3.3 One event (`/dashboard/shows/<eventId>`)

**Question:** where is it selling, and to whom? **Permission:** any member; blocks as marked.
**Data:** `GET /v1/events/:id/sales`, `GET /v1/orders?eventId=&limit=10`, `GET /v1/events/:id/room` and `PUT /v1/events/:id/opening` (blocks 2a and 2b), `PUT /v1/events/:id/batches` (block 3.1), `GET /v1/events/:id/fairness` (block 8).

| Order | Block | Exact content | Permission |
|---|---|---|---|
| 1 | Heading | Poster, name in display type, date, time, venue, state label. Links "Open its page" and "Copy link", not for a draft. "Sell at the door" (`sale.operate`) while it is on sale, and "Make a copy" (`catalog.write`), not for a pass | any |
| 2 | The house | Large `sold`, "of {capacity} sold", house line, "{held} being paid for", "{available} free", "{soldLastHour} in the last hour". "Updates live" or "Reconnecting" | any |
| 2a | Opening | Only while `salesOpenAt` is ahead and sales are not closed. "2 Jan, 12 noon" large, "In 9 days", whether there is a waiting room, "Change" and "Open sales now" (`catalog.write`) | any |
| 2b | Waiting room | Only when it is on, from putting on sale until sales end. See below | any |
| 2c | Refunds | Only once it is cancelled. "412 of 1,000 orders are refunded. 585 are underway. It goes on without you, so you can close this page. 3 were refused by the payment company, and need you." with "Try the 3 refused ones again" (`order.refund`, `POST /v1/events/:id/refunds/retry`, does not ask first) and "Open the refused ones" (`/dashboard/orders?status=refused`). Asked for every 3 s while money is underway. Below it "You give this back yourself": the orders that were not paid through Kataar, each with its amount and link | `order.read` |
| 3 | By section | Per section: name, ticket type, price, house line, sold, being paid for, free, capacity. Same-price sections stand together. Above 12 sections, one folded row per ticket type. Below them how many people wait for places, rounded down to fives, and never who: "At least 15 people wait for places." With fewer than five it says "Fewer than 5 people wait for places.", and only while everything is taken | any |
| 3.1 | Batches | Only with batches. For each kind of ticket its batches, in the words of 2.4.1a, with "12 of 200 sold, 3 being paid for" and the price. "Change the batches" (`catalog.write`) while something of them can change: those that are over are named and stay, those to come are the fields of step 3. Of one that is on sale the number of tickets and the end can change: "Early bird is on sale. The number of tickets and the end can change. The name and the price stay, because buyers know them." The number is never below what is taken: "20 are sold or being paid for, so it cannot have fewer." The switch "End it now" ends it on Save: "It is over as soon as you save. Whoever is paying at that moment keeps this price." Of one that the door has sold already only the times can change: "Only the times of Early bird can change. The rest stays, because somebody has tickets already or a later batch is over." When a batch opens while the form is open, Save sends nothing: "Second release is on sale by now, so only its number of tickets and its end can change. Press Cancel to see the batches as they are now, then change them again." On one date of a series: "Only for Sat 2 Jan. The other dates keep their batches." | any |
| 3a | The listing check | Only with `catalog.write`, and until the event starts, also for a draft. Seven strokes, "4 of 7 done", "Nothing here stops you from selling. Each point brings more people." Then each point that is missing, with what is won by it and one button. The button opens the block below with the keyboard in its first field, and for a draft the form. The end asks "We guessed that it ends at 10:30 pm. Is that right?" with "Yes, that is right" and "It ends at another time", which asks for a time and says which day that is and, once it is on sale, that it can be said only once. The age also offers "All ages may come", and the address leads to the venue. "What is done" is folded. Beside it "How buyers see it": the event as one card in a row, on a phone | `catalog.write` |
| 3b | Dates | Until the event is over. Of a series: its next six dates and its passes, each with its own sales and state, a link to its page, and "All {n} dates". "Add dates" opens the fields of step 1 (3.7) in place, for drafts like this one: "2 dates are not on sale yet.", "Put them on sale". Under it "Selling a season pass as well?", with the way to a form that is filled in from this event but for the price, with the places its dates leave over. When they leave none: "No places left for a season pass", and what to do about it. For an event with one date: "Does it take place again? Add more dates here." (`catalog.write`) | any |
| 4 | Orders | 10 newest, as on Orders. Link "All orders for this event" to `/dashboard/orders?eventId=` | `order.read` |
| 5 | Money | The receipt of 3.6 for this event | `order.read` |
| 5b | Date | "Does it have to be on another day? Move it here. Tickets stay good, and everybody who has one is told by email." "Change" opens the times of step 1 (3.7) in place, and "Save" asks with the modal of section 7, which says how many people will be written to. To an earlier time only 24 hours ahead: "Buyers need 24 hours to hear that it starts earlier. Choose a later time." After three moves in 24 hours it says when it can be moved again. When a batch could not open any more: "Online sales would end before the batch "Second release" of "Stalls" has opened or ended. Change that batch first, or choose a later date." Until it starts. Not for a draft, a pass, or while it is cancelled or stopped | `catalog.write` and `order.refund` |
| 5a | Poster | "Drawn by us" or "Your own picture". "Change" opens the field of step 1 (3.7) in place (`catalog.write`), also while it sells. Not for a draft | any |
| 5b | Video | The player as buyers have it, or "No video yet". "Change" opens the field of step 1 (3.7) in place, also while it sells. Taking it away can be undone from the slip of paper, unless it was taken from all coming dates. Not for a draft | `catalog.write` |
| 5c | Greetings from performers | Also for a draft. "Who should send a greeting?", a list of who is on stage, and "Make a link", which shows the link once. With nobody on stage: "Name who is on stage first." Then a row for each: "Has a link, good until 1 Jan 2027, 2:10 pm" with "Take back", "Has sent a video. We are preparing it.", or "Asha sent a greeting", "Only you see it so far.", with the player, "What is said in it", "Show it" and "Do not use it", which asks first. Shown ones have "Save" and "Stop showing it". In a series "On every date that names Asha". Once the event is cancelled only "Do not use it" is left | `catalog.write` |
| 6 | About | The description, and "Change", which opens it in place (`catalog.write`). Not for a draft | any |
| 6.1 | On stage | Who is on stage and who supports it, by name, or "Nobody named yet". "Change" opens the two lists of step 1 (3.7) in place (`catalog.write`), also while it sells. Whoever has a ticket already is not told. Not for a draft | any |
| 6a | What it is | "Garba night", or the organizer's own word. "Change" opens the two fields of step 1 (3.7) in place (`catalog.write`). Not for a draft | any |
| 6aa | Explore | Only while it sells. Where it stands: "On Explore. Buyers find it under Festivals, Dance and Pune." (or "In the full list and under Pune, but under no category."; Outdoors is only named once the event says what that page asks of it), with whether it is on a shelf of its city, "Picked by Kataar" among them, and why not ("Not on "This weekend", because it has no poster.") and, after the first ticket, "14 of 40 tickets sold began on Explore.", "Not on Explore yet" while we check the store or with what is missing, "Not on Explore, because you chose so", or "Off Explore for now" with our reason. "Take it off Explore" and "Show it on Explore" (`catalog.write`), but not while we keep it off | any |
| 6b | Good to know | "From 18 years" or "All ages", "In Hindi and English", and the terms. "Change" opens the three fields of step 1 (3.7) in place (`catalog.write`). Whoever has a ticket already is not told, and the form says so. Not for a draft | any |
| 6c | For your visitors | What an outing, a class or an exhibition asks and says, in the words buyers read, and whether it is indoors and made for children. "Change" opens those fields of step 1 (3.7) in place (`catalog.write`). Whoever has a ticket already is not told, and the form says so. Not for a draft | any |
| 7 | Rules | "Doors open 6:30 pm. It ends Sat 2 Jan, 10:30 pm. Online sales end when it starts.", each only if it is known. Then "Up to {maxTicketsPerHold} tickets in one order and {maxTicketsPerPerson} per person." or "..., with no limit per person." Then "Seats are held for {holdTtlSeconds / 60} minutes." | any |
| 8 | Who got tickets | Only once there is something to tell. A row per number of tickets: "1 ticket", "412 buyers", from 5 on together as "5 tickets or more". Then "40 people came to the check for robots. 2 did not get through." and "Half of those who came in from the draw did so within 5 minutes, and the last within 31 minutes." Asked for once a minute while it sells | any |
| 9 | Cancel this event, or this date | Last on the page, until the event is over. "Sales and tickets end at once. Everybody with a ticket whom we can write to gets an email, and whoever paid for it through Kataar gets all of it back." The last date that is not cancelled has no button while the pass for all dates still stands, but says so and leads to the pass ("Open the pass"). The button asks first (section 7), with how many people it reaches, what was not paid through Kataar, and how many pass holders get nothing back for this date (`GET /v1/events/:id/cancellation`) | `catalog.write` and `order.refund` |

**Live:** follow the store's existing seat stream (`useLiveAvailability`) as a bell only. On a message, ask for `/sales` again, at most once every
3 s. Also ask every 15 s, because a held seat that becomes sold sends no message. The hook moves to `common`.

**Primary action:** a draft has "Put on sale" (`catalog.write`, existing `POST /v1/events/:id/publish`), asking with the modal of section 7,
and "Change" beside it, to `/edit`, and "Delete", which asks. Afterwards "Deleted: {name}" with "Undo", for a single draft whose start, end of sales and ends of batches are still ahead. Every other state has none.
Until the event is over, the heading has "Close sales" or "Reopen sales" (`catalog.write`), which asks first.

**One date or all of them.** Of a series, every change on this page asks when it is saved: "Change only Sat 2 Jan, or all 12 coming dates?", "Every date keeps its own day, its tickets and its sales.", with "Only this date", "All coming dates" and "Cancel".
Escape is "Cancel": nothing is changed, what was typed stays, and the keyboard is back on the button. "Put on sale" does not ask: all coming dates that are drafts go together, "Put 12 dates on sale?", "Buyers can choose any of them at once. Dates, venue and prices can no longer be changed."

| State | What changes |
|---|---|
| Draft | Block 2 says "{capacity} places, not on sale yet". Blocks 4 and 5 are left out |
| Stopped by Kataar | "Sales stopped by Kataar" at the top, with the reason, what happens to tickets and money, and to answer our email. The label "Sales stopped". No "Reopen sales" |
| Cancelled | The label "Cancelled". Block 2c is there. No "Reopen sales", no listing check, no block 9 |
| Loading | Its own poster and light, known from the address. The rest in bars |
| Did not load | The poster stays, with the message, "Try again" and "All events" |
| Nothing sold | "On sale since {when sales opened}, and no tickets sold yet. Share the link so people can find it." |
| First ticket sold | Above the orders: "The first ticket is out." |
| Opens later | The label. Block 2a stands under the house. "On sale since" is left out |
| Sold out | The label, the line is full, and "All {capacity} places have an owner." Block 3 stays |
| All taken | The label, and the line is full |
| Over | No live mark and no refresh. Block 2 says "{sold} of {capacity} sold". No attendance: nothing scans tickets yet. While its payout is still ahead, with `payout.read`: "The money can leave from {day}." |

**Phone:** 1, 2, 2a, 2b, 3, 6, 6a, 4, 5, 7, 8. **Wide:** 2, 2a, 2b, 3, 6, 6a, 4 left; 5, 7, 8 right.

**Opening.** Time left is given to the minute: "In 9 days" from two days up, then "In 5 hours and 12 minutes", "In 12 minutes", "In less than a minute", "Opening now". Then one sentence: "The waiting
room is on. Everyone who joins before then gets a random place in the queue." or "There is no waiting room. Once sales open, everyone chooses at the same time." Both end with "Until then, only the box
office can sell."

- "Change" opens day, time and the waiting room switch in place, as About does, with "Save" and "Cancel". What is wrong is said at once, with the messages of 3.7, and keeps "Save" off. Switching the
  waiting room off says before saving how many people have joined already, and that they lose their place in the draw.
- "Open sales now" asks with the modal of section 7. Afterwards the block goes and the label turns to On sale.
- Once sales have opened, neither the time nor the waiting room can be changed. Sales can be closed.

**Waiting room.** `RoomFigures`, asked for every 3 seconds, since a queue moves faster than sales. Counted in people.

| When | Large | Line | Under it |
|---|---|---|---|
| Nobody yet | None | None | "Nobody has joined yet", "Buyers can join from now on, and all get a random place when sales open." After the opening only the first part |
| Before the opening | `joined`, "in the draw" | All tall | "They all get a random place when sales open. Whoever joins later stands behind them." |
| During the sale | `waiting`, "waiting" | Tall for waiting, pink for choosing, short for those who have been in | "{choosing} choosing now" in pink, "{letIn} let in", "{joined} joined in all". Then "People are let in as fast as places can be held, and never more than there are places left." |

It turns at the opening by the clock, and not with the next answer. If its request fails, the last figures stay.

### 3.4 Orders (`/dashboard/orders`)

**Question:** what happened to this person's order? **Permission:** `order.read`. **Data:** `GET /v1/orders`.

An **order** is a hold that was sold, or that took money. Its id is the hold's id, because each hold has at most one booking. Holds that
simply ran out are not orders.

1. Search: "Email or order number". Sent after a pause in typing, kept in the address.
2. Filters: event (`GET /v1/events/names`), dates (any day, or from and to, in the person's timezone, `from=2027-01-10&to=2027-01-12`), and status: All, Sold, Refund on its way, Refunded, Refund refused, Cancelled (free and box office orders of a cancelled event).
3. Rows: buyer name and email, event name, "{n} tickets", total or "Free", status, time. Link on the whole row.
4. A long list (section 0).

A buyer without a name shows only the email. No buyer: "Box office". A name or an address that was left there stands in their place, and is found by the search.
**Primary action:** none raised. **While it looks again** after a search or a filter, the old rows stay, dimmed.
**Empty:** "No orders yet", "The first one shows up here when a ticket is sold.", with "Copy your store link". A search: "Nothing for '{q}'", "An order number works here too.", "Clear search". Refund refused: "No refused
refunds", "Nothing here needs you." Refund on its way: "No refunds on their way". Another status, or an event: "No orders like that", "Try another event or status.", or with dates "Try other dates, another event or status." These three have "Show all orders".
**Phone:** buyer and total on line 1, event and tickets on line 2, status and time on line 3.

### 3.5 One order (`/dashboard/orders/<orderId>`)

**Question:** what did they buy, did they pay, can I give it back? **Permission:** `order.read`. **Data:** `GET /v1/orders/:id`.

| Order | Block | Exact content |
|---|---|---|
| 1 | Heading | The buyer's name, or "Order {reference}" for a buyer without one, or "Box office". Never an email in display type. Below it the email with "Copy", the order's reference and the time. Then the total, large, and the status |
| 2 | Tickets | Blank ticket object of the event, then a line per ticket: section, row and seat or "No fixed seat", ticket type, price, "Cancelled" |
| 3 | Payment | "Buyer paid", with the booking fee and "Your tickets" below it when there was one, provider, provider payment id with "Copy". Then fee, GST on the fee, yours. "Free tickets, no payment", "Paid at the box office: Cash", "Given away at the box office" or, when nobody said how, "Sold outside Kataar's payments" when `payment` is null |
| 4 | Refunds | Per refund: amount, reason, status, asked at, last change, provider refund id |

**Primary action:** "Refund {all the buyer paid, booking fee included}" when `status = sold`, `checkoutId` is set and the person has `order.refund`. It uses the existing
`POST /v1/checkouts/:id/refund` and asks with the modal of section 7.
Refunds are always for the whole order. After it: "On its way back to the buyer", tickets stamped, button gone. Ask again every 5 s until the refund settles.

| State | What is shown |
|---|---|
| Free or box office | "Cancel order", which asks with the modal of section 7 (`sale.operate` for the box office, `order.refund` for a free order of a buyer). Box office: "Print", and "Paid outside Kataar, so give it back where it was paid." |
| The same, and the event is cancelled | Status "Cancelled". "The event is cancelled. The tickets were free, so there is no money to give back." or "... This was paid outside Kataar, so give it back where it was paid." |
| Loading | "All orders", bars, and a blank ticket |
| Refund on its way | "On its way back to the buyer. Banks usually take 5 to 7 working days." |
| Refund refused | Amber: "{provider} refused this refund. {amount} is still owed to the buyer, and is counted under Money." With `order.refund`: "Try the refund again" (`POST /v1/refunds/:id/retry`), which does not ask first, since the refund was already decided |
| Paid too late | No tickets. "The payment arrived after the seats were let go, so nothing was sold and the money goes back." |
| `checkout.not_refundable`, or a lost connection | The API's message, then load the order again |

**Phone:** 1, primary action, 2, 3, 4.

### 3.6 Money (`/dashboard/money`)

**Question:** what is mine, and what was taken from it? **Permission:** `order.read`, since anyone with it can already add up the orders.
**Data:** `GET /v1/money`. One receipt per currency, never added together.

1. Receipt: Tickets sold `salesMinor`, Refunded `-refundedMinor`, Kataar's fee `-feeMinor`, GST on the fee `-gstMinor`, dashed line, **Yours** `yoursMinor`.
2. Two lines below it, each only when above 0: "On its way back to buyers, booking fees included {owedToBuyersMinor}" and "Sold outside Kataar's payments {outsideMinor}, not counted above".
3. By event: poster chip, name, date, sold, refunded, fee with GST, yours. Opens the event.

**Primary action:** none. Under the receipt, with `payout.read`: "See when it is paid", to Payouts. "Yours" is everything earned, paid out or not, so this page never calls it a balance to come.
**Empty:** "No money yet", "From the first paid ticket, this page shows what your tickets sold for, Kataar's fee and what is yours.", beside the receipt with ₹0 on every line. **Loading:** the receipt with its words, and bars for the amounts. **Phone:** receipt, extra lines, then events with only "yours" and the date.

### 3.7 Create event (`/dashboard/shows/new`)

**Question:** what are you putting on, where, and for how much? **Permission:** `catalog.write`; anyone else who opens it gets "Your role cannot
create events". **Data:** `GET /v1/venues`, `POST /v1/venues`, `POST /v1/events`, `POST /v1/events/:id/publish`.

Four steps on one address, with the step as `?step=venue`, so the browser's Back goes one step back. A step whose earlier steps are not complete opens
the first incomplete one. Every page has: the step names as progress ("1 Details, 2 Venue, 3 Tickets, 4 Review", finished ones can be pressed), the step, and "Back" and
"Continue". On a wide screen the poster of the event stands beside the form and takes the name as it is typed. Its drawing follows the name until the event is
saved, so a line under it says "The final artwork is drawn when you save." **Phone order:** progress, form, buttons fixed at the bottom. No poster until Review, which has the same line under it.

"Continue" is always usable. Pressing it with something missing shows every message under its field, and moves to the first one. Messages appear on
leaving a field or on Continue, and disappear as soon as the field is right.

**Step 1, Details.** Heading "Your event"

| Field | Control | Rule | Message |
|---|---|---|---|
| Event name | text, 160 | needed | Give the event a name. |
| What is it? | list of the 62 types with a search that knows other words for them, "Something else" always last | needed | Choose what it is, so buyers can find it. |
| What would you call it? | text, 40, only for "Something else" | needed then | Tell us in a word or two what it is. |
| When? | three choices side by side, each with the days around it in strokes: "One date" (the default), "Several days, one ticket" and "Several dates, a ticket for each". The last is not there for a date of a series or a pass | | |
| Date, or First day | date picker, from today to 2 years ahead | needed | Choose a date. |
| Start time | time picker, steps of 15 minutes, any minute can be typed | needed, and in the future | Choose a start time. / That time has passed. Choose a later one. |
| Last day, only for several days | date picker, from the day after the first to a year after it | needed | Choose the last day. / The last day has to come after the first. |
| Ends at | time picker. For one date three hours after the start is filled in, until somebody chooses. A time before 6 in the morning belongs to the night of the day before | needed, after the start | Choose when it ends. / It ends before it starts. Check the time. |
| Doors open, "optional" | time picker, and "Clear" once it is set. A time later than the start's is that of the evening before | at most 12 hours before the start | Doors have to open before the start. / Doors can open 12 hours before the start at most. |
| Poster, "optional" | a file, chosen or dropped, with the poster as it is beside it. While it is sent: how much of it is gone, then "Checking your picture", and "Stop". It goes on during the next steps, and saving waits for it. Hint "JPEG, PNG or WebP, up to 10 MB. Upright, 4 to 5, looks best. Without one we draw a poster for you.", or that a small one is shown at its own size | JPEG, PNG or WebP, 10 MB | This file is not a picture we can use. Send a JPEG, PNG or WebP. / This file is larger than 10 MB. |
| Video, "optional" | a file, chosen or dropped. While it is sent: how much of it is gone, then "Being prepared. This takes a minute or two", and "Stop". Then the player, "What is said in it", and "Take the video away" with Undo. Hint "MP4, MOV or WebM, at most 60 seconds and 200 MB. Last year's evening, or a trailer. It never plays by itself." Saving waits for it | MP4, MOV or WebM, 60 seconds, 200 MB | This file is not a video we can use. Send an MP4, MOV or WebM. / This video is longer than 60 seconds. Cut it, and choose it again. / This file is larger than 200 MB. Save it smaller, 1080p is plenty, and choose it again. |
| About, "optional" | text area, 2,000, hint "Plain text. What happens, who it is for, how long it lasts." | at most 2,000 | Use at most 2,000 characters. |
| How hard is it? | four cards, each with the sentence buyers read: "For everyone", "Easy", "Needs fitness", "Needs experience". For a class "Who is it for?": "Beginners welcome", "Some practice", "Advanced" | only for outings and classes. The listing check asks an outing for it | |
| What is included? / What is not included? / What should people bring? | text, split at commas | only for outings and classes. 20 things at most, 80 characters each | Use at most 20 of them. / Use at most 80 characters for each. Commas separate them. |
| What if the weather is bad? | three cards: "It goes ahead", "It may move", "It may be called off" | only for outings. The listing check asks for it | |
| Opening hours | text, 200 | needed, only for exhibitions, fairs and the like | Tell people when it is open. |
| Indoors, outdoors or both? | three chips, as usual for its type until somebody chooses | | |
| Is it for children? | Yes, No, as usual for its type. Hint "Made for them, not only allowed." | | |
| Who is on stage?, optional | "Add a performer": name (80), what they do (80), a picture. Buttons move one up or down in the bill, and "Remove" has an "Undo". 30 at most | each name once | Two fields say the same name. / Type the name, or remove it. |
| Who supports it?, optional | "Add a sponsor": the same, and their page. "https://" is added when it was left out. 12 at most. Under both, once somebody is named: "Add only names and pictures you have permission to use, from the person or whoever speaks for them.", and once performers were saved: "A performer who is removed takes their greeting along." | `https` | Use a whole address, such as https://example.com. |
| Youngest age | a number, hint "Buyers read it before they pay.", and under it the chip "All ages may come", which empties it. With neither, buyers read "All ages" and the listing check goes on asking | 1 to 99 | Use a number from 1 to 99. |
| In which language? | 19 languages as chips, hint "More than one is fine. For music without words, leave it empty." | 5 at most | |
| Terms, "optional" | text area, 4,000, hint "What may be brought in, whether people may go out and come back, what happens when it rains." | at most 4,000 | Use at most 4,000 characters. |
| Show it on Explore | switch, on. Under it "People find it there who do not know you yet. We check each store once, within a working day. Until then your link sells.", or once it is off "Only people with your link can see it. Good for private evenings and presales." | | |

Under date and time: "In the venue's local time."

**Several dates, a ticket for each.** In place of the date:

| Field | Control | Rule | Message |
|---|---|---|---|
| On which days? | the seven days of the week as chips. The day of the first date is chosen until somebody chooses | one at least | Choose at least one day of the week. |
| First date, Last date | two date pickers, a year apart at most | needed | Choose the first date. / Choose the last date. / The last date has to come after the first. |
| Start time | time picker, and "Add another time" for a second show on the same day. "Ends at" and "Doors open" belong to the first one, and the others last as long | needed, no two alike | Choose a start time. / That start time is there already. |
| The dates | what comes of it in one sentence, "12 dates: every Saturday, 6:00 am, from 2 January to 20 March.", and each date as a chip that takes it out, with "Undo" in the toast. "Add one more date" for one beside the pattern | 2 to 60, all in the future | in the same box |

Under it: "You type everything once. Each date has its own places and its own sales." Sales cannot end at a set time then: one moment is no end for twelve dates.

**Step 2, Venue.** Heading "Where is it?"

1. The organizer's venues as rows to choose one: name, city, "{capacity} places", its section names (first 3, then "and 4 more"). Above 6 venues, a search box.
2. "+ Add a new venue" as the last row. With no venue yet, the form below is open from the start.
3. Not chosen: "Choose a venue, or add one."

New venue form:

| Field | Control | Rule | Message |
|---|---|---|---|
| Venue name | text, 120 | needed | Give the venue a name. |
| City | select with search over the 193 cities of our list with their suburbs, also found by their other names, plus those of own venues, and "Use '{typed}'" at the end | needed, 80 at most | Choose the city, so buyers nearby can find it. |
| Address, optional | text, 300 | none | Gates and the place on the map come later, on the venue's own page (3.13) |
| Sections | list, starts with one named "Main floor", "Add a section", 20 at most here | at least 1 | A venue needs at least one section. |
| Section name | text, 80 | needed, no two alike | Name this section. / Two sections are called {name}. |
| Kind | two choices side by side: "Standing or free seating", "Numbered seats" | default the first | none |
| Places (first kind) | number | whole, 1 or more | How many people fit? Use a whole number, 1 or more. |
| Rows, Seats in each row (second kind) | a number, and one number for all rows or one for each: "10, 11, 12", front row first | rows 1 to 100, seats 1 to 200 | Use 1 to 100 rows. / Use 1 to 200 seats in a row. / Give one number for all rows, or one for each of the {rows}. |

- Under numbered seats, always: "Rows A to L, 12 seats each: 144 places", or "Rows A to C, 10 to 12 seats: 33 places", and a drawing of the rows. Rows are named A to Z, then AA, AB.
- At the foot: "{total} places in all". Above 200,000: "A venue can hold at most 200,000 people."
- One quiet line: "Buyers choose from a list of sections. To show them a map as well, draw it afterwards under Events, Venues."
- Button "Save venue" sends it, chooses it, and stays on the step. Before it: "Sections and seats cannot be changed later, but you can add another venue."
- The form sends no `placement` and no `stage` (3.13), and `Asia/Kolkata` as timezone. It does not ask for the timezone (P1).
- If the API refuses, its message shows above the button and nothing typed is lost.

**Step 3, Tickets.** Heading "What does it cost?"

1. Switch "This event is free". On: prices become 0 and their fields go.
2. One row per section: section name and places, **Ticket name** (filled in with the section's name), **Price** with ₹ in front.
   Above 1 section, the first row has "Use this price for all". A standing section has "Sell fewer places", which opens "Places to sell", "Empty: all 5,000.", "Type a number from 1 to 5,000."
   Under each paid ticket the switch **"Sell in batches"**, off at first: "A lower price for those who buy early. When a batch sells out or ends, the next one opens." On, it opens a list with "Early bird" and "Regular". Each has a batch name,
   its price, "Tickets" ("Empty: no limit until it ends."), "Ends at a set time", and from the second on "Opens at a set time". The last one has the ticket's own price and sells what is left. "Add a batch" puts one before the last, ten in all.
3. "Most tickets in one order": stepper, 1 to 50, starts at 10. Beside it "Most tickets for one person": the same stepper, from the number for one order to 50, starts at 10 and goes up with
   the other when that passes it. Under it the switch "Limit per person", on for a new event; off, the number reads "No limit". Hint "All orders of one account count together. Tickets sold at the box office do not count."
4. "Time to pay": select of 5, 8, 10, 15, 30 minutes, starts at 8. Hint "Seats go back on sale after this."
5. **"When do sales open?"**, two choices side by side: "As soon as it is on sale" (the default) and "At a set time". The second opens "Opening day" (from today to the day of the event) and
   "Opening time", with "In the venue's local time. Buyers see a countdown until then."
6. **"When do online sales end?"**, three choices side by side: "When it starts" (the default for one date), "When it ends" (the default for several days) and "At a set time". The last opens "Last day of sales"
   and "Sales end at". Messages: "Choose the day sales end.", "Choose the time sales end.", "Sales have to end after they open.", "Sales have to end by the time the event ends."
7. **Switch "Waiting room"**, off at first. "For a rush. Buyers queue and are let in a few at a time, each with 10 minutes to choose." Switched on with a set time, also: "Everyone who joins
   before sales open gets a random place, so nobody has to be the fastest." Without one: "Without a set opening time the queue is in order of arrival. Set a time to give everyone the same chance."

5, 6 and 7 are here and not under Details, because they are about selling, and because the venue and its timezone are known by now.

| Rule | Message |
|---|---|
| Ticket name, 1 to 80 characters | Name this ticket. |
| Price needed | Type a price, or 0 for free. |
| Up to 2 decimals, 0 or from ₹1 to ₹5,00,000 | Use ₹0, or a price from ₹1 to ₹5,00,000. |
| Rows with the same ticket name are one ticket type, so they need the same price | "{name}" has two prices. Give them different names, or the same price. |
| At most 50 ticket types | Use at most 50 different tickets. Give sections with one price the same ticket name. |
| Opening day and time needed, when it is a set time | Choose the day sales open. / Choose the time sales open. |
| Opening in the future | That time has passed. Choose a later one. |
| Opening before the event starts, also after its date was changed in step 1 | Sales must open before the event starts. |

The price typed is the organizer's. Under it stands what a buyer pays: "Buyers pay ₹517.18". Say once: "On top of your price, buyers pay a 3% booking fee with GST. What Kataar charges you comes out of your price."
The rupee amount becomes paise by reading the text, never by multiplying a decimal.

**Step 4, Review.** Heading "Ready?"

1. The event as buyers will see it: poster, name, category, date, time, venue, city, about, who is on stage and who supports it.
2. Tickets: name, sections, places, price, and below it "Buyers pay ₹517.18". Then "{places} places. {amount} if every ticket sells, before Kataar's fee.", of a series "12 dates with 30 places each." and the amount of all of them, and "Up to 10 tickets in one order and 10 per person. Buyers have 8 minutes to pay."
3. Opening: "Sales open Fri 2 Jan, 12 noon" or "Sales open as soon as it is on sale". Then "With a waiting room. Everyone who joins before then gets a random place in the queue.", "With a waiting room.
   Buyers queue in the order they come." or "No waiting room. Everyone can choose at the same time."
4. "Change" beside each part, back to its step.
5. The listing check, as on the event's page (block 3a of 3.3). Its buttons lead back to the step. The venue opens in a new tab, so nothing typed is lost, and its address is here as soon as they are back.
6. Two buttons: **"Put on sale"** (raised, asks with the modal of section 7) and "Save as draft".

| What happens | What is shown |
|---|---|
| Save as draft | `/dashboard/shows/<id>` with "Saved as a draft": "Buyers cannot see it. When everything is right, put it on sale from here." |
| Put on sale | Creates, then publishes. `/dashboard/shows/<id>` with "It is on sale" and "Copy link". With an opening ahead: "Buyers can see it now", "Sales open by themselves on {opening}." |
| Created, but publishing failed | The event's page as a draft, with "Saved, but not on sale", the reason, the way to repair it, and its own "Put on sale" |
| Refused by the API | Its message above the buttons, or under the field it is about. `event.starts_in_past` leads to step 1 |
| Connection lost while creating | "We could not tell whether it was saved. Look under Drafts before you try again." with a link to Drafts. No automatic second try: it could create two |
| Venues do not load | Message and "Try again" in step 2. Adding a new venue still works |

**Leaving with unsaved changes:** anything typed and not yet saved asks with the modal of section 7, for links in the app, the browser's Back out of step 1,
and "Cancel" (beside the progress, to Events). Closing or reloading the tab can only show the browser's own question (`beforeunload`): no site can replace it.
A venue already saved stays saved.

**Change a draft** (`/dashboard/shows/<id>/edit`) is the same four steps, filled in from `GET /v1/events/:id`, with the title "Change {name}" and the buttons "Put on sale" and
"Save changes". It needs `PUT /v1/events/:id` (section 4). An event on sale cannot be changed: the address shows "This event is on sale, so it can no longer
be changed here." and a link to it.

### 3.8 Payouts (`/dashboard/money/payouts`)

**Question:** how much is still to be paid to me, when can it leave, and what was sent? **Permission:** `payout.read`; setting up and changing the bank
`payout_account.manage`, which only an owner has. **Data:** `GET /v1/payouts`. Amounts are in rupees. The 2 days and 24 hours below come from
`packages/shared/src/constants/payouts.ts`, never typed into a screen.

| Order | Block | Exact content |
|---|---|---|
| 1 | Needs you | One `Notice`, only when the table of account states below has one |
| 2 | Not paid out yet | The sum of `upcoming`, set with `Amount`. Under it one sentence, from the table below |
| 3 | Coming up | A row per event, soonest `payableAt` first: name, "Can leave from {date}", amount. Opens the event. Before `payableAt` the amount reads "{amount} so far" |
| 4 | Payouts | A row per payout, newest first, the last 50: amount, "{n} events", status words. Pressing it opens the slip in place |
| 5 | Not part of automatic payouts | Only when `elsewhere` has something. One amount per currency, then the text below |
| 6 | Bank account | "{holderName}, account ending {accountLast4}", its state, and "Change bank account" for an owner |

**The rule, once, under block 3:** "Money for an event can leave 2 days after it ends. Everything that is due goes in one transfer a day. Refunds given after
that are taken from the next payout. Less than ₹100 waits for the next event."

The sentence under the large number, first match wins:

| When | Text |
|---|---|
| Sum below 0 | "Refunds came after these events were paid out. Your next sales cover this first." The number keeps its minus |
| No account, something is due | "{due amount} is ready, but there is no bank account to send it to." |
| No account | "Add a bank account before the first event is due." |
| `checking` | "Payouts start once Razorpay has checked your details." |
| `needs_attention` | "Nothing can leave until your bank details are put right." |
| Within 24 hours of `changedAt` | "The bank details are new, so nothing leaves before {changedAt + 24 h}." |
| Something is due, below ₹100 | "{due amount} waits until at least ₹100 is due." |
| Something is due | "{due amount} goes with the next payout. They are made every morning." |
| Otherwise | "Nothing is due yet. The first of it can leave from {earliest payableAt}." |

"Due" is the sum of rows whose `payableAt` has passed, negative ones included, and is named only when above 0. If it is not, go on to the next line.

**Account states:** `Notice` at the top, and the words in block 6. "Payouts" stays readable in all of them.

| `account` | Notice, for an owner | Notice, for others | Block 6 |
|---|---|---|---|
| `null` | "Tell us where to send your money." Button "Set up payouts" | "There is no bank account yet. Only an owner can add one." | Left out |
| `checking` | None | None | "Razorpay is checking these details. We ask once a day, and cannot say how long it takes." |
| `active` | None | None | "Ready for payouts" |
| `needs_attention` | Amber: "Razorpay will not pay this account yet. Check the bank details and send them again." Button "Check details" | Amber: "Razorpay will not pay this account yet. An owner has to check the bank details." | "Needs correct details" |

**Payout states.** We say what we know: when it was sent, and what Razorpay reported. Never "arrives by".

| `status` | In the row | In the slip |
|---|---|---|
| `pending` | Being prepared | "It is being handed to Razorpay." |
| `sent` | On its way | "Razorpay has it and is paying your bank. We ask once a day whether it got there, so your bank may show it first." |
| `paid` | Paid on {paidAt} | "Reported as paid on {paidAt}. If you cannot find it, give your bank this reference." Then `bankReference` with "Copy". Without one: only the first sentence |
| `failed` | Did not go through, in amber | "Razorpay did not accept it, so it never left. The money is back in your balance, and goes with the next payout." On all but the newest payout: "Razorpay did not accept it, so it never left. The money went back to your balance." |

**The slip** is the receipt paper: "Payout", the date it was made, a line per event with its amount (a negative one ends with "refunds after its payout"), dashed line, the
total set large, then the text above.

**Block 5 text:** "This is yours, but it was taken through Stripe or in another currency. Automatic payouts cover only rupees taken through Razorpay."

**Primary action:** "Set up payouts" when there is no account, "Check details" when it needs attention, otherwise none. There is no "Pay me now": the API has none.

| State | What is shown |
|---|---|
| Loading | Title, tabs, the headings of blocks 2 and 4, and bars |
| Error | The message and "Try again". What is on screen stays |
| Nothing sold, no payouts | "Nothing to pay out yet", "It adds up here from the first paid ticket." The notice for a missing account stays, so setting up can come first |
| No payouts yet | Block 4: "No payouts yet". The rule under block 3 says when |
| Refused | "Your role cannot see payouts" |

**Phone:** 1 to 6 in one column; row amount on the right of line 1, state on line 2. **Wide:** 1 across, 2, 3, 5 left; 4, 6 right.

**Set up payouts** (`/dashboard/money/payouts/account`), one page, no steps. **Question:** where should the money go? **Permission:** `payout_account.manage`; anyone else:
"Your role cannot set up payouts", with "Only an owner can." instead of the usual line. **Data:** `POST /v1/payout-account`.

Above the form: "Razorpay pays you, so it needs to know who you are. **We pass your PAN and account number on to Razorpay and do not keep them.** We keep the account holder's name
and the last 4 digits."

| Group | Field | Control | Rule | Message |
|---|---|---|---|---|
| Who you are | Business type | select, "Choose one" | needed | Choose the type of business. |
| | Legal name | text, hint "Exactly as on the PAN card." | needed | Type the name on the PAN card. |
| | PAN | text, shown in capitals | 5 letters, 4 digits, 1 letter | A PAN looks like ABCDE1234F. |
| Your bank | Account holder | text, hint "As the bank has it." | needed | Type the name the account is under. |
| | Account number | text, spaces ignored | `ACCOUNT_NUMBER_PATTERN` | An account number has 5 to 20 digits or letters. |
| | Account number again | text | the same | The two account numbers are different. |
| | IFSC | text, shown in capitals, hint "On your cheque book, or in your bank's app." | 4 letters, a zero, 6 letters or digits | An IFSC looks like HDFC0001234. |

- Button "Send to Razorpay". Beside it "Not now", to Payouts. Under it: "Every owner gets an email about this, and no payout leaves for 24 hours."
- PAN and account number never go in the address, in the browser's storage, in a log or in an error report. The fields switch off autofill, and are emptied once sent.
- **Done:** Payouts, with "Sent. Razorpay is checking your details." **Refused:** the message above the button or under its field, and nothing typed is lost.
- **Connection lost:** "We could not tell whether it was sent. Look at Payouts before you try again." No automatic second try.
- **An account exists,** in any state: the address shows only "Your bank" with "The account ending {accountLast4} stays in use until you save.", and
  "Change bank account", which asks with the modal of section 7 and sends `PUT /v1/payout-account/bank`. Done: "Changed. No payout leaves before {changedAt + 24 h}."
  With `needs_attention` it adds: "If your bank details are right, the trouble is with your PAN or legal name. Those cannot be changed here yet."

### 3.9 Sales report (`/dashboard/money/report`)

**Question:** how did we do in this period, on which days, and which events did it? **Permission:** `order.read`. **Data:** `GET /v1/reports/sales`, `GET /v1/events` for the filter.

| Order | Block | Exact content |
|---|---|---|
| 1 | Filters | Period and Event, both kept in the address (`period=`, or `from=&to=`; `eventId=`) |
| 2 | Tickets sold | The number, large. "{from} to {to}, days in India." Below it, when above 0: "{n} of them refunded since", "{amount} sold outside Kataar's payments, not in the receipt" |
| 3 | Day by day | A stroke per day (`DayStrokes`, section 7). Above it the chosen day: "Sat 10 Jan: 42 tickets, ₹37,800 sold, ₹1,800 refunded". The best day is chosen at first |
| 4 | Receipt | The receipt of 3.6 for the period, one per currency |
| 5 | By event | The rows of 3.6 with "{n} tickets" added, most tickets first. Left out when one event is chosen |
| 6 | Every day | Folded: a table of day, tickets, sold, refunded. Days without either are left out |

- **Period:** Last 7 days, Last 30 days (default), This month, Last month, Choose dates (two presses, 366 days at most). Up to 92 days there is a stroke per day, above that one
  per week: "Week from 5 Jan: ...".
- **A sale counts on the day it was made, a refund on the day it was given.** So a finished period never changes. A sentence under block 4 says so.
- Tickets include free and box office ones. Money is only what came through Kataar, so that it agrees with the Money page.

**Primary action:** "Download orders", under block 2, quiet and not raised. It gives a CSV of the orders in the chosen period and event. The button is busy until the file is there, then "Downloaded".
Hint: "Has your buyers' names and email addresses. Share it with care."
Columns: Order, Sold at, Status, Event, Event starts, Buyer, Email, Tickets, Currency, Total, Refunded, Fee, GST on fee, Yours, Payment company, Payment id. Amounts are plain numbers with decimals.

| State | What is shown |
|---|---|
| Loading | First time: bars. After a filter: the old figures stay, dimmed, "Looking" is announced |
| Nothing in the period | "Nothing sold in these days" and "Look at the last 30 days", or, for those 30 days, "Choose a longer period to see older sales." Blocks 3 to 6 and the download are left out |
| Only refunds in the period | Blocks 2 to 6 as usual, with 0 tickets |
| Nothing ever sold | "No sales yet", "This report starts with the first ticket sold." |
| Error | The message and "Try again". Filters stay as set |
| Download failed | Beside its button: "The file could not be made. Try again." The report stays |
| Refused | "Your role cannot see sales" |

**Phone:** 1 (two buttons side by side, opening sheets), 2, 3, 4, 5, 6. **Wide:** 2, 3, 5, 6 left; 4 right.

### 3.10 API keys (`/dashboard/settings/developers`, first panel)

**Question:** which programs can act for us, and are they still used? **Permission:** `api_key.manage`. **Data:** `GET`, `POST /v1/api-keys`, `DELETE /v1/api-keys/:id`.

1. Panel "API keys", with "New key" at its end. Under the title: "A key lets your own software sell, refund and read orders. Keep it out of websites and apps."
2. "New key" opens one field in place: "Name", hint "What will use it, for example Box office till." Button "Create key", and "Cancel".
3. After creating, the field gives way to the new key (`SecretOnce`, section 7): "Copy this key now. It is not shown again."
4. Rows, newest first: name, "{start}... Created {createdAt}. Last used {lastRequest}." or "Never used.", and "Revoke", which asks with the modal of section 7.

| State | What is shown |
|---|---|
| Loading, error | Two rows of bars in the panel, or "Your keys did not load. {Why}" with "Try again" |
| Empty | "No keys yet", "You only need one to connect your own software." |
| Name missing | "Give the key a name." |
| Creating failed | The message under the field; the name stays |
| Lost connection while creating | "We could not tell whether a key was made. If a new one is in the list, revoke it: its secret is gone." The list loads again |
| Revoked | The row goes, and a toast says "Key revoked: {name}" |

**Primary action:** "Create key", only while the field is open. **Phone:** "Revoke" on its own line under the details.

### 3.11 Webhooks (same page, second panel, and `/dashboard/settings/developers/webhooks/<id>`)

**Question:** does our software hear about each sale, and if not, why? **Permission:** `webhook.manage`. **Data:** the webhook routes of section 4.
On the Developers page:

1. Panel "Webhooks", with "Add an address" at its end. Under the title: "We tell your software the moment something is booked or cancelled. If it does not answer, we keep trying for 3 days."
2. Rows: the address without `https://`, then the events and how it is doing: "Booking confirmed, booking cancelled. Last one delivered {when}." or, in amber, "Last one failed {when}.", or
   "Nothing sent yet.", or "Off". The whole row opens its page.
3. **Empty:** "No addresses yet", "Add one, and we tell your software about every order and refund."

"Add an address" opens in place:

| Field | Control | Rule | Message |
|---|---|---|---|
| Address | text, "https://" as placeholder | https, and reachable from the internet | Use a full address that starts with https://. / The API's message, when it refuses the address |
| Tell it about | two checkboxes: "A booking is confirmed", "A booking is cancelled" | at least one, both set at first | Choose at least one. |

Button "Add address". Then the signing secret (`SecretOnce`): "Copy this signing secret now. It is not shown again. With it your software can check that a message is really from Kataar."
"I have saved it" leads to the page of the address.

**One address:**

| Order | Block | Exact content |
|---|---|---|
| 1 | Heading | The address, "On" or "Off", and "Turn off" (asks, section 7) or "Turn on" |
| 2 | Try it | "Send a test". Hint: "Sends a made-up booking, marked as a test." |
| 3 | Deliveries | Newest first, 50 at a time, as a long list (section 0). Tabs: All, Failed (`?state=failed`) |
| 4 | Settings | Address, events, "Save". Then "Remove this address" (asks) |

A delivery is a row: event in words ("Booking confirmed", "Test"), time, state, and "Send again" at its end.

| `state` | Text | "Send again" |
|---|---|---|
| `waiting`, 0 tries | "Waiting to be sent" | no |
| `waiting`, 1 or more | "Trying again. {n} tries so far, the last answer was {status}." | no |
| `delivered` | "Delivered, answer {status}", and "after {n} tries" above 1 | yes |
| `failed` | Amber: "Gave up after {n} tries. The last answer was {status}." | yes |

- No `responseStatus`: "there was no answer" in place of "the last answer was {status}".
- "Send again" makes a new row at the top and does not ask. Under the list, once: "Your software may get the same booking twice, so it should check the id."
- While something at the top is waiting and the page is visible, ask again every 3 s for the first 30 s after a test or "Send again", then every 15 s.

| State | What is shown |
|---|---|
| No deliveries | "Nothing sent yet", "Send a test to see if your software answers.", also under Failed |
| No failed ones | "Nothing failed", "What we sent has arrived, or is still being tried." |
| Off | "Off. Bookings made now are not sent, and are not sent later either." "Send a test" and "Send again" are disabled |
| Test delivered | The row says it. No celebration: the answer code is the news |
| Loading, error | As in 3.10. A failed action says so beside its button |
| Unknown address | "We could not find this webhook". Link to Developers |

**Primary action:** "Send a test" while nothing was delivered yet, after that none. **Phone:** 1, 2, 3, 4; a delivery has event and time on line 1, state on line 2, "Send again" on line 3.
**Refused, both panels:** "Your role cannot see developer settings".

### 3.12 Activity (`/dashboard/settings/activity`)

**Question:** who did this, and when? **Permission:** `audit.read`. **Data:** `GET /v1/audit-events`.

1. Three filters in the address: Person ("Everyone", then people, API keys and "Kataar"), Kind (below) and Dates, as on Orders.
2. Entries under a heading per day in the person's timezone: "Today", "Yesterday", "Sat 10 Jan 2027". An entry is one sentence with the names in bold, and the time at its end. What it was done to is
   a link when it has a page (event, order, team, developers).
3. A long list (section 0). New entries do not push in by themselves; reloading shows them.

**Primary action:** none. Nothing here can be changed or removed, and the page says so once, at the end: "Entries cannot be changed or deleted, not even by an owner."

**Kind starts at "Everything except sales".** Every ticket sale writes an entry, and one flash sale would bury a changed role under ten thousand rows.

| Kind | `action` | Sentence, after the name of who did it |
|---|---|---|
| Events | `event.created`, `event.updated` | created {event}, changed the draft of {event} |
| | `event.published` | put {event} on sale |
| | `event.sales_closed`, `event.sales_reopened` | closed sales for {event}, reopened sales for {event} |
| | `event.cancelled` | cancelled {event} |
| | `event.date_changed` | moved {event} from {old} to {new} |
| | `event.pass_followed` | let {pass} reach one of its dates that was moved |
| | `event.deleted` | deleted the draft of {event} |
| | `event.opening_changed` | changed when sales open for {event} |
| | `event.batches_changed` | changed the batches of {event} |
| | `event.description_changed` | changed the description of {event} |
| | `event.video_changed` | changed the video of {event}, or took it away |
| | `greeting.asked`, `greeting.arrived`, `greeting.changed`, `greeting.removed` | made a link for a greeting from {performer}, received a greeting from {performer} (Kataar), showed or hid it, removed it or its link |
| | `event.type_changed` | changed what {event} is |
| | `event.people_changed` | changed who is on stage or supports {event}, or, when Kataar did it, took a picture next to a name off {event} |
| | `event.rules_changed` | changed the age, the languages or the terms of {event} |
| | `venue.created` | added the venue {venue}, {capacity} places |
| | `venue.map_changed` | changed the map of {venue} |
| | `venue.place_changed` | changed the address or the gates of {venue} |
| Refunds | `booking.refunded` | refunded {amount} on order {reference} |
| | `booking.returned` | gave back order {reference}, because the event was moved |
| | `booking.taken_back` | cancelled order {reference}: a sale at the box office, or free tickets. When something was paid: To give back by hand: {amount} ({Cash, UPI or Card}) |
| | `refund.retried` | tried the refund of {amount} on order {reference} again |
| Team | `invitation.created`, `invitation.cancelled` | invited {email} as {role}, cancelled the invitation for {email} |
| | `member.added` | joined as {role}, or added {name} as {role} when someone else did it |
| | `member.role_updated` | changed {name} from {role} to {role} |
| | `member.removed` | removed {name}, or left the team when it was themselves |
| Organization | `organization.created`, `organization.updated` | opened the store, renamed the organization to {name} |
| Kataar | `organization.checked`, `organization.check_open`, `event.taken_off_explore`, `event.back_on_explore`, `event.sales_stopped`, `event.stop_lifted` | "checked the store. Explore shows its events", "stopped the sales of {event}. {reason}", and so on |
| | `event.picked`, `event.unpicked` | picked {event} for a list on Explore, or took it off that list |
| | `event.explore_changed` | let Explore show {event}, or took it off |
| | `organization.profile_changed` | changed what buyers read about who sells |
| Payouts | `payout.created`, `payout.failed` | made a payout of {amount}, could not send a payout of {amount} |
| | `payout_account.created`, `payout_account.change_requested`, `payout_account.changed` | set up payouts to the account ending {last4}, asked to change the bank account to the one ending {last4}, changed the bank account to the one ending {last4} |
| Developers | `api_key.created`, `api_key.revoked` | made the API key {name}, revoked the API key {name} |
| | `webhook.created`, `webhook.updated`, `webhook.removed` | added, changed or removed the webhook address {host} |
| | `webhook.turned_on`, `webhook.turned_off` | turned the webhook address {host} on or off |
| Downloads | `orders.downloaded` | downloaded the orders from {from} to {to} |
| Sales | `booking.created` | sold {amount}, order {reference}, or gave out free tickets, order {reference} |
| | `booking.cancelled` | gave {amount} back for a cancelled event, order {reference}, or took back the tickets of a cancelled event, order {reference}. One for each order, so it stands with the sales |

- Who: a person's name, or their email without one; "API key {name}"; "Kataar" for `system`. Someone who left keeps their name. What no longer has a name shows its kind and the last 8
  characters of its id: "event 9F2C41AB".
- An action this version does not know shows its own name in plain type, never an empty row.

| State | What is shown |
|---|---|
| Loading | Bars. After a filter the old entries stay, dimmed |
| Nothing matches | "Nothing like that so far", "Try another person, another kind or other dates." and "Clear filters" |
| Empty | Cannot happen: opening the store is the first entry |
| Error | The message and "Try again". For the next page beside "Show more", and the entries stay |
| Refused | "Your role cannot see the activity" |

**Phone:** filters as two buttons, then sentence, with the time under it. **Wide:** the time stands in a narrow column on the right.

### 3.13 Venues (`/dashboard/shows/venues`)

Reached by the link "Venues" on Events. Everyone in the organization sees it; adding and drawing need `catalog.write`.

- **List:** newest first, each with city, places, and "With a map" or "No map yet". At its end "Draw the map" or "Open".
- **Empty:** "No venues yet", "Add a place once, with its sections and seats, and use it for every event there." Without `catalog.write`: "They show up here once your team adds one."
- **Add a venue** (`/venues/new`): the form of 3.7. Saving it opens the venue's own page.
- **One venue** (`/venues/<id>`): the map editor, "Getting there", then its sections. Without `catalog.write` everything can only be looked at.
  Without a map they read "No map yet", "Buyers choose from a list of sections until there is one." The map's frame stands there while it loads.
- **Getting there** turns into a form in place, also while tickets sell: the address, the place on the map, and up to 40 gates, each with its name, how to find it, its place, and who enters there.
  - A place is one field: "In Google Maps, press the place and hold, or right-click it. Copy the two numbers and paste them here." Or "Use where I am now", for whoever stands there.
  - A gate more than 5 km from the venue asks "Is this right?", "The two numbers may be in the wrong order." It can still be saved.
  - A section enters by one gate. Choosing it at another takes it from the first. A section without one is open to every gate.
  - Tickets that were sold before name the new gate as well.

**The editor**
- A venue without a map starts with a stage and its sections in rows, ready to save. "Arrange in rows" does the same later.
- Press a section or the stage to choose it, drag to move it, half a seat at a time. A pink line shows when it is exactly
  in line with the stage. The round handle turns it in steps of 5 degrees.
- Beside the map, for the chosen part: Turn, Bend, Across, Down; for a standing section and the stage also Width and Depth; for the
  stage its name and shape. The arrow keys move the chosen part, with Shift ten times as far.
- "Undo" takes back one step. Leaving with changes asks first.
- Sections that lie on top of each other are named in a note. They can still be saved.
- "Save map": "Map saved. Buyers see it within five minutes." "Remove map" does it at once; buyers then choose from the list, and "Put it back" undoes it.

### 3.14 Box office (`/dashboard/shows/box-office`)

**Question:** which event do I sell for, and what has to be in the till? **Permission:** `order.read` for the till, `sale.operate` for selling.
**Data:** `GET /v1/events?when=upcoming`, `GET /v1/reports/till?day=`.

1. "Sell tickets for": the events that are on sale, soonest first, until they are over, each with "Sell".
2. "The till": a day, today at first. For each way to pay the money that has to be there, "{n} tickets sold", and what was given back. "A day in India. What Kataar was paid is not here: that is under Money."

**Selling** (`/dashboard/shows/<eventId>/box-office`), for `sale.operate`. **Data:** the store's event, map and live places, `GET /v1/events/:id/sales` for whether it is on sale, `POST /v1/events/:id/holds`, `POST /v1/holds/:id/confirm`.

| Step | What is shown |
|---|---|
| "Who is next?" | The map and the sections that buyers see, without the limit per person. Below them what is chosen, its price, and "Hold {n} tickets". On a keyboard a number sets how many, and Enter holds them. With one single standing section, one ticket is chosen already |
| "Take the payment" | The amount, very large. "Held until {time}". Paid by: Cash, UPI, Card, Free, with the last one chosen. "Name, if they like" and "Email, if they like". "Sell {n} tickets", which Enter does, and "Let them go" |
| Sold | "Sold: 2 tickets, ₹1,000, cash", and the first step again at once, with the keyboard on its button |

- **In batches:** the price of the first batch that is not over, also before it opens online, with its name beside it. When it is dearer by the time of "Hold", the words of 2.4.1a: "Early bird has just sold out", "1 ticket is ₹2,500 now, not ₹1,500. Nothing is held yet." The next press takes the new price.
- **Just sold:** the last five of this visit, each with its order number, "Print" and "Cancel order", then "All orders of this event".
- **On paper** one strip for each ticket: store, event, date, venue, place, price, "1 of 3" and the order number, large. No entry code (`docs/decisions/phase-6.5.md`, O10).
- **Time ran out:** back to the first step with "Not sold", "Time ran out, and the tickets went back on sale. Hold them again. If you have the money already, do not take it twice."
- **No answer to "Sell":** "We could not tell", "It may be sold already. Press Ask again before you do anything else: nothing is sold twice." How it was paid, the name and the address can no longer be changed, "Let them go" is gone, and the button reads "Ask again". What it then says of the payment is what the API has.
- **Not on sale:** "Nothing can be sold now", with the reason: sales are closed, the event is cancelled, or Kataar has stopped it. Once online sales have ended it still sells.
- **No event on sale:** "Nothing is on sale", "An event that you put on sale can be sold here too, until it is over."

## 4. API

**Discover, venues and creating** (types in `packages/shared/src/contracts/discover.ts` and `catalog.ts`):

| Route | Guard and permission | State |
|---|---|---|
| `GET /v1/discover` | public | exists. `q`, `category`, `type`, `city`, `from`, `to`, `maxPriceMinor`, `language`, `sort`, `limit` (24), `perDay` (all), `cursor`; answers `events`, `days` (which of them belong to which day, and how many that day has), `counts` (total, cities, categories, types, languages and prices, with the first page only), `nextCursor`, `now` |
| `GET /v1/discover/shelves` | public | exists. `city`; answers `weekend`, `picked`, `affordable`, `forChildren`, `nextWeekend`, `fresh`, `festivals`, `outdoors`, `inLanguage`, `elsewhere` and `now`. Kept for 15 seconds |
| `GET /v1/discover/suggestions` | public | exists. `q` (may be empty), `city`; answers `city`, `kinds`, `cities`, `events`, `performers`, `stores`, three of each at most |
| `GET /v1/discover/overview` | public | exists, for the sitemap. Answers `groups` (how much of each kind is on in each city) and `events` (their addresses) |
| `GET /v1/venues` | Principal, any member | exists. The newest 100, with sections and `hasMap` |
| `GET /v1/venues/:id` | Principal, any member | exists. With rows, placements and stage |
| `PUT /v1/venues/:id/place` | `catalog.write`, writes `venue.place_changed` | exists. Address, coordinates and all gates, whole each time. 422 `venue.duplicate_gate`, `venue.section_two_gates`, `venue.unknown_section` |
| `PUT /v1/venues/:id/map` | `catalog.write`, writes `venue.map_changed` | Every section's placement and the stage, or no sections for no map. 422 `venue.map_incomplete`, `venue.unknown_section`, `venue.invalid_placement` |
| `POST /v1/venues`, `POST /v1/events`, `GET /v1/events/:id`, `POST /v1/events/:id/publish` | as today | exist, with `city`, `type` or `suggestedType`, and `description`. `category` alone still works |
| `PUT /v1/events/:id/people` | `catalog.write`, writes `event.people_changed` | exists, also while on sale. `performers` and `sponsors`, whole each time, in their order. An entry sent with its `id` stays the same one, and one without `pictureId` keeps its picture. `?dates=coming` for a series. With an old `version` 409 `event.changed`. 422 `event.name_twice`, `media.not_ready` |
| `PUT /v1/events/:id/rules` | `catalog.write`, writes `event.rules_changed` | exists, also while on sale. `minAge`, `languages`, `terms` |
| `PUT /v1/events/:id/visit` | `catalog.write`, writes `event.visit_changed` | exists, also while on sale. `level`, `included`, `notIncluded`, `bring`, `weather`, `openingHours`, `setting`, `forChildren`. What is left out stays, and null takes back |
| `GET`, `PUT /v1/organizer-profile` | any member reads, `organization.update` saves, so no API key can | exists. Legal name, address, email, phone, GSTIN |
| `POST /v1/videos`, `POST /v1/videos/:id/sent`, `GET /v1/videos/:id` | `catalog.write` | exist, as for pictures. 503 `media.videos_off` where videos are switched off |
| `PUT /v1/events/:id/video` | `catalog.write`, writes `event.video_changed` | exists, also while on sale. `videoId`, `words`; `?dates=coming` for a series |
| `GET`, `POST /v1/events/:id/greetings`, `PUT`, `DELETE /v1/greetings/:id` | `catalog.write` | exist. `POST` answers the link, and no other answer has it. It takes `performerId`, one of the event's `performers`, else 422 `greeting.not_on_stage`. `PUT` takes `shown`, `onAllDates` and `words`, and answers 409 `event.cancelled` after cancelling |
| `GET /v1/greeting-links/:token`, `POST .../videos`, `POST .../videos/:id/sent` | whoever has the link | exist, and are not in the public description. 404 for a link that is unknown or was taken back. 422 `greeting.link_expired`, `greeting.event_over`, `greeting.event_off`, `greeting.too_many_tries`, 409 `greeting.link_used` |
| `PUT /v1/events/:id/type` | `catalog.write` | exists, also while on sale. `type`, or `suggestedType` when none fits; answers the event |
| `POST /v1/events/:id/cancel` | `catalog.write` and `order.refund`, people only, writes `event.cancelled` | exists. 202 with the event. 403 `event.cancel_needs_person`, 409 `event.not_published`, `event.over`, `series.cancel_pass_first` with `details.passId` |
| `PUT /v1/events/:id/date` | `catalog.write` and `order.refund`, people only, writes `event.date_changed`, and `event.pass_followed` for a pass that has to reach further | exists. `startsAt`, `endsAt`, `doorsAt`, `version`. 403 `event.move_needs_person`, 409 `event.moved_too_often` with `details.againAt`, `event.changed`, `event.stopped`, 422 `event.moved_too_soon`, `series.same_start`, `series.pass_cannot_follow`, `batch.cannot_follow` with `details.batch`, `details.ticketType` and `details.isPass` |
| `PUT /v1/events/:id/batches` | `catalog.write`, writes `event.batches_changed` | exists, while on sale. `ticketType`, all of its `batches` and `version`; those that have opened, ended or been bought online go back as they are, and those that the door has sold keep name, price, number and place. 409 `batch.already_open`, `batch.already_sold`, `event.changed`, 422 `batch.after_sales`, `batch.price_falls` and the other rules of D2 |
| `DELETE /v1/events/:id` | `catalog.write`, writes `event.deleted` | exists, for what was never on sale. Otherwise 409 `event.was_on_sale` |
| `POST /v1/orders/:id/cancel` | `sale.operate`, or `order.refund` for a buyer's free order, writes `booking.taken_back` | exists. 409 `order.paid_through_kataar` |
| `POST /v1/store/:store/bookings/:id/return` | the buyer, writes `booking.returned` | exists. 409 `return.not_moved`, `return.too_late`, `return.event_cancelled`, `return.paid_outside` |
| `GET /v1/events/:id/cancellation` | `order.read` | exists. Whom it reaches, how far the refunds are, what was paid outside Kataar, and `passFirst` |
| `POST /v1/events/:id/refunds/retry` | `order.refund`, writes `refund.retried` for each | exists. 202 with `refunds`, how many refused ones are tried again. None is not an error |

**Added for these screens** (both exist):

1. **`left: 'many' | 'few' | 'none'` on each event of `GET /v1/discover` and `GET /v1/store/:slug`.** `none` when nothing is free, `few` at 10% of capacity or less, the same rule as "Nearly gone".
   A word and not a number, so it can be up to 45 seconds old and says nothing about an organizer's sales. Without it the list sends people to sold-out events.
   `GET /v1/store/:slug/events/:id` answers `hasMap`, so that the page can keep the map's place from the start.
2. **`PUT /v1/events/:id`, for drafts only,** `catalog.write`, same body and rules as `POST /v1/events`, replacing ticket types as well. Not a draft: 409 `event.not_draft`. It locks the
   row, as publishing does, refuses a `version` that is no longer the current one, and writes `event.updated` to the audit log.

**Later:** `category` and `city` on `ShowRow`, `city` on `TicketView`, a request key that makes `POST /v1/events` safe to repeat, an event kept off
Discover.

**Business tools (3.8 to 3.12).** Permissions first: `payout.read` for owner, admin and finance, `payout_account.manage` for owner only (so `admin` can no longer be the whole list), `webhook.manage` for owner
and admin. API keys get none of the three that manage something. Dates in the report are days in India, `YYYY-MM-DD`, both included.

| Route | Permission | Answers |
|---|---|---|
| `GET /v1/payouts` | `payout.read` | `account`, `upcoming`, `payouts`, `elsewhere` |
| `POST /v1/payout-account`, `PUT /v1/payout-account/bank` | `payout_account.manage`, people only | Nothing (204), so the page loads `GET /v1/payouts` again. A second `POST` answers 409 `payout_account.exists` |
| `GET /v1/reports/sales?from&to&eventId` | `order.read` | Per currency a `Receipt` with `outsideMinor`; `tickets` and `refundedTickets`; per day `tickets`, `salesMinor`, `refundedMinor`; per event the same with a `Receipt` |
| `GET /v1/reports/till?day&eventId` | `order.read` | `day` in India, today when it is left out. Per currency and way to pay: `orders`, `tickets`, `soldMinor`, `returnedMinor` |
| `GET /v1/reports/orders.csv?from&to&eventId` | `order.read`, writes `orders.downloaded` | The file. Text that starts with `=`, `+`, `-` or `@` is made harmless, because buyers choose their own names. The last column says how an order was paid at the box office |
| `GET`, `POST /v1/api-keys`, `DELETE /v1/api-keys/:id` | `api_key.manage` | exist |
| `GET`, `POST /v1/webhooks`, `GET`, `PATCH`, `DELETE /v1/webhooks/:id` | `webhook.manage` | id, url, events, enabled, `lastDelivery`; the secret only from `POST` |
| `GET /v1/webhooks/:id/deliveries?state&cursor` | `webhook.manage` | id, event, createdAt, state, `responseStatus`, tries; `nextCursor` |
| `POST /v1/webhooks/:id/test`, `POST /v1/webhooks/:id/deliveries/:deliveryId/resend` | `webhook.manage` | The new delivery |
| `GET /v1/audit-events?actor&kind&from&to&cursor` | `audit.read` | who did what to what, by name; `nextCursor` |

**For the developer:** once payouts take money out of `organizer_payable`, `yoursMinor` may no longer be its plain balance. Leave payout entries out of it, or the receipt stops adding up.

**The organizer and wallet reads.** Types go in `packages/shared/src/contracts`, dates are `Date`. Money is an integer in minor units, always with `currency`.
Every tenant query runs in `withTenant`. "Not yours" answers 404. Lists take `limit` (default 50, 1 to 100) and `cursor`, and answer `nextCursor: string | null`.

| # | Route | Guard and permission | Query |
|---|---|---|---|
| 1 | `GET /v1/events` | Principal, any member | `when`: `upcoming` (default, soonest first), `draft` (newest first), `over` (latest first); paging |
| 2 | `GET /v1/events/:id/sales` | Principal, any member | none |
| 3 | `GET /v1/orders` | Principal, `order.read` | `eventId`, `status`, `refundRefused=true`, `q` (2 to 254 characters), `from` and `to` (moments; `to` is left out); paging |
| 4 | `GET /v1/orders/:id` | Principal, `order.read` | none |
| 5 | `GET /v1/money` | Principal, `order.read` | none; newest 100 shows |
| 6 | `GET /v1/account/tickets` | Session, own data | none; newest 200 tickets per store, 20 stores |
| 7 | `GET /v1/account/wishes`, `GET /v1/account/wishes/events` | Session, own data | none; the ids of what is saved and waited for, and the cards of those that are not over |
| 8 | `PUT`, `DELETE /v1/account/saved/:eventId` | Session, own data | none; 100 per person |
| 9 | `PUT`, `DELETE /v1/account/waits/:eventId` | Session, own data | none; 20 per person |
| 10 | `POST /v1/account/waits/stop` | public, with the `code` from a mail | none |
| 11 | `GET /v1/events/names` | Principal, any member | none; the names of at most 500 events, without drafts, to choose one |

```ts
// 1
interface ShowRow {
  id: string; name: string; startsAt: Date; status: EventStatus; publishedAt: Date | null;
  salesOpenAt: Date | null; waitingRoom: boolean; // null: when it is published
  venue: { name: string; timezone: string };
  capacity: number; sold: number; held: number; available: number; soldLastHour: number; // tickets
  sales: { grossMinor: number; currency: string } | null; // null without order.read
}
interface ShowList { now: Date; shows: ShowRow[]; nextCursor: string | null }

// 2
interface ShowSales {
  now: Date; show: ShowRow; holdTtlSeconds: number; maxTicketsPerHold: number; maxTicketsPerPerson: number | null;
  sections: { id: string; name: string; kind: SectionKind; ticketType: string; priceMinor: number; currency: string;
              capacity: number; sold: number; held: number; available: number }[];
  waiting: number; // how many people want to hear when places come back, rounded down to fives, never who
  money: Receipt | null; // null without order.read, and before the first paid sale
}

// 3
type OrderStatus = 'sold' | 'refunding' | 'refunded' | 'cancelled'; // cancelled: its event was called off, and Kataar had no money of it
interface OrderRow {
  id: string; reference: string; status: OrderStatus; refundRefused: boolean; createdAt: Date;
  event: { id: string; name: string; startsAt: Date; timezone: string };
  buyer: { name: string; email: string } | null; // null: placed by the organizer
  tickets: number; totalMinor: number; bookingFeeMinor: number; // paid on top of the total, 0 outside Kataar's payments
  currency: string; provider: PaymentProviderName | null;
}
interface OrderList { orders: OrderRow[]; nextCursor: string | null }

// 4
interface OrderView extends OrderRow {
  venue: string; checkoutId: string | null;
  lines: { id: string; section: string; seat: { row: string; number: number } | null; ticketType: string; priceMinor: number; cancelled: boolean }[];
  payment: { provider: PaymentProviderName; providerPaymentId: string; feeMinor: number; gstMinor: number; yoursMinor: number } | null;
  refunds: { id: string; reason: RefundReason; status: RefundStatus; amountMinor: number; currency: string;
             providerRefundId: string | null; createdAt: Date; updatedAt: Date }[];
}

// 5
interface Receipt { currency: string; salesMinor: number; refundedMinor: number; feeMinor: number; gstMinor: number; yoursMinor: number }
interface MoneyView {
  totals: (Receipt & { owedToBuyersMinor: number; outsideMinor: number })[];
  shows: (Receipt & { event: { id: string; name: string; startsAt: Date; timezone: string } })[];
}

// 6
interface StoreName { name: string; slug: string }
interface MyTickets {
  now: Date;
  holds: { id: string; store: StoreName; event: TicketView['event']; tickets: number; totalMinor: number; bookingFeeMinor: number; currency: string; expiresAt: Date }[];
  tickets: (TicketView & { store: StoreName })[];
  refunds: { id: string; store: StoreName; event: TicketView['event']; reason: RefundReason; status: RefundStatus;
             amountMinor: number; currency: string; createdAt: Date; updatedAt: Date }[];
}
```

**Where each figure comes from**

| Field | Source |
|---|---|
| `capacity` | Sum of `venue_sections.capacity` through `event_sections`. Works for drafts too |
| `sold` | `bookings` with `cancelled_at` null, joined to `holds`: length of `seat_ids`, plus `hold_ga_items.quantity` |
| `held` | The same count over `holds` with `status = active` and `expires_at` after now. Do not use `ga_buckets.held`: it includes holds that ran out |
| `available` | `capacity - sold - held` |
| `soldLastHour` | `sold`, for bookings created in the last hour |
| `sales.grossMinor` | Sum of `bookings.total_minor`, not cancelled. Includes box office, so it can differ from Money |
| `sections[]` | The same counts by section: `event_seats` for reserved, `ga_buckets.section_id` through `hold_ga_items` for standing |
| Order set | `bookings`, plus `checkouts` in `refunding` or `refunded` with no `booking_id`. Newest hold id first |
| `reference` | Last 8 characters of the hold id, in capitals |
| Order `status` | `refunding` and `refunded` from `checkouts.status`, `cancelled` when only `bookings.cancelled_at` is set, otherwise `sold` |
| `refundRefused` | Any `refunds.status = failed` for the checkout |
| Order `createdAt` | `bookings.created_at`, or `checkouts.created_at` when there is no booking |
| Order `tickets`, `lines` | `tickets` of the booking, cancelled ones too, with `venue_sections`, `venue_seats`, `ticket_types`. None when nothing was sold |
| `buyer` | `user` through `holds.buyer_id` |
| `payment` | `checkouts`; fee, GST and yours from the `ledger_lines` of its `sale` entry. When there is no sale entry they are 0 |
| `salesMinor` | `gateway_clearing` in `sale` entries. The entry's `reference_id` is the checkout |
| `refundedMinor` | `refunds_payable` in `sale_reversal` entries. The `reference_id` is the refund |
| `feeMinor`, `gstMinor`, `yoursMinor` | Balances of `platform_fee_revenue`, `gst_payable`, `organizer_payable`, sign turned |
| `owedToBuyersMinor` | Balance of `refunds_payable`, late and duplicate payments included |
| `outsideMinor` | `bookings` not cancelled, total above 0, without a checkout |

**For the developer**
- `salesMinor - refundedMinor - feeMinor - gstMinor = yoursMinor` must hold for every receipt. Test it.
- Never count `event_seats` for a list: one demo ground has 50,544 seats. One event's page may.
- `q` matches part of the email, or the reference when it is 8 hexadecimal characters. Escape `%` and `_`. Never log it.
- Orders need indexes on `(org_id, hold_id)` in `bookings` and `checkouts`.
- **Read 6 crosses organizations, which row-level security forbids today.** Do it in two steps. First, find the person's `org_id`s from `holds`
  in a transaction that sets `app.user_id`, with one new select-only policy on `holds`: `buyer_id = app.user_id`. Every ticket owner has such a hold.
  Then read each organization inside `withTenant`, filtered by the buyer. It needs an index on `holds (buyer_id)` where it is not null. That is one more
  write per hold, so run the hold benchmark again. This touches tenant isolation: it needs its own security review and a test that no one else's rows appear.
- Ticket codes, checkout, publish and refund use the routes that exist.

## 5. Small interactions

The UI agent decides how they move. Each must work with reduced motion and be announced to screen readers when it carries news.

| Screen | Interaction | Why |
|---|---|---|
| First page | Each choice reacts as one large target | Two choices should be told apart at a glance |
| First page | Demo buttons show they are working, and block a second press | Signing in takes a moment |
| Tickets | Strokes shorten with the hold's time; under 1 minute it is said in words | The only thing on the page with a deadline |
| Tickets | At zero the block says "These seats were let go" and links to the event | Nothing should vanish without a reason |
| Tickets | A stub lifts, then becomes the ticket page's ticket | It is the same object |
| Today, one event | A stroke changes only when a seat does: free, pink, tall | Movement means a real sale, never decoration |
| Today, one event | Numbers change in place, without shifting the layout | They are read while they change |
| One event | "Reconnecting" with the last figures kept | "Slow" and "broken" must look different |
| One event | "Put on sale" asks in the modal, then the label turns to On sale | It cannot be undone |
| Orders | New orders wait behind "3 new orders" once the list is scrolled or searched | Rows must not move under a finger |
| One order | Refund asks in the modal, naming the amount, person and tickets | Money leaves, and it cannot be taken back |
| One order | Tickets get the "Cancelled" stamp when the refund is accepted | Shows that the tickets stopped working at once |
| Emails and ids | "Copy" turns into "Copied" | Support pastes these all day |
| Money | Pointing at or focusing a line of the receipt explains it in one sentence | Nobody should have to ask what was taken |
| Event page | The countdown reaches zero and the page unlocks in place, with the block above the seats as tall as before | People have their finger over the seats at this moment |
| Waiting room | Joining: a pink stroke walks into the crowd | "I am in" has to be seen, not only read |
| Waiting room | The draw: the crowd forms a queue, once, in about a second | It shows that chance gave the places, and not speed |
| Waiting room | The poster at the end of the queue grows when the queue moves. In between nothing moves | It is looked at for 40 minutes: calm, and light on the battery |
| Waiting room | The turn: the poster fills the picture, and the time takes the place of the number | The show has been reached. Nothing else has to say so |
| Waiting room | After pressing "Join" the keyboard goes to the title of the new step, since the button is gone. At every other step it stays where it is | Someone reading the map must not be pulled away |
| Waiting room | The tab's name says when it is their turn | They are in another tab by then |
| One event | The people at the door count in place, and the queue turns from "in the draw" to "waiting" at the opening | The organizer watches this minute |
| Explore | A filter change keeps the old results, dimmed, until the new ones are there. The count is announced | The page must not jump or flash |
| Explore | A card's poster becomes the event page's poster | It is the same object, and Back returns to the same place in the list |
| Create event | The poster takes the name and category as they are typed | The first sign that this is a real event |
| Create event | Numbered seats draw as small rows of dots while the numbers are typed | A wrong number of rows is seen before it is saved |
| Payouts | A payout opens into its paper slip in place, one at a time | It is the proof an accountant asks for |
| Payouts | A changed state is announced and changes in place | "On its way" to "Paid" is the news of the page |
| Set up payouts | PAN and IFSC turn to capitals as typed; the second account number is checked on leaving it | A wrong digit sends money to a stranger |
| Sales report | Dragging, pointing or arrow keys along the strokes choose the day named above them | Exact figures without a tooltip under the finger |
| API keys, webhooks | The secret stays until "I have saved it" is pressed | Shown once must not mean gone by accident |
| Webhooks | A test's row appears as waiting at once, then takes its answer | The person is waiting for exactly this |
| Activity | An older page is added below and keeps the place; a day's heading is not repeated | People read it like a diary |

## 6. Demo data

Made by `pnpm demo` through the real API, so ledger, tickets and audit are true. Dates are relative to the day it runs. It must also work on a
database an earlier demo filled: add what is missing by name, and never sell the same thing twice. **Today `seed.ts` stops as soon as Asha has a password, so
the new stores and events, and the category and city of the old ones, need a step that also runs on a filled database.** Dates are set when an event is
created and do not move at later starts.

**People** (all `.test`, one shared demo password):

| Person | Address | Has |
|---|---|---|
| Asha Nair, demo buyer | buyer@rang-bhavan.test | See below. No organization |
| Meera Rao, demo organizer | organizer@rang-bhavan.test | Owner of Rang Bhavan Presents |
| Dev Malhotra | events@rang-bhavan.test | Event manager |
| Farah Khan | finance@rang-bhavan.test | Finance |
| Joseph Pinto | gate@rang-bhavan.test | Gate staff |
| nobody yet | support@rang-bhavan.test | Open invitation as support |
| Kabir, Leela, Imran, Nisha, and one without a name | kabir@, leela@, imran@, nisha@, guest@buyers.test | The other orders |
| Tara Bose | organizer@harbour-nights.test | Owner of Harbour Nights |
| Ritu Sen | organizer@third-bell.test | Owner of Third Bell Company |
| Arjun Hegde | organizer@slow-hands.test | Owner of Slow Hands Studio |

**Events on sale: 27,** more than a page, so "Show more" appears. Six cities, four stores, something under every category. All names are invented.
After the start it adds 558 more from 36 stores all over India, of every kind (`apps/web/demo/india-events.ts`).
Two of them are not in the table, because they open later: One Night, No Encore (`rang-bhavan`) opens 5 minutes after each start of the demo and has a waiting room, where 600
invented people join and are called with whoever tries it (`apps/web/demo/queue.ts`). First Mango Festival opens days later, without one, and with an early bird.
"New" is not in `shows.ts` yet. Layout: S is one standing section, C is one block of numbered chairs, P is the playhouse with stalls and circle.

| # | Event | Category | Venue, city | When | Price | State it proves |
|---|---|---|---|---|---|---|
| | **Rang Bhavan Presents** (`rang-bhavan`) | | | | | |
| 1 | Midnight Qawwali | music | Rang Bhavan, Mumbai | 3 weeks | ₹900, ₹1,800 | Selling now |
| 2 | Mumbai v Chennai | sports | Harbour Ground, Mumbai | 6 weeks | as today | A very large house |
| 3 | Open Mic Sunday | comedy | The Back Room, Mumbai | 4 weeks | free | Free, numbered seats |
| 4 | Ghazals in the Round | music | The Back Room, Mumbai | 2 weeks | ₹1,500 | Nearly gone, 55 of 60 |
| 5 | Vinyl Night | nightlife | Unit 9, Mumbai | 9 days | ₹600 | Sold out, 40 of 40 |
| 6 | Kathak by Candlelight | dance | Rang Bhavan, Mumbai | 7 weeks | ₹900, ₹1,800 | Steady sales, refunds |
| 7 | Basement Techno | music | Unit 9, Mumbai | 5 weeks | ₹1,499, ₹2,499 | On sale, nothing sold |
| 8 | Garba on the Pier | festival, dance | Pier Four, Mumbai | 8 weeks | ₹1,499, ₹2,499 | Asha's hold, 60 minutes |
| | **Harbour Nights** (`harbour-nights`) | | | | | |
| 9 | Sufi by the Sea | music | Lighthouse Steps, Goa | 18 days | ₹1,100 | Steady sales |
| 10 | Late Ferry Disco | nightlife | Ferry Shed, Goa | 33 days | ₹499, ₹649, then ₹799 | Late night, in batches: the first is sold out |
| 11 | Lantern Tide (new) | festival, music | Long Jetty, Goa | 9 weeks | S ₹2,499, S ₹6,999 | Expensive, two standing sections |
| 12 | Catch and Cook Morning (new) | workshop, food | Ferry Shed Kitchen, Goa | 12 days | S 20 places ₹2,800 | Nearly gone, 18 of 20 |
| | **Third Bell Company** (`third-bell`, new) | | | | | |
| 13 | The Last Tram Home (new) | theatre | Third Bell Playhouse, Kolkata | 16 days | P ₹350, ₹750 | Cheap, large choice |
| 14 | Paper Moustache (new) | theatre | Third Bell Playhouse, Kolkata | tomorrow | P ₹499 | "Tomorrow" finds it |
| 15 | The Clockmaker's Umbrella (new) | theatre | Banyan Hall, Delhi | 25 days | C 8 x 14 ₹1,250 | Steady sales |
| 16 | Nobody Asked, Didi (new) | comedy | Banyan Hall, Delhi | next Saturday | C 8 x 14 ₹499 | "This weekend" finds it |
| 17 | Maps of a Lost River (new) | talk | Reading Room Twelve, Kolkata | 11 days | S 80 places, free | Free, standing |
| 18 | Monsoon Footwork (new) | dance | Banyan Hall, Delhi | 38 days | C 8 x 14 ₹800 | Nothing sold |
| 19 | Winter Courtyard Weekend (new) | festival, exhibition | Old Haveli Lawn, Delhi | 45 days | S 900 places ₹1,999 | Large standing |
| | **Slow Hands Studio** (`slow-hands`, new) | | | | | |
| 20 | Block Print in a Morning (new) | workshop | Indigo Yard, Jaipur | next Sunday, 10 am | S 24 places ₹1,800 | "This weekend" finds it |
| 21 | Blue Pottery for Beginners (new) | workshop | Indigo Yard Kiln, Jaipur | 19 days | S 16 places ₹2,200 | Sold out, 16 of 16 |
| 22 | Night Sky for City People (new) | outdoors | Tin Roof Loft, Bengaluru | 8 days | S 60 places ₹149 | Cheapest paid |
| 23 | Lotus Lake Ten K (new) | sports, outdoors | Lotus Lake Track, Bengaluru | 30 days, 6 am | S 1,500 places ₹999 | Early start |
| 24 | Sitar Supper on the Terrace (new) | music | Marigold Terrace, Jaipur | 40 days | C 4 x 8 ₹12,500 | Most expensive |
| 25 | The Great Book Swap (new) | other | Tin Roof Loft, Bengaluru | 22 days | S 60 places, free | "Something else" |

**Not on Explore,** both of Rang Bhavan: Monsoon Jazz (music, The Back Room, 3 weeks ago, about 70% sold, one refund) and Holi on the Roof (festival, Roof Garden,
10 weeks, draft). A few orders for each new event without a state of its own are enough. Every new event has a description of 2 or 3 sentences; so do the old ones.
"Mumbai v Chennai" names two cities and no team.

**Asha has:** 2 seats for Midnight Qawwali, 1 free place at Open Mic Sunday, 1 ticket for Sufi by the Sea, 2 tickets for Monsoon Jazz, a refunded
Kathak order (sent back), a refund still on its way, and an active hold for Garba placed at each start.

**Orders in all for Rang Bhavan:** at least 60, so "Show more" appears. Among them: paid by each buyer above, free, box office (organizer hold, then confirm), refunded,
going back, one refused refund, one late payment. Create the oldest first, because lists follow the id.

**What the script must take care of**
- The API refuses a show in the past and sets sale times itself. Create Monsoon Jazz in the future, then move its dates and its orders' dates in the local
  database, with the migration role.
- The fake Razorpay keeps payments in memory. After a restart it would refuse every refund of an older order. Put the stored payments back at each start.
- It also leaves refunds pending. Settle new ones after about 8 seconds, except the one meant to stay on its way.
- For the refused refund, leave one payment out of the fake before refunding it.
- **The crowd:** while the demo runs, a buyer holds 1 to 4 seats at Midnight Qawwali about every 20 seconds. Most pay, some run out. It stops at 80% sold.
  This gives moving strokes without faking a number.

**For the business tools:** Rang Bhavan has an active account ending 4821, Monsoon Jazz paid out with a reference, one older payout that failed and the one that followed it, one API key never
used, and one webhook address with delivered, waiting and failed rows. Harbour Nights has no account, so its page shows the start.

## 7. Controls and questions

Shared components in `apps/web/src/common/components`, used by both sides. Lists and pickers stand on React Aria (`controls.tsx`, see D21 of `docs/decisions/phase-5.md`), the modal on the browser's `<dialog>`.

- **Select:** a button showing the value, and a list in the house look. Arrow keys, Home, End, typing a letter, Enter, Escape. Above 10 choices it has a
  search field. On a phone it opens as a sheet from below, rows at least 44 px.
- **Date picker:** a month at a time, weeks from Monday, today marked, days out of range disabled. Arrow keys move by day, Page Up and Down by month. It says
  the date in full: "Sat 10 January 2027". **Range:** the same, two presses, days between filled, "Clear" and "Done".
- **Time picker:** a list every 15 minutes, 7:30 pm or 19:30 as in Preferences, scrolled to 7:00 pm at first. Any minute can be typed.
- **Modal:** a real `<dialog>` opened as modal. Title, one or two sentences, two buttons. Focus starts on cancel; Escape, the backdrop and cancel all mean no. After
  confirming it stays open and busy until the answer, and shows an error inside. Focus returns to what opened it, or to the page if that is gone. On a phone it is a
  sheet from below. `ConfirmButton` is the button that opens it. Never two at once, and never for something that can be undone.

**Added for the business tools.** Everything else there is `Panel`, `Rows`, `Row`, `Field`, `Select`, `Tabs`, `Notice`, `ConfirmButton`, `CopyButton`, `LongList`, `LoadingOrError` and `Amount`.

- **PaperSlip:** the paper of `SalesReceipt` with its lines, total and note passed in. `SalesReceipt` has its four lines built in, and a payout has one per event. `SalesReceipt` then uses it, so
  there is still one paper.
- **DayStrokes:** a stroke per day or week, as tall as its tickets, the chosen one in ink and the rest quiet. `CapacityBar` counts places in one house and has only three heights. A native
  range input lies over the strokes, so finger, mouse, arrow keys and screen reader all work, and it speaks the day's sentence. A day without sales keeps a dot, so gaps show.
- **SecretOnce:** the secret in full, wrapped and selectable, "Copy", and "I have saved it", which puts it away. Used by API keys and webhooks. `CopyButton` alone does not say that this is the only
  chance. The secret is never put in the address or in storage.

**Selects and pickers**

| Where | Field | Control | Choices and default |
|---|---|---|---|
| Explore | City | word of the title, list with a box | Across India (default), then cities |
| Explore | What | word of the title, tiles | All events (default), then categories |
| Explore | What | row of links under the search | the same categories, always in the same order |
| Explore | When | word of the title, list, then date range | Any day (default), Today, Tomorrow, This weekend, Next weekend, Next 7 days, Choose dates |
| Explore | Price | one of several, under "Filters" | Any price (default), Free, Up to ₹500, ₹1,000, ₹2,500 |
| Explore | Language | one of several, under "Filters" | Any language (default), then those here |
| Explore | Children | one of several, under "Filters" | For anybody (default), For children |
| Explore | Place | one of several, under "Filters" | Any place (default), Indoors, Outdoors |
| Outdoors | How hard | four buttons under the title | For everyone, Easy, Needs fitness, Needs experience. None is the default |
| Festivals | Month | word of the title, list | Any month (default), then those with festivals |
| Explore | Sort | one of several, under "Filters" | Soonest first (default), Lowest price first, Newly added |
| Create event | What is it? | select with search | none chosen |
| Create event | Date, Start time | date picker, time picker | none chosen |
| Create event, new venue | City | select with search, own text allowed | none chosen |
| Create event | Time to pay | select | 8 minutes |
| Create event, One event | Opening day, Opening time | date picker, time picker | none chosen; on One event the present ones |
| Orders | Event | select with search | Every event (default) |
| Team, member | Role of {name} | select, then "Change role" | their role |
| Team, invite | Role | select, each with its one-line summary | Event manager |
| Set up payouts | Business type | select | none chosen. The list is what the API accepts |
| Sales report | Period | select, then date range | Last 30 days |
| Sales report | Event | select with search | Every event (default) |
| Activity | Person | select with search | Everyone (default) |
| Activity | Kind | select | Everything except sales (default), Everything, then the kinds of 3.12 |
| Preferences | Theme, Clock | select | saved value |
| Preferences | Timezone | select with search | Same as this device (default) |

Search fields keep their own clear cross, not the browser's. The seat sheet on the event page already is a `<dialog>` and stays.

**Confirmation modals.** "Danger" means the confirm button is amber.

| Where | Title | Body | Confirm | Cancel |
|---|---|---|---|---|
| Create event and draft page: Put on sale | Put {name} on sale? | Buyers can see it at once and buy. The venue and prices can no longer be changed, and everybody with a ticket hears of a new date. | Put on sale | Not yet |
| The same, with an opening ahead | Put {name} on sale? | Buyers can see it at once, and buy from 2 Jan, 12 noon. The venue and prices can no longer be changed, and everybody with a ticket hears of a new date. | Put on sale | Not yet |
| One event: Open sales now | Open sales now? | Buyers were told {opening}, and whoever comes then finds sales open already. With a waiting room: Those in the waiting room get their places at once. Always: This cannot be undone. | Open sales | Keep the time |
| Create event, change draft: leaving | Leave without saving? | What you typed for this event will be lost. | Leave (danger) | Keep editing |
| New venue, its map: leaving | Leave without saving? | What you typed for this venue will be lost. / What you changed on this map will be lost. | Leave (danger) | Keep editing |
| One event: Close sales | Close sales for {name}? | Nobody new can buy, online or at the door. Buyers who are paying right now can still finish, and tickets already sold stay valid. You can reopen sales later. | Close sales (danger) | Keep selling |
| One event: Cancel | Cancel {name}? For one date of several: Cancel {date}? | {n} people get an email now and all their money back. With box office sales instead: {n} people get an email now. Whoever paid through Kataar gets all of it back. For one date: The other dates stay as they are. Always: This cannot be undone. Before that, if there are any: {amount} of {n} orders was not paid through Kataar, so you give that back yourself. {n} people with a pass for all dates keep it and get nothing back for this date. We tell them by email too. | Cancel this event / Cancel this date (danger) | Keep it |
| One event: Date | Move {name}? | From {old} to {new}. We write to {n} buyers with tickets and {n} buyers with a pass at once, with the old and the new date. For 7 days, or until it starts, those with tickets can give them back for the full price. An email that is sent cannot be taken back. / There is nobody we can write to. / Batches open and end when they were to. / Whoever bought at the box office asks you for their money, and those who left no address there hear of it only from you. | Move it (danger) | Keep the date |
| My tickets, after a move: Give back | Give back {n} tickets? | They stop working at once, and somebody else can buy the places. You get all of your {total} back, the way you paid. Banks usually take 5 to 7 working days. This cannot be undone. | Give back (danger) | Keep them |
| Box office, one order: Cancel order | Cancel order {reference}? | Give {total} back yourself. Kataar never had it. The tickets stop working at once, and the places go back on sale. This cannot be undone. | Cancel the order (danger) | Keep it |
| One order: Refund | Refund {total}? | It goes back to {email, or "the buyer"}. {n} tickets stop working at once and the places go back on sale. This cannot be undone. | Refund {total} (danger) | Keep the order |
| Team: Remove | Remove {name}? | They lose access to {organization} at once. You can invite them again. | Remove (danger) | Keep |
| Team: Cancel invitation | Cancel this invitation? | The link sent to {email} stops working. | Cancel invitation (danger) | Keep it |
| Settings, organization: Leave | Leave {organization}? | You lose access at once. Only its owner or an admin can invite you back. | Leave (danger) | Stay |
| Settings, security: Remove passkey | Remove {passkey name}? | You can no longer sign in with it. A code by email still works. Delete it on your device too, or it is still offered there. | Remove (danger) | Keep |
| Checkout: Let these tickets go | Let these tickets go? | They go back on sale at once, and someone else may take them. After a waiting room also: If your turn is over by then, you start at the end of the queue again. | Let them go (danger) | Keep them |
| Invitation: Decline | Decline this invitation? | You do not join {organization}. To join later, you need a new invitation. | Decline (danger) | Keep it |
| Payouts: Change bank account | Send payouts to the account ending {last 4 typed}? | Every owner gets an email about this, and no payout leaves for 24 hours. | Change account | Keep the old one |
| API keys: Revoke | Revoke {name}? | Whatever uses this key stops working within a few seconds. This cannot be undone. | Revoke (danger) | Keep |
| Webhooks: Turn off | Turn off {host}? | Bookings made while it is off are not sent, and not sent later either. | Turn off (danger) | Keep it on |
| Webhooks: Remove | Remove {host}? | Nothing more is sent to it, and its deliveries are no longer listed. This cannot be undone. | Remove (danger) | Keep |

No question for: sending a test or a delivery again, turning a webhook on, signing out, clearing filters, changing a role, removing a section or a map, ending another session. What a person may regret there has an Undo instead.

**What is said after an operation.** Every operation says what became of it, on a slip of paper: at the top of a phone, where the buy bar and the keyboard are not, and in the lower right corner of a wide screen.

| | It worked | It did not | Nobody knows (no answer came) |
|---|---|---|---|
| Says | The result first, the name last: "Role changed to Finance: Farah Khan" | What is still true: "Still on: {address}" | "We could not tell if it worked: {name}", and what is safe to do |
| Drawing | Joy, safe, goodbye, sales or a nod, by what happened | Our fault, or alert when something keeps running that should not | As beside it |
| Goes | After 6 to 14 seconds, by its length | After 15 seconds to a stub, which gives the words back until it is closed | As beside it |
| On the page | The change itself | A notice with the reason and the way on, where the button is | The same |

- The time left is a line of strokes that go out one by one, as beside held seats. It stops while the mouse or the keyboard is on the slip, and while the tab is hidden.
- "Undo" only where the API can put back what was there: a changed role, a map, a removed section, one price for all. It never holds the request back.
- Money and lost seats are always said on the page too. A typing mistake is said at its field and gets no slip.
- No slip while the payment window or an entry code is open.
- The words of each module are in its `helpers/<module>-messages.ts`.

**Explanations.** A button that is only a picture shows its name to a mouse that rests on it and to the keyboard. A word that needs a sentence has a question mark in a solid circle beside it that is pressed, so it works with a finger: a passkey, a payout, being paid
for, Kataar's fee, GST on the fee. Both have an arrow that ends at the picture itself, also when the edge of the screen pushes the box aside. A finger never sees the names, so nothing is said only there.

**Copy.** The button itself says "Copied" with its drawing for two seconds and keeps its width. Where the browser refuses, it says "Not copied" and shows the text to copy by hand.

## 8. What is now, what is next

**P0, in this order.** The first two let everyone see the new shape.

1. First page, `/organizers`, reserved addresses, separate headers and menus.
2. Select, date, time and modal components, and every existing place in section 7.
3. Explore with filters, the event page additions.
4. Create event, venue form, the header button, changing a draft.
5. Demo data of section 6.

**P0 that nobody asked for,** because the flow breaks without it: changing a draft (a typo would otherwise be permanent), "Few left" and "Sold out" in Explore, the "Yours"
row in Explore, "Back to Explore" with its filters, "Change" links on Review.

**Opening and waiting room,** part 2 of Phase 5: 2.4, 3.3 and 3.7. How the queue works is in `docs/decisions/phase-5.md`.

**Business tools,** part 3 of Phase 4, in this order: Payouts (3.8), Sales report (3.9), Developers (3.10, 3.11), Activity (3.12).

**In Phase 5.5** (`docs/decisions/phase-5.5.md`): performers and sponsors, door time and end, address with a map link, age limit, terms and contact, more of Explore, dates on Orders and Activity.

**In Phase 6.5** (`docs/decisions/phase-6.5.md`), for buyers: add to calendar, share, save, "Tell me if tickets come back", and seats that are chosen before signing in.

**P1, next**

| Side | Feature |
|---|---|
| Buyer | A reminder before an event they have saved |
| Buyer | Venue pages, and a filter by venue |
| Buyer | An order page, with late payments and refunds in one place |
| Both | The ready check: signed in, seats and way to pay prepared before sales open (`docs/product-proposal.md`) |
| Organizer | Keep an unfinished event on this device |
| Organizer | Change the name of an event on sale, and its venue |
| Organizer | A venue's timezone, and changing its name and city |
| Organizer | Mark a refused refund as paid by hand |
| Organizer | Who gave a refund, on the order page, from the audit log |
| Organizer | Box office without a connection, and a code on paper: both with the scanner (Phase 6) |
| Organizer | Correct the PAN, legal name or business type of a payout account |
| Organizer | Automatic payouts for money taken through Stripe or in another currency |
| Organizer | Download payouts as CSV, and a payout slip as PDF |
| Organizer | A new signing secret for a webhook address without removing it |
| Organizer | API keys that may do only some things, or end on a date |
| Organizer | Download the activity |
