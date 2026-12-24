# Kataar as a place to discover things to do: product plan

Written 2026-12-24 by the product manager, for the owner, the designer and the content writer. A plan, not a decision. Nothing here is built, and no file in the repository was changed.

**How to read it.** *Seen* means I read it on the page or in the source, and section 13 has the address. *Code* means I checked it in this repository. *Guess* means nobody has proved it.
Names of categories and pages are working names. The content writer decides the words.

## 0. The short version

1. Kataar lists only what is sold, or given out free, on Kataar. No links out, no films, restaurants, turfs or theme parks.
2. "One event is one show" (D1) stays. Things that repeat become a **series** of events. Festivals become one event with an end.
3. The organizer picks one **type**, such as "Stand-up" or "Trek". The type decides the category, the questions in the form and the words on the page.
4. 12 categories and "Other" on top, 59 types below. Buyers see a type or category only where something is on sale.
5. Four views in the first release: Explore, a city, a category, a period such as this weekend. No map, no venue pages, no performer pages yet.
6. Lists are in order of date. Nobody can pay for a place. The rule is public.
7. Explore shows an organizer only after Kataar has said yes. Selling through one's own link needs no approval.
8. R1 is useful with 8 events in one city. R2 brings weekly outings, tours and garba nights. R3 waits for real customers.

## 1. What Kataar lists

**Rule:** a thing with a date, at a place, run by one organizer, with tickets sold or given out on Kataar.

| Listed? | What | Why |
|---|---|---|
| Yes | Shows, festivals, matches, workshops, treks on fixed dates, exhibitions, free events with a ticket | A date, a place, and our own count of places |
| Yes, by link only | Private events, presales, events of organizers we have not checked yet | They sell through the organizer's link and are not on Explore |
| No | Events sold elsewhere, with a link out | See below |
| No | Events without tickets | The organizer can give out free tickets, and then we know the places left |
| No | Films, restaurants, salons | Other businesses: showtimes from chains, table bookings. A supper club with tickets is listed |
| No | Turfs, go-karts, theme parks, monuments | "Any day you like", sold by the hour. Needs another model of stock (section 2) |
| No | Trips of more than 3 days, or that are mainly travel | Travel law and refunds are different. Google also refuses trip packages as events (seen) |
| No | Online events | No place. Google's event results leave them out too (seen) |

**Only what is sold on Kataar: recommended.** On Kataar "Few left" and "From ₹900" are true, because we count them. Luma draws the same border for its city pages: registration has to happen entirely on Luma (seen).

- **Alternative:** also list events sold elsewhere. It fills pages quickly.
- **Its cost:** prices and places we cannot check, somebody to type or copy them, other people's pictures, and visitors we send to a competitor. Buyers would learn that Explore is sometimes wrong.
- **What fills the pages instead:** help the first ten organizers by hand (section 6).
- **What brings it back:** a city with 50 own events, where organizers ask us to show what they sell elsewhere.

## 2. The kinds of things, and how they differ

Seven names, but only two real differences. They are independent of each other:

- **What the visitor does:** *watch* (concert, play, match), *take part* (trek, workshop, run) or *drop in* (exhibition, fair). It decides the questions and the words. It follows from the type.
- **How it spreads over time:** *one date*, *several days on one ticket*, or *several dates with their own tickets*. The organizer is asked. It decides the structure.

| Kind | Before buying, people must know | Fields it needs beyond today | Can one venue and one start carry it? |
|---|---|---|---|
| **Show** | Who, when, how long, language, age, where to sit | End, doors, age, language, performers | Yes, with steps 2, 8 and 11 of phase 5.5 |
| **Festival** | Which days, who plays when and on which stage, what a pass covers, coming in again | End on a later day, a programme, entry rules | One pass for all days: yes, after step 2. Day tickets: in fixed shares (2.2) |
| **Outing** (trek, walk, water sport) | Where to meet, back when, how hard, youngest age, what is included, what to bring, what happens in bad weather | Level, included, to bring. The venue is the meeting point | One date: yes. Every weekend: as a series (2.1) |
| **Workshop, course** | What they leave with, for beginners or not, material included, all session dates | Level, included, to bring, the sessions | One session: yes. Four Sundays on one ticket: yes, one event with a later end and its sessions listed. New groups each month: a series |
| **Exhibition, fair** | Open until when, opening hours, closed on which day, how long a visit takes | End weeks later, opening hours as text | Yes, after step 2, with a ticket good for any one day. Timed entry: a series, only for a few slots |
| **Match** | Who plays, stand, gate, what may be brought in | Gates (step 8) | Yes |
| **Tour** | Is it coming to my city, and when | Which events belong together | Each city is an event already. The series ties them together |

**Words follow the kind.** District shows a trek with "gates open 10 minutes before show time" and does not say how hard it is (seen). For us the label is "Meet at" for *take part* and "Venue" for the others. The table behind it stays `venues`.

