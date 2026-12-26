# Kataar: how listing events looks and works

UI and UX, 24 December 2026. For the owner to decide from, and for engineers to build from.
Next to this file is `mockup.html`. Open it in a browser: the bar at the top switches between nine screens. It holds invented events only.

- Words are the writer's (`content.md`). New words that I needed are listed in section 16, marked "for the writer".
- **R1** and **R2** are the product manager's releases. Festivals and Outdoors are R2 and are designed here as fully as the city page.
- Seen in a desktop browser at 390 and 1280 px on 24 December, all nine screens. Not yet on a real phone, see section 17.

## 1. The idea in five sentences

1. **The title is the control.** "Comedy in Pune, this weekend" is what the page is, what its address says, and what you press to change it.
2. **Lists are days, not a grid.** Each day has a big number and takes as much room as it has events. So every city page has its own shape, the shape of its week.
3. **The queue takes the shape of the category.** The strokes we already use become a grin for Comedy, a ridge for Outdoors, a garland for Festivals.
4. **One card, in two shapes,** with at most one state. A series looks like several sheets on top of each other.
5. **The page grows with the city.** With 5 events there is almost nothing to press. With 50 there is.

## 2. Where I disagree with the product manager

I designed my way in the mock-up. The other way is written here, so that the owner can choose it.

| # | The plan says | I propose | Why |
|---|---|---|---|
| 1 | With 5 events: the list, and the categories that have something | No categories below 8 events | A press on "Comedy" would lead to the one card that is already on the screen |
| 2 | With 50: shelves "This weekend", "New this week", "Free" | No shelf for Free. It is a filter, a suggestion in the search, and its own page | Three shelves in a row look like every other site. Free is a wish about money and not a mood |
| 3 | A list by date, days with a count in R3 | Headings by day in R1. The row of 14 days stays R3 | The heading costs nothing: the list is sorted by day anyway. Without it a list of 50 is a wall |
| 4 | "This weekend" is one shelf | Two days side by side, Saturday and Sunday | Nobody is free "at the weekend". They are free on Saturday |
| 5 | Types as chips in R2 | Types as words above the list, in R1, by the same rule (two types with 3 events each) | It needs only the type, and R1.1 brings that |
| 6 | The series has a page that lists its dates | The series opens the event page at its next free date, with all dates on it | One page less to build, and a buyer from Instagram is one press from the tickets |
| 7 | The form keeps its four steps | Five: What, Where, Tickets, Page, Review | "What" grows by type and dates, and poster, text, age and language need a home. "Page" is what the listing check looks at |
| 8 | An event without a poster stands on no shelf | In a city with fewer than 50 events it stands behind those with one, and is not left out | Else the shelf of a small city is empty. Our own drawn poster is good enough to show |

Point 8 changes one sentence of the listing check. In a small city "because it has no poster" would only be true when the shelf is full.

## 3. How it hangs together

**The header hardly changes.** Logo, Explore, My tickets, Sign in, and for visitors on a wide screen "Sell tickets", as in `shell.tsx`. No menu, no city in the header, no bar at the bottom of the phone. The choice of what, where and when lives in the title, because it belongs to the page and to its address.

| Part of the title | What it opens | Address |
|---|---|---|
| What: "What's on", "Comedy", "Treks and hikes" | Tiles with the categories that have events in this city, fullest first | `/explore/pune/comedy` |
| Where: "Pune" | Cities with their number of events, and a field that knows suburbs ("Thane" finds Mumbai) | `/explore/pune` |
| When: "any day", "this weekend" | Today, tomorrow, this weekend, next weekend, and a month to choose a day | `/explore/pune/this-weekend` |

- What is **not** set stands last and in grey: "Comedy in Pune, *any day*". What is set is in the ink colour. That is the whole legend.
- The order follows the writer's headings. "What's on in Pune", then "This weekend in Pune", then "Comedy in Pune". Only the grey end is mine.
- Everything else (price, language, level, for children, order) is behind "Filters", because it is about the person and not about the page. It never shows in the title.

**Which page a press on a category opens.** Festivals and Outdoors open their own page (R2). In R1 they open the normal category page. All others open the category page.

