# Listing events: the plan

24 December 2026. **The owner said yes to questions 1 to 4 on the same day.** Questions 5 to 7 are open. It puts together the work of three people:

| Document | What is in it |
|---|---|
| `pm.md` | What we list, categories, views, trust, order of work |
| `content.md` | All names and words: 13 categories, 62 types, dates, prices, messages |
| `ux.md` | How the pages work |
| `mockup.html` | Nine screens to click through, on a phone and on a wide screen. All events in it are invented |

## 1. The idea

Today Explore is a list of events with a filter for the category. It becomes the place where somebody decides what to do on Saturday. A visitor chooses three things: **what, where and when**. "Comedy in Pune, this weekend" is the title of the page, its address, and what you press to change it.

## 2. What we list

| Listed | Not listed |
|---|---|
| Everything sold or given away free on Kataar: concerts, comedy, plays, matches, festivals, garba, parties, treks, workshops, food, talks, exhibitions, fairs | Films, restaurants, turfs, go-karts, theme parks, online events, travel packages, events sold somewhere else |

The right side needs either a free choice of time slot, which our holds, queue and payouts do not know, or prices that we cannot vouch for.

**Three shapes cover the left side:**

| Shape | Example | How it is stored |
|---|---|---|
| One date | A concert | An event, as today |
| Several days, one ticket | A festival weekend, an exhibition | An event with a later end |
| Several dates, a ticket for each | A weekly trek, ten garba nights, a play with eight shows | **A series**: up to 60 events, shown to buyers as one card |

So one event stays one show. Seats, holds, the queue and payouts do not change for a series.

## 3. Categories

**13 categories, 62 types.** The organizer picks one type ("Stand-up show", "Trek"). It decides the category, the questions in the form and the label on the card.

| Already there | New |
|---|---|
| Music, Comedy, Theatre, Dance, Sports, Festivals, Workshops, Talks, Other | Nightlife, Outdoors, Food, Exhibitions |

- Language, price, level and "for children" are filters and not categories.
- Search knows the words people use: "dandiya" finds Garba, "Thane" finds Mumbai.
- Nothing empty is ever shown. No categories below 8 events in a city, no filters below 12.

## 4. The views

| View | What it answers | Release |
|---|---|---|
| City | What is on in Pune? By day, soonest first | 1 |
| Category in a city | Comedy in Pune | 1 |
| Period | Today, tomorrow, this weekend, next weekend, a month | 1 |
| Free, New | Pages of their own | 1 |
| **Outdoors** | Can I do it? Level, hours, youngest age, where to meet | 2 |
| **Festivals** | Which month? All of India, month by month | 2 |
| Picked by Kataar | A list made by hand | 2 |
| Map, calendar, pages for venues and performers | | Later, each with a trigger in `pm.md` |

**Order:** soonest first. No paid places. A public page says how we order.

## 5. Order of work

My order differs from the product manager's in one point. They put the ticket batches before the repeating dates. I would turn that around: without repeating dates there are no treks and no garba nights, and Outdoors and Festivals stay empty. Batches help an organizer whom we already have.

| | What | Holds |
|---|---|---|
| 0 | Close Shield 3b | Its Docker and browser tests, then its pull request |
| **1** | **What's on in your city** | Types and categories · end times · better search, cities and suburbs · addresses for Google · what a buyer has to know (age, language, terms, gates) · posters · the city page · Kataar's yes for organizers, reports · the listing check |
| **2** | **Every weekend** | The series · fewer places than the venue holds · cancel one date and refund everybody · questions for outings and exhibitions · performers and sponsors · Outdoors and Festivals |
| 3 | The rest of 5.5 | Ticket batches, TanStack Query, long lists |
| 4 | Videos | From the organizer, and from a performer by link |
| Then | 6, 6.5, 8, 7 | As decided. Bigger festivals (couple tickets, passes that share places) after Phase 8 |

- Release 1 takes in five steps already planned for 5.5 (2, 4, 8, 9, 10). It does not come on top of them.
- Cancelling a date with refunds moves forward from 6.5. A trek is cancelled whenever it rains, so a series cannot go live without it.
- The load test stays postponed and has to come before the first real sale.

**Release 1 is done when** a new organizer lists a stand-up evening, sells it by link at once, is not on Explore before our yes, and a buyer then finds it at `/explore/pune/comedy`. With 5 events in the city no part of the page is empty.

## 6. Where the three disagreed, and what I would do

| Point | Product manager | Designer | I would take |
|---|---|---|---|
| Categories with 5 events in a city | Show those that have something | Not below 8 | Designer. A press would lead to the card that is already there |
| Free | A shelf | A filter and a page | Designer |
| This weekend | One shelf | Saturday and Sunday side by side | Designer |
| Page of a series | A page with its dates | The event page, next free date chosen | Designer. One page less to build |
| Organizer's form | 4 steps | 5 steps | Designer, because the form gets more questions |
| An event without a poster | On no shelf | On a shelf, behind the others, while the city is small | Designer |

**Small things I settled, say so if you disagree:** the chip says "Nightlife" · "₹900" without "From" when there is one price · "12 noon", and no comma after the weekday · tagline "Find your Saturday."

## 7. What you decide

| # | Question | I recommend | With the other answer |
|---|---|---|---|
| 1 | List only what is sold or free on Kataar? | **Yes** | Pages fill faster, but somebody has to collect and correct foreign events |
| 2 | Must Kataar say yes once to an organizer before Explore shows them? | **Yes.** Selling by link needs no yes | Everybody is listed at once, and the first fake event costs our name |
| 3 | Repeating dates before ticket batches? | **Yes** | Early bird and batches come first, treks and garba later |
| 4 | The design: title you press, days instead of a poster grid, queue strokes as category pictures? | **Yes, after showing the mock-up to five people** | Three buttons under the title, the rest stays |
| 5 | Which city first, and which kinds? | The city where you can visit ten organizers yourself. Comedy, music, workshops | Several cities at once, and each looks empty |
| 6 | Garba, festival or club organizers among the first ten? | Plan without them | Couple tickets and shared passes move up. Both change the hold |
| 7 | Who reads reports, also in the evening? | You, with one address and one phone number | Without a name, Explore should not open to the public |

Questions 1 to 4 decide what gets built. 5 to 7 can wait until Release 1 is nearly done.

## 8. What is not certain

- The numbers are guesses: shelves from 4 events, opening a city at about 30 events from 8 organizers.
- The title as the control is the biggest risk. People may not see that it can be pressed. Five people with the mock-up would show it.
- The four levels for treks need the eye of somebody who leads treks.
- New Indian rules for online marketplaces from 1 January 2027 are known to us only from legal summaries. A lawyer has to read them before Explore is public.
- The mock-up was seen at 390 and 1280 px in a desktop browser, and not on a real phone.

The decisions, and how far the work is, stand in `docs/decisions/phase-5.5.md` (D10 to D14 and section 5).