### 2.1 Things that repeat

| Way | What it means | Cost |
|---|---|---|
| **A. A series of events. Recommended** | Each date is an event of its own: places, price, opening, limit, payout. One column, `events.series_id`, says they belong together. The form makes up to 60 coming dates at once | 60 dates are 60 events in our tables and lists, so lists must fold them into one entry |
| B. Slots below the event | One event, many slots, each with a count | Changes the key of seats, holds, limits, the queue, payouts and reports. A phase of its own. D1 refused it |
| C. A ticket for any day | One count for a whole season | No limit for a day. Fine for exhibitions, wrong for a boat with 12 seats |

- **Why A:** D1 already planned this column. Eventbrite's dates do not share places either (search result). Google asks for one event per performance when each has its own tickets (seen).
- **For the buyer it is one thing:** one card, "Sat 3 Jan and 11 more dates". The event page has a row of dates. District labels one card "Every Sun & Sat, Multiple slots" (seen).
- **One address for the poster and the Instagram profile:** `/<store>/series/<id>` lists the coming dates. A link to one date would be dead the day after.
- **Limit: 60 coming dates in a series.** That is a year of Saturdays, or two slots a day for 15 weekends. A go-kart track with 12 slots a day does not fit, and is meant not to.
- **What brings back B:** three organizers who sell more than 60 dates or slots at a time.
- **To watch:** weather and small groups cancel outings often. Cancelling with refunds (Phase 6.5) has to come before the first paid outing.

### 2.2 Day tickets and passes

Seen: a Mumbai garba event sold a night for ₹499 and a season pass for ₹3,999. The tickets of Lollapalooza India 2026 were named "Weekend" (seen), and sources disagree on whether there were day tickets too.

| Way | What it means | Cost |
|---|---|---|
| **A. Fixed shares. Recommended** | Two or three days: a section each for "Both", "Saturday", "Sunday", as D1 says. Ten nights: a series of ten nights, and the pass is one more event in it, from the first night to the last | Passes can be sold out while nights still have places, and the other way round |
| B. A ticket that takes a place in several sections of one event | All days come out of the same places | Changes the hold, the heart of the system, and needs a new proof that we never oversell |
| C. Days below the event | As 2.1 B | As 2.1 B |

- **A needs one small addition for the ten nights:** an event may sell fewer places than a standing section holds. Today an event always sells the whole venue (code). Without it the organizer adds the same ground twice.
- **Limit to say aloud:** a Saturday ticket shows its code on Sunday too. The person at the gate reads the section on it.
- **What brings back B:** the first organizer who sells out one share while the other has places, or a garba organizer who will not sign without it.

## 3. The category system

**Three levels, with one job each**

| Level | Answers | How many | Who sets it |
|---|---|---|---|
| Category | What do I feel like doing? | 12, and "Other" | Follows from the type |
| Type | What is it exactly? | 59, at most 10 in a category | The organizer picks one |
| Filter | Does it suit me? | 7: language, indoors or outdoors, for children, 18 and over, free, price, date | Known already, or one question |

**The tree.** The nine codes of today stay. Four are new.

| Category (code) | Types | |
|---|---|---|
| Music (`music`) | Bollywood and pop · Indie and rock · Hip-hop · Electronic · Indian classical · Ghazal, Sufi and qawwali · Folk and regional · Jazz and blues · Bhajan and kirtan | 9 |
| Nightlife (`nightlife`, new) | Club nights · Themed parties · Karaoke and quizzes · Mixers | 4 |
| Comedy (`comedy`) | Stand-up · Comedy open mics · Improv and sketch | 3 |
| Theatre (`theatre`) | Plays · Musicals · Children's theatre · Magic and puppets | 4 |
| Dance (`dance`) | Indian classical dance · Modern dance and ballet · Social dance nights | 3 |
| Festivals (`festival`) | Garba and dandiya · Holi · New Year's Eve · Christmas · Other celebrations · Music festivals · Food festivals · Fairs and markets · Comic cons and fan events · Art and book festivals | 10 |
| Sports (`sports`) | Matches · Match screenings · Runs and rides · Tournaments to join | 4 |
| Outdoors (`outdoors`, new) | Treks and hikes · Camping and stargazing · Water sports · Flying and climbing · Nature walks · City walks and day trips | 6 |
| Workshops (`workshop`) | Art and craft · Cooking and baking · Photography, film and writing · Music and dance classes · Yoga and wellness · Business and technology | 6 |
| Food and drink (`food`, new) | Supper clubs and pop-ups · Tastings · Brunches and feasts | 3 |
| Talks (`talk`) | Talks and lectures · Readings and poetry · Conferences · Meetups | 4 |
| Exhibitions (`exhibition`, new) | Art and photography · Immersive shows · Expos and trade fairs | 3 |
| Other (`other`) | None. Never shown as a choice to buyers | 0 |