**"I am bored on Saturday", in presses.** Explore opens in my city (0). The weekend is the first thing on it, Saturday first (0). I press a card (1), I press Back (2), and stand where I was. The product does this today with `rememberExplore` and `backToExplore`, and the new addresses fit in without a change to the idea.
What has to be kept on the way back: the address, the scroll position, the days that were unfolded, and the pages already loaded.

**How the city is chosen.**
- First visit: Explore for all of India, titled "What's on across India". The last two words are pressable.
- After a choice the device remembers it, and Explore leads to that city. A link to another city shows that city and changes nothing that is remembered.
- We never guess from the network or ask for the location on arrival. A wrong guess hides every event that the visitor could go to.

**Search** stands under the title, on every list from 8 events. It stays at the top while scrolling, with "Filters" beside it (since D29 also on a wide screen). That is one row of about 68 px, where today two rows take about 132 px.
- Before typing: "Try" with This weekend, Free, Stand-up, Treks.
- While typing, in this order: kinds of events, cities, events with a small poster, organizers, and last "Search for "{word}"". At most 3 of each, 9 in all.
- A kind without events is still suggested, with "Nothing on right now". It says that we understood.
- Choosing a suggestion opens a page. It never only fills the field.
- On a phone the suggestions take the whole space above the keyboard.

## 4. The city page

### With 5 events (screen a)
Order on a phone and on a wide screen:
1. Title, only the city can be pressed. One sentence: "5 events in Jaipur, soonest first. More from other cities below."
2. **The next event, large.** Its poster is as wide as the phone, then a day number of 68 px. On a wide screen the name stands on the left in 88 px and the poster on the right.
3. The other four, by day. A day with one event may be larger, so five events fill a page without padding.
4. "Elsewhere in India", five posters.
5. The foot: "Every event here sells its tickets on Kataar." and "How we order events".

No search, no filters, no tiles, no shelf. Nothing on the page is empty, and nothing says "only".

### With 50 events (screen b)

| # | Block | Phone | Wide | Shown from |
|---|---|---|---|---|
| 1 | Title and "50 events in Pune, soonest first." | 2 or 3 rows | 1 row | 1 |
| 2 | Search and Filters | Stays at the top | Stays at the top too, since D29 | 8, filters from 12 |
| 3 | **This weekend**, two days | Two rows of posters to push, 200 px wide | Two columns. First poster large, three small ones beside it | 4 events in the two days |
| 4 | Ways in: 7 fullest categories and "All" | 2 in a row | 4 in a row | 8 events |
| 5 | New this week | One row to push | 5 in a row | 4 that are not above |
| 6 | Everything, by date | Cards lying down | Two in a row beside the day number, which stays in view | always |
| 7 | Foot | | | always |

- From Sunday afternoon block 3 shows Sunday only. From Monday it shows the coming weekend.
- A day with more than 6 events shows 6 and "See all 8 on Saturday". So 500 events stay a list of days.
- "On now" (exhibitions, fairs) stands after today, as the plan says, with its own heading instead of a day number.
- After 20 events: "Show 30 more". A button and no endless scroll, so the foot can be reached.
- As soon as a filter, a day or another order is set, blocks 3 to 5 go away and the page is a plain list with a count. Somebody who filters is no longer strolling.

### Why it is not everyone's grid of posters
- The first thing is a sentence and a date, not a banner that turns.
- The largest type on the page is a day number. Rozha was made for that.
- Pictures come in four sizes, by meaning: next event, first of the day, on a row, in a list.
- Colour comes from the posters alone. The page itself is ink on black, and pink appears nowhere on it.

## 5. A category in a city (screen c)

Order: the drawing, the title, the category's sentence, types as words if there are enough, search and filters, count with the set filters, days.

**13 categories and 62 types without a wall of chips:**
- Buyers never see 13 at once unless they ask. They see 7 on the city page and all in the sheet, only those with events.
- Types show as one row of words that can be pushed sideways, underlined when chosen. Only when two types have 3 events each. In all other cases the types are found by search and stand on the cards.
- "Other" is never offered.

**One idea for each category: the queue in its shape.** 56 strokes on a phone and 130 on a wide screen, 3 px wide, 52 and 72 px high, in the ink colour. When the page arrives, each moves once into its shape the way that thing does: the smile spreads from left to right, the curtain opens from the middle, the crowd sits until the wave gets it up. A stroke takes 480 ms and the last one starts after 420, so all of them stand within a second. The tiles use the same drawing with 40 strokes.

| Category | The queue becomes | Category | The queue becomes |
|---|---|---|---|
| Music | a sound level | Sports | a wave going through the stands |
| Nightlife | a skyline | Outdoors | a ridge |
| Comedy | a grin | Workshops | a weave |
| Theatre | an open curtain | Food | a bowl with steam |
| Dance | a wave of steps | Talks | two people talking in turn |
| Festivals | a garland with flags | Exhibitions | frames on a wall |

- No new colour, no icon, no picture to buy, 3 to 5 KB each, and it is ours: nobody else has a queue.
- `docs/product-flows.md` allows the strokes only as house picture and queue picture. This needs a third use written there: **the category drawing**. Two rules keep them apart: it never stands beside a count, and it never stands on an event, order or waiting page.
- **What I left alone on purpose:** the drawn posters do not depend on the category. A type can be changed after tickets are printed, and the poster on a ticket must stay the same.

## 6. Festivals by month (screen d)

People plan a festival, so the question is "which month", not "which day".

- Title: "Festivals across India, any month". All cities at first, because people travel for these. "Where" and "month" can be pressed.
- One section for each month, with its name in 64 px. It stays in view on a wide screen.
- One festival is one card lying down, with its city, and next to it **the month as 31 strokes**. The days of the festival stand tall, weekends half high. So a ten-night fair, a weekend and one night look different before anybody has read a word. On a phone the strokes stand under the card.
- Months without festivals are left out.

| Case | On the card | On the event page |
|---|---|---|
| One ticket for all days | "One pass for all three days" | One row |
| Day tickets and a pass | "One day ₹1,199, both days ₹1,999" | Days first, pass last, each with what it is good for |
| Nights such as garba, one ticket each | A series: "Sat 2 Jan and 9 more dates", sheets on a pile | The dates as tickets to choose |
| Nights and a season pass | "One night ₹299, all ten ₹1,999" | Dates first. Under them one row: "All ten nights" with its price |
| Free | "Free, one ticket for all four days" | |

- **Passes until R3.** The writer's hint says a pass is one more event in the series, with its own places. On the buyer's page it must not look like an eleventh date. So the series needs a mark "this one is the pass", and the page shows it as a row under the dates.
- **Between seasons.** At the end of the page, and on the address of the type: "Garba nights in Pune: that was it for 2026", the number of nights, the last date, and a way on. The address stays all year, so links and Google keep it. We never say when the next one is.
- Below 6 festivals the page is the normal category page.

## 7. Outdoors (screen e)

A concert asks "do I like it?". A trek asks "can I do it, how do I get there, and is there room for me?". So the card, the filter and the page change in that order.

| | A concert | An outing |
|---|---|---|
| Title | in Pune | **near** Pune |
| First filter | none | **How hard**, four buttons with one to four bars, on the page itself |
| Grouped by | day | weekend |
| Under the name | date, venue, price | **bars and level, hours, youngest age**, then date, then "Meet at" with the time |
| Date shown | its date | the next one with places. "And 10 more dates" counts only dates with places |
| First fact on the page | Venue | Meet at, Be there at, Back by |

- Pressing a level shows the writer's sentence for it under the buttons. So the filter teaches what the word means before anybody books.
- Bars and word always stand together. Bars alone would be a code, and colour is not used for danger.
- The two harder levels show the doctor's sentence on the event page, above the tickets and not at the foot.
- What is included stands on the page and not on the card. A card with five facts is read by nobody.

## 8. The card (screen i)

**One component, `ShowCard`, with two shapes.** `poster`: sheet over words, on shelves. `row`: sheet beside words, in lists. The large first event of a small city is the `Lead` that store pages already have.

From top to bottom: type as a label in the poster's own two colours, name (2 rows at most), date, place, price and one state, organizer (only lying down).