**What is a filter and not a category**

| Idea | Where it goes | Why |
|---|---|---|
| Theatre in Marathi, stand-up in Tamil | Language, from step 8 | It crosses every category |
| Outdoor, open air | One question: indoors, outdoors, both | A concert can be outdoors. The category Outdoors is for doing something outdoors |
| Family, children | "For children", yes or no. Adults only comes from the youngest age | Children's plays, workshops and fairs all count |
| Free, cheap | Price | We know it |
| Mood: romantic, with friends, calm | Collections made by hand (section 4), never typed by organizers | Everybody would tick every mood |

**When something becomes a type:** people would type the word into a search, **and** it has different questions or its own season, **and** three organizers sell it. A **category** needs three types and 20 events on sale in two cities.
Otherwise it stays a filter, a collection or "Other". For the first version I judged this from what other sites list, since we have no organizers yet.

**Second homes.** Six types show in two categories, set by us and not by the organizer: Garba (also Dance), New Year's Eve (also Nightlife), Music festivals (also Music), Food festivals and Cooking (also Food and drink), Runs (also Outdoors).

- **One type for an event: recommended.** The alternative is two or three. Organizers would then pick the busiest ones, and buyers would see the same event everywhere.
- **Music or Nightlife?** If people come for the act it is Music. If they come for the night it is Nightlife. The form says so.

**From nine to thirteen, without breaking anything**

- No code is renamed or removed, so every stored event and every old link keeps its meaning. Postgres can add to its list of categories.
- `events.type` is new and may be empty. An older event without a type shows in its category under "All".
- `/explore?category=comedy` leads on to the new address (section 9).
- The list of types lives in `packages/shared`, each with its category, its second home and its kind (*watch*, *take part*, *drop in*). No table and no admin page.

**Wrong and new choices**

| Case | What happens |
|---|---|
| The organizer does not find a type | They type a word, such as "dandiya", and get suggestions. The last choice is "Something else" with a word of their own, which only Kataar sees |
| Wrong choice | The organizer can change the type at any time, also on sale, like the description. Kataar can change it too. The organizer gets a mail, and it stands in Activity |
| Used on purpose, again and again | After the third time the events are by link only until the organizer has talked to us |
| New type | Once a month we read "Something else" and the searches that found nothing. A new type is one entry in the list and a release |
| "Other" above 1 in 20 events | The tree is wrong. Look at it again |

## 4. The views

| View | Question it answers | For whom | Data it needs | Shown from | Release |
|---|---|---|---|---|---|
| Explore, everywhere | What is there at all? | First visit, small catalogue | Today's | 1 event | Exists, R1 |
| **City** `/explore/mumbai` | What can I do here? | Most visitors | Cities with their other names and suburbs | 1 event. Below 8 it adds what is on in other cities | R1 |
| **Category**, alone or in a city | What comedy is on? | People who know what they like | Types | 1 event | R1 |
| **Period:** today, tomorrow, this weekend, dates | What can I do on Saturday? | People with a free evening | End of the event | As a shelf from 4, as a filter always | R1 |
| Free, new this week | What costs nothing? What came since I last looked? | Students, regulars | Price, day of going on sale | As a shelf from 4 | R1 |
| Organizer `/<store>` | Who are they, what else do they do? | People about to pay | Seller details (step 8) | Exists | R1 |
| Search | Is this one here? | People who know a name | Step 4, performers with step 11 | Always | R1, R2 |
| **Festivals** `/explore/festivals` | Which festivals come up, and when? | People who plan and travel | Start and end. Grouped by month, all cities | 6 festivals. Below that a normal category page | R2 |
| **Outdoors** `/explore/outdoors` | What can I join near my city? | Weekend people | Series, level, youngest age | Normal category page, one card for each series | R2 |
| **Picked by Kataar** | What is worth it? | People who do not want to choose | A list made by hand, with a title and a city | 4 events | R2 |
| Days | Which evening has something on? | People with a flexible week | A row of 14 days above the results, with the count | 30 events in the city | R3 |
| Near me | What is close? | Outings, late plans | Coordinates (step 8), the phone's place on request | 10 events within 25 km | R3 |

**Left out, and what brings it back**

| View | Why not now | Back when |
|---|---|---|
| Map of events | Needs a map service, which D8 avoided. Three pins in a city look poor | 50 venues in one city, and "Near me" is used in 1 of 10 visits |
| Month calendar | Empty squares show how little there is | 100 events a month in one city |
| Venue page | A venue belongs to one organizer (code). Two organizers in one hall have two rows, and somebody would have to join them. The link to the search stays | Three organizers at one venue |
| Performer page | A name on an event is only text. A page needs one identity, and invites people to pose as somebody. District has artist pages without a single event (seen) | 20 performers with two coming events each |
| Popular | Sales belong to the organizer, and Explore says so in words only (code) | 100 events on sale with orders, as phase 5.5 says |
| For you | Nothing to learn from yet | 1,000 buyers with three orders |