| Case | Date | State | How it looks |
|---|---|---|---|
| One date | Sat 26 Dec, 6:30 pm | | |
| Several days | Sat 16 to Sun 17 Jan | | |
| Series | Sun 27 Dec and 15 more dates | | Two more sheets look out behind it, in its own colours |
| Running | Until Sun 14 Feb | | |
| Opens later | Sat 2 Jan, 8:30 pm | Opens Mon 28 Dec, 12 noon | ink, not amber |
| Between two batches | | Next tickets Fri 1 Jan, 10:00 am | ink |
| Few left | | Few left | amber |
| Sold out, or closed | | Sold out, in place of the price | Poster and label grey |

- **Under a day heading the card says only the time:** "8:00 pm", "4:30 am and 10 more dates". The day stands above it. The writer's table does not have this case.
- A state is always a word. Amber and grey only support it.

**Posters of any quality.**
1. An uploaded picture is **never cut**, and nothing is printed over it. Organizers put dates, sponsors and faces up to the edge.
2. Near 4 to 5 (up to 5 percent off) it fills the sheet.
3. Any other shape lies whole **on the sheet that we draw for this event**, with a small shadow. A photo lying down, a phone story and a square flyer all become one tidy row. The drawn sheet is there anyway while the picture loads.
4. Smaller than 600 px on the short side: we take it, and show it at its own size on the drawn sheet, not stretched. The form says so at once.
5. Without a picture: the drawn poster with the name on it, as today.

**For engineers:** all dates of a series must show the same poster, so the drawing has to start from the series and not from the event. The loading page knows only the event from its address. For a direct link to one date, show the blank sheet until the answer is there, and not a wrong poster for half a second.

## 9. The event page where kinds differ (screen f)

The frame stays (`EventFrame`, poster, glow, tickets, bar at the bottom). Only the block above the tickets changes.

| Kind | Block above the tickets | Facts, first to last |
|---|---|---|
| One date | none, as today | When, Venue, Doors open |
| Series | **Choose your date**: tickets to press | as its type |
| Several days | The days as a sentence, and rows for day tickets and pass | First and last day, Venue |
| Drop in | "Open", the hours, "One ticket, any one day you like." | Until, Venue, Last entry |
| Outing | Choose your date | Meet at, Be there at, Back by, How hard, Youngest age, Included, Not included, Bring, If the weather is bad |

**Choosing a date.**
- Each date is a small ticket, 84 by 116 px, with "Few left" or "Sold out" on it. The next date with places is chosen already, and the address names it.
- On a phone the row is pushed sideways. On a wide screen the dates stand in rows. From 13 dates on only 12 stand there, and "All dates" opens the month.
- A press changes the text below, the places and the bar **in place**. Nothing jumps and no page loads. Tickets already chosen stay, up to what the new date has left, and if that is fewer, the page says so.
- Two times on one day: the date is chosen first, then the times stand below it as two buttons.
- The word is "Choose your Saturday" when all dates fall on one weekday, else "Choose your date".

**What moves on a phone.** Poster as a band at the top, name, type with the bars, dates, places, then "Good to know". The dates come before all facts, because without a date there is nothing to decide. The bar "Hold 2 tickets" appears with the first ticket, as today.

## 10. Filters

| Filter | City | Category | Festivals | Outdoors |
|---|---|---|---|---|
| What, where, when | Title | Title | Title, by month | Title |
| Type | in search | Words above the list | in search | in search |
| How hard | | | | On the page |
| Price: Free, under ₹500, under ₹1,000 | Filters | Filters | | Filters |
| Language | Filters | Filters | | never |
| For children | Filters | Filters | | Filters |
| Order: soonest, lowest price | Filters | Filters | always by month | Filters |

- A filter hides itself when every result gives the same answer, and "Filters" shows from 12 results, as planned. The mock-up shows it on 8 and 9 events, so that it can be tried.
- **Set filters are seen in two places:** a number on "Filters", and one chip each beside the count, with a cross. One press takes one away. From two on there is "Clear all".
- What, where and when are never chips. They stand in the title, and there you put them back to "any day".
- On a phone the sheet opens from below, on a wide screen at its button. The list behind changes at once. The button at the bottom counts: "Show 9 events". With none it says "Nothing with these", before anybody closes the sheet.
- Few results are no reason to loosen a filter behind the visitor's back. We say what is there.

## 11. The organizer's side

### First step of the form (screen g)
1. **Event name.**
2. **"What is it?"** One field with search over 62 types and their words. "Dandiya" finds Garba. Each suggestion says where it will stand: "in Festivals". Pairs that people mix up carry a half sentence: "The night itself." and "Learning the steps before it." The last one is always "Something else". On a phone use the existing `Select` with search, which opens from below.
3. **"When?"** Three answers, each with a small picture in strokes: one tall, a block of tall ones, every fourth tall. The difference between "several days, one ticket" and "several dates, a ticket for each" is the hardest thing in this form, and the picture says it faster than the words.
4. Only the fields of that answer. Beside it, on a wide screen, the card as buyers will see it, changing with every answer.

**Making a series.** Seven day buttons, first and last date, start and end. Under it stands the sentence that counts: "11 dates: every Saturday, 4:30 am, from 2 January to 20 March." and each date as a chip with a cross. A date taken out can be put back. Errors stand in that box, for example above 60 dates.

**The heading.** The step is called "What is it?" today, and the writer gives the same words to the field. I named the step "Your event".

### The listing check (screen h)
- Six or seven strokes, tall when done. "3 of 6 done". Below only what is **missing**, each with its reason and one button. What is done is folded away.
- Next to it a phone with the real card between two blank neighbours. A poster added on the left appears there at once.
- It stands on Review and on the event's page. It is no gate and has no colour: amber is for what needs the organizer now, and nothing here does.

### "Why am I not on Explore?"
- "Where it stands", under the check, three sentences at most, each with its way out: "Not on "This weekend", because it has no poster. Add it".
- In the list of events one short state: On Explore, By link only, Being checked, Off Explore.
- "Off Explore" is the one case in amber, because somebody has to act. The mock-up has a switch for the four cases.

## 12. Reporting, and events that are over

**Report.** A quiet link at the end of every event page. It opens a sheet: five choices, "What did you see?", an email that may stay empty, "Send report". Sent: "Thank you. A person reads this." No sign-in. If sending fails, the typed text stays.

| Page | What stays | What goes | What comes in place of the tickets |
|---|---|---|---|
| Over | Name, date, poster in grey, About, seller | Prices, bar | "This one is over", and one way on: next date, store or city |
| One date cancelled | The page with the other dates | That date is struck through | "{date} is cancelled", "See the other dates" |
| Sales stopped | Name, date, poster in colour | Prices, bar, Share | The sentence of the writer. No red, no sign, no reason |
| Not taking place | Name and date | Everything else | "This event is not taking place" |
| Off Explore | Everything | nothing | Nothing. The page says no word about it |

## 13. Loading, empty, error, and reading without eyes

| Page | Loading | Empty | Error |
|---|---|---|---|
| City, category | Title is there at once, since it is in the address. "Looking" as the count, blank sheets of the right shape | "Nothing on in {city} right now", "A quiet Thursday in Pune", "Nothing with these filters". A queue of 40 strokes with a gap | "We could not get the events", Try again. Title, filters and search stay and work |
| Festivals | Two month names, three blank rows with a flat month | "No festival here yet", or the season is over | the same |
| Outdoors | Buttons for the level at once, blank rows | "Nothing this weekend near Pune", with the next one | the same |
| Event with dates | Poster and glow at once, blank tickets | No date left: "Sold out", the store's other events | Only the dates failed: the page stays, the row says Try again |
| Form | none: it opens ready | "Nothing fits "{word}"" | Beside the field. What is typed stays |
| Listing check | Strokes flat, no number | "All 6 done." | "We could not check it", Try again |
| Report | none | | "Your report was not sent." |

A block that fails takes only itself away. If "New this week" does not load, nobody hears of it. If the list does not load, the page says so.

**Order on a phone** is the order in the HTML. Nothing is moved by CSS, except the poster of `Lead`, which stands right on a wide screen.