**The first page `/`.** It stays "What brings you here?" for now. Once one city has 50 events, `/` should be the buyer's home, with "I run events" as a link. People who look for something to do should not have to choose a side first.

## 5. What is shown first

**In every list: the date, soonest first.** The other choices are lowest price and newly added, as phase 5.5 plans. A search needs every word and then sorts by date as well.

- **What is running already** (an exhibition, a fair) stands after today's events, not on top for six weeks.
- **A series** is one card, with its next date that has places and fits the filter.
- **Sold out** stays where it is, in grey, as today.

**On shelves** ("This weekend", "New this week", "Free") space is short, so four rules pick what is shown. This is the text for the public page `/explore/how`, most important first:

1. It fits the shelf: the days, the city, the price.
2. It has places left.
3. It has a poster, a description and an address.
4. At most two events of one organizer on a shelf. Then the soonest first.

- **Picked by Kataar** is a choice by a person, and says so. The rule for it: no money, and never the same organizer twice in a row in one city.
- **Nobody can pay for a place.** If that changes one day, it is marked on the card.
- **How the organizer understands it:** the event's page in the dashboard says it in words: "On Explore. On 'This weekend'. Not on 'New this week': it has no poster."
- **No order by sales, clicks or a score.** It would favour whoever is big already, we have no data, and we could not explain it.
- **Law (from law firms, not from the text itself):** from 1 January 2027 Indian marketplaces must publish what decides their order, most important first, in plain words. Paid places must be marked, and the seller's details shown before the purchase. A lawyer has to say whether Kataar counts. The plan already fits.

## 6. The empty catalogue

**Principle: a page shows what is there and never a place where something could be.** No empty shelf, no category with zero, no "coming soon".

| In a city | What the visitor sees | What is hidden |
|---|---|---|
| **5** | Heading, five large cards by date, the categories that have something. Then "Elsewhere in India" with the next events of other cities | Shelves, sort, all filters but the city |
| **50** | The first real home: "This weekend", "New this week", "Free", then everything by date | Types, unless a category has two types with 3 events each. A shelf below 4 events |
| **500** | Shelves for the four fullest categories. Types and languages as filters. Days. Festivals by month | Nothing by rule |
| **5,000** | Near me, popular, a home that differs by season. Explore gets its own table (D6), since 5,000 events in one city probably mean more than 10,000 dates in all | Long lists without a filter: the page asks for a day or a category first |

**When something hides itself**

| Part | Rule |
|---|---|
| Category or type | Hidden at 0 in the chosen city and period. "Other" is always hidden. The fullest 8 first, then "All" |
| Shelf | Hidden below 4 events that are not on a shelf above it |
| Filter | Hidden when every result has the same answer, and below 12 results |
| City | In the list from 1 event. A city without events says so and shows the nearest city that has some |
| Count | "5 events" is said plainly. We never write "hundreds of events" |

The numbers 4, 8 and 12 are guesses. They stand in one place in the code, and we look at them after a month.