**Keyboard and screen reader.**
- The title is one `h1` with buttons in it. It is read as a sentence, and each button says that it opens a dialog.
- Days are headings, cards are headings one level lower. So a screen reader can jump from Saturday to Sunday.
- A card is one link. Its text says the full words: "Saturday 2 January, 7:30 pm, and 11 more dates". Poster, strokes and bars are hidden from it. The level is there as a word.
- Dates are radio buttons: one stop with Tab, then the arrows. A sold out date is read as sold out.
- Suggestions follow the combobox pattern: arrows, Enter, Escape. The focus stays in the field.
- Sheets are a `<dialog>`: the focus goes in, Escape closes, and it returns to the word that opened it, also after the title has changed.
- After a filter the count is announced ("9 events"). The list does not take the focus.
- Every target is at least 44 px. Contrast, calculated: ink on black 18.0, grey text 8.3, faint text 5.5, amber 11.6, labels 13.6 or more. Faint text is not used on the lifted surface.
- With reduced motion the strokes stand still and nothing rises. The page is complete without either.

## 14. Components

| Existing, used as it is | Existing, changed | New |
|---|---|---|
| `Shell`, `Dialog`, `Select`, `DatePicker`, `Field`, `Tabs`, `Button`, `TextButton`, `Notice` | `ShowCard`: shape `row`, series, one state, outing facts | **`TitleChoice`**: the sentence with its sheets |
| `Poster`, `PosterArt`, `Tilt`, `BlankShowCard`, `LoadError`, `Loading` | `Poster`: a picture of any shape on the drawn sheet | **`DayList`**: heading and cards by day, weekend or month |
| `EventFrame`, `SectionList`, `Stepper`, `SelectionBar`, `SeatSheet` | `EventFacts`: facts by kind | **`Strokes` drawings**: category, month, level, check. One component with a function for each shape |
| `Lead` of the store page, moved to `common` | `NothingFound`: a day or a season without events | **`DateTickets`**: the dates of a series |
| `StepsBar`, `rememberExplore`, `backToExplore` | `EventWizard`: five steps | **`SeriesDates`**: week days, sentence, chips |

Five new ones. `CategoryChips`, the City pill and the When pill go away. The listing check, the report and the stopped page are pages made of these parts and no components.

## 15. In which order

| # | Build | Goes with | Why here |
|---|---|---|---|
| 1 | Card: type label, one state, date words, pictures of any shape | R1.1, R1.2, R1.6 | Every page shows it |
| 2 | `DayList` and the page with 5 events | R1.7 | Our first city will look like this for months |
| 3 | Title as control, new addresses, city sheet | R1.3, R1.4 | Replaces chips and pills in one go |
| 4 | Form in five steps, "What is it?", "When?" with two answers | R1.1, R1.2, R1.5 | Without types no category page |
| 5 | The page with 50, category pages with their drawings | R1.7 | |
| 6 | Listing check, where it stands, report, stopped and past pages | R1.8, R1.9 | |
| 7 | Dates on the event page, third answer in the form, piles | R2.1 | |
| 8 | Outdoors, then Festivals by month | R2.4, R2.6 | Outings bring a series each week. Festivals can wait for the season |

**Try with real people before building the rest.** Five buyers and five organizers are enough, on their own phones, with the mock-up.

| # | Question | How we see it | If not |
|---|---|---|---|
| 1 | Do people see that the title can be pressed? | "Show me what is on this weekend." 4 of 5 find it without help | Put the three words into buttons under the title. The rest of the design stays |
| 2 | Do organizers choose the right answer to "When?" | Garba for ten nights with a pass, an exhibition, a trek | Ask "Can one ticket be used on more than one day?" instead |
| 3 | Do people read the pile as "more dates"? | "When could you go to this?" | The words carry it. Take the pile away |
| 4 | Does a beginner choose "Easy" for the right reason? | Ask what the bars mean | Show the sentence always |
| 5 | Is a list of days faster than a grid? | Time to an event for Saturday evening, both ways | Grid in categories, days in the city |

Number 1 is the largest risk of the whole design. It should be tested this week, on paper or with the mock-up.

## 16. Words

**Lengths, measured** with our two typefaces at 390 px (350 px of room). "Fits" is the longest that does.

| Where | The writer's text | Room | Fits |
|---|---|---|---|
| Search field beside "Filters" | "Event, place, or a word like trek" needs 224 px | 168 px | 24 characters. The mock-up shows "Event, place or trek" on a phone and the full text from 640 px |
| Title, one row | "Parties and nightlife" | 350 px | 14 characters at 48 px, 18 at 41 px. Longer ones go to two rows. Titles over 30 characters use the smaller size |
| "Needs experience" in a level button | 133 px | 110 px | 13 characters. It takes two rows, which looks fine |
| Card label | at most 24 characters | 165 px | "Photo, film or writing" takes 153. All 62 fit in a row of two |
| "Opens Mon 28 Dec, 12 noon" beside a price | 255 px | 230 px | It goes under the price |
| Type as a word above the list | "Contemporary and Bollywood dance" | the row can be pushed | A short form of at most 16 characters would be better: "Contemporary" |
| Steps of the form | | 65 px each | 8 characters |

**For the writer, my words:** "any day", "all events", "across India", "any month" (grey ends of the title) · "What are you in the mood for?" · "What would you like to do?" · "Which city?" · "Choose your Saturday" · "A place on the trek" · "Next weekend", "Weekend" · "See all 8 on Saturday" · "Show 30 more" · "Your event" (heading of step 1) · "How it is listed" · "Where it stands" · "How buyers see it" · "No festival here yet" · "We could not get the events" · "We could not check it" · "8 hours in all" · "All ten nights" · On Explore, By link only, Being checked.

**Words I kept and would change.**
- "Few left" on a trek. With 3 places of 30 I would say "3 places left" on the event page, and do so there. On the card the writer's words stay.
- "Easy" allows up to 4 hours on the feet, and a trek with a bus ride says "8 hours". That reads like a contradiction, so the page says "8 hours in all". Better would be two numbers: in all, and on foot.
- "Comedy open mics" in a page already called Comedy. "Open mics" would do there.

## 17. What I saw, what I infer, what is open

**Seen on their pages**
- District, city page: large featured cards, picture tiles for categories, chips Today, Tomorrow, This Weekend, Under 10 km. Series as "onwards, Multiple Dates". Its adventure cards show no level, no meeting point and nothing about what is included.
- District, one festival page: what is on by day, things to know, no named day tickets.
- Luma, discover and Bengaluru: 12 category tiles with counts, cities with counts, "Near Capacity" and "Sold Out" on cards.
- Fever, London: more than 20 categories with a second level, dates as "27 Dec - 28 Feb", "From £".

**Only in search summaries:** Google's event list with the date at the left, Resident Advisor's tabs and counts, Airbnb's slots with "3 spots available". Three sites refused to be read: Resident Advisor, Dice, Indiahikes.

**I infer:** all of them are a grid of pictures with chips above. None shows a week as a week. For outings the gap is larger: nobody answers "can I do it?" before the press. These are the two places where Kataar can look like nobody else.

**Not checked**
- Seen only in a desktop browser at two widths. Before that I checked by script that each screen has valid structure, no id twice, no request to the outside, that each press leads somewhere, and I measured the longest texts. I looked at the drawings and posters as one picture. Overlaps, sticky parts and sheets need a look on a real phone.
- The mock-up carries our two typefaces inside the file, so it is about 410 KB.
- Nearly all posters in it are drawn ones. The four "uploaded" ones are my own stand-ins. On a real shelf more pictures of organizers will stand, and the page will look less even.
- Speed with 500 cards was not measured. Drawn posters are heavy SVG, about 3.5 KB each.

**Only the owner can decide**
1. The title as the control. It is the boldest part and gives the page its character. It may also be overlooked.
2. The strokes as pictures for categories, against today's rule in the product flows.
3. Days instead of a poster grid. It shows fewer pictures on the first screen than District does.
4. Five steps in the form instead of four.
5. Whether events with our drawn poster may stand on shelves (section 2, point 8).