**A page cannot repair a missing supply.** So one city opens first. It opens at 30 events in the next 60 days, from at least 8 organizers, in at least 4 categories (a guess; a vendor's guide says 30 to 100 events). Until then Explore can be opened by link only.
We help the first ten organizers: we type in their first event, crop their poster and check their address. That teaches us more about the form than any test.

**For the designer:** the demo has 27 events in six cities, which is about 5 in each. Design that state first, then 50. A script makes 500 and 5,000 invented events for measuring only, never for screenshots.

## 7. The organizer's side

**The form asks only what fits the type.** So step 1 starts with it. Most questions below are those of steps 2 and 8. The new ones are in bold.

| Question | Asked of | Needed? |
|---|---|---|
| Name | All | Yes |
| **What is it?** (type, with search) | All | Yes |
| **When?** One date · Several days, one ticket · Several dates | All | Yes. Then start and end. The end is filled in: 3 hours after the start |
| **Which weekdays, until when** | Several dates | Yes, at least 2 dates. Single dates can be taken out |
| Venue, or meeting point, with city | All | Yes |
| Address and place on the map | All | Optional. Without it: on lists, not on shelves |
| Poster | All | Optional. Same |
| About | All | Optional. Same, from 100 characters |
| Youngest age, language | All. Language not for *take part* outdoors | Optional |
| **Indoors, outdoors or both. For children?** | All. Filled in from the type | Optional |
| Performers | *Watch* | Optional |
| **How hard is it? What is included? What to bring?** | *Take part* | Level needed for Outdoors, else optional |
| **Opening hours, closed days** | *Drop in* | Needed |
| **Programme:** day, time, title, stage or session | Several days (R3) | Optional |
| **Show it on Explore?** | All | On at first. Off: by link only |

- **Level has four words, each with a meaning:** for everyone · easy · needs fitness · needs experience. The writer explains each in one sentence.
- **For a series** everything is typed once. A later change asks: "This date, or all coming dates?" Date, venue and price of a date on sale cannot be changed, as today.
- **The listing check** stands on Review and on the event's page: "5 of 7 done". The seven: type, poster, about, address, end, age, language. Each missing one says what it brings: "Add a poster, and this event can stand on 'This weekend'."
- It is a list and not a grade. It never stops anybody from selling.
- Next to it is the card as Explore will show it, on a phone.
- **Alternative:** a poster and address needed before selling. Better pages, but organizers would give up at the form or upload anything. Turn to it when fewer than 6 in 10 listings are complete.

## 8. Trust

Known limit today: anyone can open a store and be on Explore, under any name, also one that looks like another organizer's (code, `phase-4.md`).
In October 2026 two men were arrested in Ahmedabad. They had sold fake garba passes with the names of about 25 known organizers (seen).

| Question | Decision |
|---|---|
| **Who may be listed?** | **This plan forces the question that was postponed.** Anyone may sell by link. Explore shows an organization after a person at Kataar said yes, once for each organization. We look at the name, a phone number that is answered, a venue or an earlier event. Its payout account must be accepted by Razorpay for paid events |
| Why once and not for each event? | One person cannot read every event. The first event tells most of it |
| **What the organizer sees** | "Your event is on sale by its link. We are checking your store, and it will be on Explore within a working day." |
| **Report an event** | A link at the foot of every event page: not real, wrong details, somebody else's picture, not allowed, wrong category. No account needed, a limit for each address |
| **Taking down** | Two steps. *Off Explore* at once, when in doubt. *Sales closed* as well, when it looks fake. Tickets sold stay visible, with a note. The organizer gets a mail with the reason and how to answer |
| **The money** | Payouts leave two days after the start (code), after step 2 two days after the end. A stopped event must also stop its payout. That switch does not exist yet |
| **How fast** | Fake: the same day. All others: a first answer within 48 hours, solved in a month. The law firms name these two for marketplaces |
| **With what** | In R1 a script with an entry in Activity, no admin page. At 10 reports a week the admin page comes |
| **Past events** | Off every list at their end. The page stays at its address with "This one is over", and leads to the next date of the series or to the organizer. Tickets need it, and old links keep working |
| Ratings, "verified" marks | Not now. A mark is a promise, and we check too little for one |

## 9. Search engines and sharing

**Addresses.** Stores live at `/<store>`, so cities cannot live at the root.

| Address | Page |
|---|---|
| `/explore` | Everywhere |
| `/explore/mumbai`, `/explore/comedy` | A city, a category. Both lists are closed, so one word cannot mean both |
| `/explore/mumbai/comedy`, `/explore/mumbai/this-weekend`, `/explore/mumbai/free` | Both together |
| `/explore/mumbai?type=stand-up&lang=hi&price=500` | Everything finer. Several categories: `?category=music,comedy` |
| `/<store>/events/<id>` | One event. As today |
| `/<store>/series/<id>` | A series (R2) |
| `/explore/picks/<name>` | A collection (R2) |

- **Do now, it costs nothing:** reserve `activities`, `artists`, `collections`, `festivals`, `outdoors`, `performers`, `picks`, `series` and `weekend`, before a store takes them. The list has `cities`, `venues` and `categories` already.
- **Cities** come from one list in `packages/shared`: all of India (193 since 2026-12-25, first planned as about 35), with other names (Bangalore, Bengaluru) and suburbs (Thane belongs to Mumbai, Gurugram to Delhi NCR). It takes the place of the city part of step 4. A city outside the list can still be found by search and filter.

| Indexed | Not indexed |
|---|---|
| Coming events. Stores with a coming event | Anything after a `?`. Checkout, tickets, by link only |
| A city from 5 events, a category from 5, both together from 3 | The same pages below that. They still open |
| A festival type all year, once it has had 3 events ("Garba in Mumbai"). Between seasons it says when it was last, and what else is on | Past events are taken off the sitemap. Their pages stay |

- **For Google** each event page carries name, start, end, place with address, price, picture, performer. Name, start and address are required, one page for each event, and India is covered in English (seen). So D1 and the series fit without tricks.
- **For WhatsApp:** poster, name, day, city and "From ₹900" in the preview. In India this matters more than Google, I believe (guess).
- **Leave the event's address as it is.** A name in it would be nicer. It comes when shared links are measured and look bad.

## 10. Does it work? Five numbers

There is nothing in the product today that measures visits (code). R1 needs two small things: the order remembers whether it began on Explore, and the API counts answers without a result. No outside service, no profile of a person.

| # | Number | First goal (guesses, set anew after 4 weeks) |
|---|---|---|
| 1 | Tickets that began on Explore, of all sold online. **The one that matters:** below 1 in 20 after half a year, listing is not worth its work | 1 in 10 |
| 2 | Visits to Explore that open an event | 4 in 10 |
| 3 | Cities with 8 or more events in the next 30 days | 1 when we open, then 3 |
| 4 | Searches and filters that find nothing | Fewer than 1 in 10 (same as D6) |
| 5 | Listings with all seven points | 8 in 10 |

## 11. The order

**What this does to phase 5.5**

| Decision or step | What changes |
|---|---|
| D1 | Stays. Its series column is used in R2. New: a pass can be one more event in a series |
| D2, D3, D4 | Stay. A series copies the batches to every date. Two dates may have different prices, one date never gets cheaper |
| D5, D9 | Stay. All dates of a series use the same poster |
| D6 | Stays, but its limit counts dates. 170 series of 60 dates are 10,000. Folding a series into one card is new work for the query, and is measured with step 4 |
| D7 | Stays |
| D8 | Stays. The venue is also the meeting point. "Near me" needs its coordinates |
| Section 3, sort and filter | "Any number of the nine" becomes thirteen, with types. A period finds what is running then, not only what starts then |
| Step 2 | Unchanged, and now the most urgent |
| Step 4 | Takes in the list of cities and the types |
| Step 8 | Unchanged. The seller's details are needed for section 8 |
| Step 10 | Its part for search engines moves forward to R1.4 |
| Step 11 | Unchanged, in R2 |
| Steps 13, 14 (videos) | Move behind R2. Nothing in listing needs them |
| Section 6, "a running order" | Is the programme of R3 |
| Phase 6.5, "copy an event" | The series tool of R2 does most of it |

Sizes: S is days, M one or two modules, as in the proposal.

### R1. What's on in your city

*The visitor gets* a page for their city and for each category, with real posters, that looks good with 8 events. *The organizer gets* a type to choose, a preview, and an answer to "why am I not on Explore?".

| # | Step | From phase 5.5 | Size |
|---|---|---|---|
| R1.1 | Four new categories, 59 types, second homes. The form asks for the type. Reserved addresses | New | S |
| R1.2 | End, doors, end of sales. A period finds what is running | Step 2, and a little more | M |
| R1.3 | Cursor, several words, newly added, kept answers, cities with other names and suburbs, types in the search | Step 4 | M |
| R1.4 | Addresses for city, category, period. Old links lead on. Sitemap and event data | New, and part of step 10 | S |
| R1.5 | Age, languages, terms, address, gates, who the seller is | Step 8 | M |
| R1.6 | Pictures, poster on pages and in shared links | Steps 9, 10 | M |
| R1.7 | The city page: shelves, what hides itself, `/explore/how` | New | M |
| R1.8 | Kataar's yes for an organization, by link only for an event, report, off Explore, stop a payout | New | M |
| R1.9 | The listing check and the preview | New | S |
| R1.10 | Two counts: where an order began, answers without a result | New | S |

**Side by side:** 1, 2 and the pictures of 6. Then 3 and 5. Then 4, 7 and 8. Then 9 and 10. Google needs the address of R1.5 before the event data of R1.4 counts.

**Done when:** a new organizer lists a stand-up evening. Before Kataar's yes it sells by link and is not on Explore. After it, a buyer finds it at `/explore/pune/comedy`. With 5 events in the city no part of the page is empty. An exhibition shows in its third week. A reported event is off Explore within a minute of the script.

**Then phase 5.5 goes on as planned:** steps 1, 3, 5, 6, 7 and 12 (batches, fewer requests, lists). Step 1 can run beside R1, since nothing in R1 changes a price.

### R2. Every weekend

*The visitor gets* treks, walks, courses and weekly comedy as one card with many dates, tours by city, garba by night or season, and festivals by month. *The organizer gets* a year of Saturdays from one form.

| # | Step | From elsewhere | Size |
|---|---|---|---|
| R2.1 | The series: many dates at once, one card, dates on the event page, its own address, folded in the dashboard too | D1's column, "copy an event" of Phase 6.5 | M to L |
| R2.2 | An event may sell fewer places than a standing section has | New, touches inventory | S |
| R2.3 | Cancel one date and refund everybody | Brought forward from Phase 6.5 | M |
| R2.4 | Questions for *take part* and *drop in*. Filters: language, indoors or outdoors, for children | New | S |
| R2.5 | Performers and sponsors, found by search | Step 11 | M |
| R2.6 | Festivals by month, Outdoors, types as chips where a category has two or more | New | S |
| R2.7 | Picked by Kataar: a list by hand, filled by a script | New | S |

**Done when:** a trek runs on 12 Saturdays and is one card. The third Saturday is sold out and the card shows the fourth. One date is cancelled and only its buyers are refunded. Ten garba nights and a season pass never sell more than the ground holds.

### R3. Bigger festivals, bigger city

After the first real customers, so after Phase 8. Two things are likely enough to plan. Everything else waits for its reason.

| What | What brings it |
|---|---|
| Programme: days, stages, sessions | The first festival with two stages, or a course that lists its dates in "About" |
| The row of 14 days, and "Near me" | 30 events, and 10 within 25 km, in one city |
| Passes and day tickets from the same places (2.2 B) | See 2.2 |
| Couple, group and stag tickets | The first club or garba organizer. Then it moves up to right after step 7, as phase 5.5 says |
| Questions to the buyer: T-shirt size, emergency contact | The first run or multi-day trek. Personal data, so with a date of deletion |
| "Tell me when something is on in Pune" | 1 in 20 visits ends on a city without events. With the reminders of Phase 6.5 |
| Venue pages, performer pages, map, month calendar, popular | Section 4 |
| Slots below the event | Section 2.1 |
| Paid places | Not before 500 events in one city, and then marked. My advice is no |

## 12. For the designer and the writer

**Design, in this order:** (1) the city page with 5 events, phone first, (2) the same with 50, (3) a category in a city, (4) the card in seven states: one date, several days, series, running, opens later, few left, sold out, (5) the form's first step with type and "When?",
(6) the listing check with preview, (7) the report sheet, (8) for R2: dates on the event page, Festivals by month.

**Write:** 13 categories in one and many, 59 types in one and many, the sentence that helps between Music and Nightlife, the four levels, "Meet at", card dates ("Sat 3 Jan and 11 more dates", "Until 14 Feb"), shelf titles, `/explore/how`, the seven points of the check, the mails for "listed", "not yet" and "off Explore", report reasons, a city without events.

**One contradiction to settle:** `docs/product-flows.md`, section 0, tells us never to say "queue". The owner's rule since then is to say "queue" always. The document needs the change, not the new pages.

## 13. What others do

Read on 2026-12-24. **Seen** is what stood on the page. **I infer** is mine. "Search result" means I read only a summary.

| Site | Seen | I infer |
|---|---|---|
| **District** | Top: Dining, Movies, Events, Stores, Activities, Play, Comedy. Events in Bengaluru: Christmas, NYE, Music, Nightlife, Sports, Performances, Fests & Fairs, Food & Drinks, Social Mixers, Screenings, Fitness, Conferences, then festive outings, venues near you with km, artists. Filters: today, tomorrow, this weekend, under 10 km. One card for many dates. [events](https://www.district.in/events/upcoming-events-in-bengaluru), [activities](https://www.district.in/activities/bengaluru-activity-tickets), [adventure](https://www.district.in/activities/adventure-in-bengaluru), [fairs](https://www.district.in/activities/fests-fairs-in-bengaluru/) | The season changes the categories. Activities and events are apart because activities are open daily. We do not list those, so we need no such split |
| District, a festival | Two days as one event, acts listed by day, things to know, organizer with likes and number of events. [Home Festival](https://www.district.in/events/home-festival-2026-buy-tickets) | One event with a later end is enough |
| District, a trek | "Thu, 24 Dec onwards, Multiple Dates", nine pick-up points in the text, no level. Its address still has a date of July 2024. [trek](https://www.district.in/events/nandi-hills-sunrise-trek-by-tripbae-jul19-2024-buy-tickets) | A series lives for years at one address. The template was made for shows |
| District, no results | "No 'Going Out' Options Yet!" on its Navratri page in December. [page](https://www.district.in/events/book-navratri-events) | Season pages die between seasons |
| **Insider** | Leads to District, permanently. [insider.in](https://insider.in) | No longer separate |
| **Townscript** | "Discontinued". [page](https://www.townscript.com/in/mumbai) | Its organizers need a new home. Worth asking them |
| **AllEvents** | 22 tiles with counts, from Music (84) to Speed Dating (1). Pages by city, category and time. Nearby cities. [Mumbai](https://allevents.in/mumbai) | Counts make small categories look small. We hide the number on chips |
| **HighApe** | Few tiles, two of them seasonal (New Year, Christmas). Tags with counts, such as DJ Night 249. [Bangalore](https://highape.com/bangalore) | One city and one mood first works |
| **KonfHub** | Its public events page: "No events found". [page](https://konfhub.com/events) | A listing without supply. The warning for us |
| **Fever** | More than 20 categories, eight of them with a second level. Moods as tags. Top 10. Search result: one page with "Select date and session". [London](https://feverup.com/en/london) | Two levels work at that size. Moods come from the platform |
| **Eventbrite** | Pages by city and date, free, categories, popular, nearby cities. [Mumbai](https://www.eventbrite.com/d/india--mumbai/events/) | City and period are the pages people land on |
| **Luma** | 12 categories with counts. City pages made by its own team, 26 events in Bengaluru, 3 in Mumbai. [discover](https://luma.com/discover), [rules](https://help.luma.com/p/featuring-your-event-on-luma) | A page with 26 good events is respectable |
| **Airbnb Experiences** | At least 5 photos, identity and licence checks. [standards](https://www.airbnb.com/help/article/1451). Search result: 19 categories at its new start, levels for how strenuous it is | Checking the host once, before listing, is normal |
| BookMyShow | Not readable. A 2018 article: Activities with food, nightlife, amusement parks, adventure, gaming, tours. [article](https://indiantelevision.com/mam/bookmyshow-introduces-activities-section/) | |

**Other sources:** [event data for Google](https://developers.google.com/search/docs/appearance/structured-data/event), [filters and Google](https://developers.google.com/crawling/docs/faceted-navigation),
[garba prices, 2024](https://district.in/navratri-nights-at-rule-34-garba-celebration-navratri-2024/event), [43 ticketed garba nights in Mumbai, couple passes](https://www.freepressjournal.in/lifestyle/garba-mafia-rent-a-partner-ads-and-couple-passes-put-mumbais-singles-in-a-spot),
[Lollapalooza ticket names](https://www.oneindia.com/mumbai/lollapalooza-india-2026-tickets-complete-line-up-for-mumbai-s-biggest-music-festival-revealed-7844135.html), [an artist page without events](https://district.in/kamakshi-khanna/artist), [city launch, a vendor](https://miracuves.com/blog/go-to-market-strategy-for-ticketing-platforms/), [fake garba passes](https://deshgujarat.com/2026/10/19/ahmedabad-police-nabs-rajasthan-duo-for-selling-fake-garba-passes-on-instagram/), [marketplace rules, a law firm](https://www.indialaw.in/blog/consumer/consumer-protection-e-commerce-amendment-rules-2026/pdf/), [the same, SCC Online](https://www.scconline.com/blog/post/2026/09/14/consumer-protection-e-commerce-amendment-rules-2026-explained/).
As search results only: [bhajan nights](https://theprint.in/feature/delhi-just-had-its-biggest-bhajan-clubbing-event-glitter-tilak-and-jai-shree-ram/2815503),
[Eventbrite's recurring dates](https://www.eventbrite.com/help/en-us/articles/256014/create-multiple-date-or-recurring-events/).

**Not verified**
- BookMyShow, DICE, GetYourGuide and Eventbrite's help pages refused to be read. Their category trees and rules are missing here. I read websites only, and no app.
- The law comes from two summaries, not from the gazette. Whether Kataar is a "marketplace" under it, and tax and permits for each kind of event, need a lawyer and an accountant.
- No organizer or buyer was asked. The tree, the thresholds and the goals are judgement.
- How common day tickets with a season pass are, beyond the garba pages found, is not measured.
- That folding a series into one card is fast enough at 10,000 dates is not measured.

## 14. Questions for the owner

| # | Question | My recommendation | With the other answer |
|---|---|---|---|
| 1 | Do we list only what is sold on Kataar? | Yes. Every price and "Few left" is then true | Pages fill faster. Somebody has to collect and correct foreign events, and R1 grows by an import, a link out and a second kind of card |
| 2 | Does Kataar say yes to an organizer before Explore shows them? You had postponed this. A public Explore needs an answer | Yes, once for each organizer, within a working day. Selling by link stays open to all | Everybody is listed at once. Then reports and taking down must work day and night, and the first fake costs our name |
| 3 | Which city first, and which kinds? | The city where you can visit ten organizers yourself. Comedy, music and workshops first, outings with R2 | Several cities at once: each looks empty, and we learn less from each |
| 4 | Is it right that a weekly trek is a series of up to 60 dates, and that go-karts, turfs and theme parks are not for us? | Yes | Slots below the event: a phase of its own that changes holds, the queue and payouts, before the first customer |
| 5 | Are garba, festival or club organizers among the first ten? | Plan without them: passes in fixed shares, no couple tickets | Couple tickets move up to right after the batches, and passes from the same places move from R3 to R2. Both touch the hold |
| 6 | May the videos (steps 13, 14) wait until after R2, and R3 until after Phase 8? | Yes. A poster sells the first events, and R3 needs real customers | Videos first: R2 and its outings come later by two steps |
| 7 | Who reads reports, also in the evening, and who asks the lawyer before Explore is public? This widens question 4 of phase 5.5 | You, with one address and one phone number. Fakes the same day, all others within 48 hours | Without a name R1.8 is a form that nobody reads. Explore then stays by link only |
