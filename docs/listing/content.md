# Kataar as a place to discover things to do: the words

Written 2026-12-24 by the content writer, for the owner, the designer and the developers. It answers section 12 of `pm.md`. Nothing here is built, and no file in the repository was changed.

**How to read it.** Words in tables are final proposals, ready to copy. `{curly}` is a value. **R1**, **R2**: the release that may show the text, because before it the text would not be true. *Seen*: I read it on the page today. *Search*: I read only a summary in search results. *I infer*: mine. Section 15 has the addresses.

## 0. What I changed in the product manager's plan
| # | Change | Why |
|---|---|---|
| 1 | **The 13 codes stay.** Four categories get a fuller name on their page: Parties and nightlife, Outdoor activities, Food and drinks, Talks and poetry | One word fits a chip, but not always the content. A kavi sammelan is not a "talk", and a Sunday quiz is not "nightlife" |
| 2 | **62 types instead of 59.** New: Jams and karaoke, Folk theatre, Children's camps | People type these words, and each has its own questions or season. The first and the third clearly pass the PM's test. Folk theatre is my weakest case (section 15). No category goes above ten |
| 3 | **14 types renamed** (2.1), so that each says the word people use | "Electronic", "Flying and climbing", "Other celebrations" and "Mixers" are words of a catalogue, not of a person |
| 4 | **The label on a card is the type, not the category:** "Trek", "Garba night", "DJ night". The category only where an event has no type | "Festival" on a flea market is wrong, and "Outdoors" says less than "Trek" |
| 5 | **Fairs and markets get a second home in Exhibitions** | In India an "exhibition" is often stalls with sarees and gifts. People who look there for shopping should find it |
| 6 | **Workshops get three levels of their own,** not the four for treks | "Needs fitness" says nothing about pottery |
| 7 | **Every type has a slug that could stand in the path** | The plan contradicts itself: "Garba in Mumbai" shall be on Google all year, but everything after a `?` is kept off Google (its section 9). `/explore/mumbai/garba` solves it |
| 8 | **The PM's example "Sat 3 Jan" is a Sunday in 2027.** All examples here have the right weekday | A wrong weekday in a test is copied into a product |

## 1. The 13 categories
| Code | Chip | One | Many, and the heading | The sentence under the heading | The sentence without events |
|---|---|---|---|---|---|
| `music` | Music | Concert | Music | Songs you know by heart, and bands you can say you saw first. | The stage is quiet. The next concert shows here as soon as it goes on sale. |
| `nightlife` | Nightlife | Night out | Parties and nightlife | Floors to dance on, quizzes to win, and people you have not met yet. | An early night, then. The next party shows here as soon as it goes on sale. |
| `comedy` | Comedy | Comedy show | Comedy | Solo shows, open mics and improv, for a week that could use a laugh. | No jokes to announce. The next show is listed here as soon as it goes on sale. |
| `theatre` | Theatre | Theatre show | Theatre | Plays, musicals, magic and folk theatre, live, with no pause button. | The curtain is down between two plays. The next one shows here as soon as it goes on sale. |
| `dance` | Dance | Dance show | Dance | Sit back for Kathak, or get up for salsa. | The floor is free. The next show or dance night is listed here as soon as it goes on sale. |
| `festival` | Festivals | Festival | Festivals | Garba, Holi, music, food and markets: the days worth planning a month around. | We are between two festivals. The next one shows here as soon as it goes on sale. |
| `sports` | Sports | Sports event | Sports | Shout from the stands, or pin on a number and play. | No match and no run at the moment. The next one shows here as soon as it goes on sale. |
| `outdoors` | Outdoors | Outdoor activity | Outdoor activities | Treks, camps, rafting and walks: turn up at the meeting point, come back with a story. | Nobody is setting out just now. The next trek or walk shows here as soon as it goes on sale. |
| `workshop` | Workshops | Workshop | Workshops | Go in curious, come out able to do something. | No class has a date right now. The next one shows here as soon as it goes on sale. |
| `food` | Food | Food event | Food and drinks | Long tables, small tastings and feasts, cooked for one date and not for every day. | The table is not set yet. The next one shows here as soon as it goes on sale. |
| `talk` | Talks | Talk | Talks and poetry | Poets, authors and people who know their subject, in the same room as you. | The microphone is off. The next talk or poetry evening shows here as soon as it goes on sale. |
| `exhibition` | Exhibitions | Exhibition | Exhibitions | Art, light and big ideas, to walk through at your own pace. | The walls are bare at the moment. The next exhibition shows here as soon as it goes on sale. |
| `other` | never a chip | Event | Other events | Good things that fit no box. | Everything we have right now fits a category. |

**Without events** the page still opens, from old links and from Google. Title: "Nothing under {chip} in {city} right now", without a city "Nothing under {chip} right now". Then the last column. Buttons: "See everything in {city}", then "{chip} in every city". Without a city only "See everything".

**The doubts, answered**
- **Nightlife: keep it on the chip.** District says "Nightlife", HighApe and AllEvents say "Parties" (seen). In Kochi or Pune it may sound like alcohol only (I infer), so the heading leads with "Parties". The alternative is the chip "Parties".
- **Outdoors: clear on a chip with its picture, unclear as a heading,** where it could mean a concert in the open air. So the heading is "Outdoor activities", the owner's own words. District and AllEvents write "Adventure" (seen). That frightens people away from a bird walk, so it is only a word for the search.
- **Talks: dull, and too narrow.** "Talks and poetry" gives mushairas and kavi sammelans a home that nobody has to guess.
- **Exhibitions** need the second home of section 0. Under the sentence of the page: "Looking for stalls and shopping? See Fairs and markets."
- **Food and drinks:** District and AllEvents write "Drinks" (seen). "Food and drink" is British.

**The sentences that decide a doubtful case,** in the form and in the help: "**Music or Nightlife?** If people come for the act, it is Music. If they come for the night, it is Nightlife." · "**Festival or Food?** If people would come without the meal, it is a festival." · "**Exhibition or Fair?** If people come to look, it is an exhibition. If they come to shop, it is a fair." · "**Match or Tournament?** If they watch, it is a match. If they play, it is a tournament."

## 2. The 62 types
The slug is also the code in `packages/shared`. "One" is the label on a card, at most 24 characters. "Many" stands in the form, on chips and in headings. The words in the last column are only searched, never shown: capitals, spaces and hyphens do not count, so "stand up" finds "stand-up".

| Category | Slug | One | Many | Words that find it |
|---|---|---|---|---|
| `music` | `film-and-pop` | Film and pop concert | Bollywood, film and pop | bollywood, kollywood, tollywood, mollywood, film songs, playback, old songs, retro, orchestra, ganamela, tribute, live band, punjabi |
| `music` | `indie-and-rock` | Indie or rock gig | Indie and rock | gig, band, metal, alternative, fusion, acoustic, singer songwriter |
| `music` | `hip-hop` | Hip-hop show | Hip-hop | rap, rapper, desi hip hop, cypher, beatbox |
| `music` | `electronic` | EDM or techno night | EDM and techno | electronic, house, trance, psytrance, bass, rave, dj set |
| `music` | `indian-classical` | Classical concert | Indian classical | hindustani, carnatic, kutcheri, kacheri, raag, raga, baithak, mehfil, khayal, dhrupad, sitar, tabla, veena, natya sangeet, bhavgeet, sugam sangeet, rabindra sangeet, sangeet |
| `music` | `ghazal-and-sufi` | Ghazal or Sufi evening | Ghazal, Sufi and qawwali | gazal, qawali, kawwali, mehfil, sham e ghazal |
| `music` | `folk-music` | Folk concert | Folk music | lokgeet, lok sangeet, baul, bihu, manganiyar, nadan pattu, koli geet, powada, pahadi, tappa |
| `music` | `jazz-and-blues` | Jazz or blues night | Jazz and blues | soul, funk, swing, big band |
| `music` | `devotional` | Devotional evening | Bhajan and devotional | bhajan, bhajan clubbing, bhajan jamming, kirtan, keertan, jagran, jagrata, mata ki chowki, satsang, abhang, shabad, gospel, worship night, katha, pravachan |
| `music` | `jams-and-karaoke` **new** | Jam night | Jams and karaoke | jam session, jamming, sing along, karaoke, antakshari, drum circle, open mic, music open mic |
| `nightlife` | `club-nights` | DJ night | DJ and club nights | dj, club, party, bollywood night, ladies night, retro night, after party |
| `nightlife` | `themed-parties` | Themed party | Themed parties | pool party, boat party, silent disco, halloween, 90s party, fake shaadi, fake wedding, fake sangeet, sangeet |
| `nightlife` | `quiz-and-game-nights` | Quiz or game night | Quiz and game nights | trivia, pub quiz, tambola, housie, bingo, board games, mafia |
| `nightlife` | `social-mixers` | Social mixer | Social mixers | singles, speed dating, blind date, meet new people, strangers meet |
| `comedy` | `stand-up` | Stand-up show | Stand-up | standup, comedian, solo, trial show, crowd work, hasya |
| `comedy` | `comedy-open-mics` | Comedy open mic | Comedy open mics | open mic, openmic, new jokes, line up show |
| `comedy` | `improv-and-sketch` | Improv or sketch show | Improv and sketch | roast, improvisation, musical improv |
| `theatre` | `plays` | Play | Plays | natak, nataka, natakam, nadakam, nadagam, natok, drama, ekankika, one act, monologue |
| `theatre` | `musicals` | Musical | Musicals | broadway, opera, sangeet natak |
| `theatre` | `childrens-theatre` | Children's play | Children's theatre | bal natya, balnatya, kids play, story time |
| `theatre` | `magic-and-circus` | Magic or circus show | Magic, circus and puppets | jadoo, jaadu, magician, mentalist, illusion, kathputli, puppet, acrobat |
| `theatre` | `folk-theatre` **new** | Folk theatre show | Folk theatre | yakshagana, jatra, tamasha, nautanki, bhavai, koothu, therukoothu, ramlila, ram leela, dashavatar |
| `dance` | `classical-and-folk-dance` | Classical or folk dance | Classical and folk dance | bharatanatyam, kathak, odissi, kuchipudi, mohiniyattam, kathakali, manipuri, arangetram, lavani, ghoomar, bhangra, chhau |
| `dance` | `contemporary-dance` | Dance show | Contemporary and Bollywood dance | contemporary, modern dance, ballet, hip hop dance, dance battle, dance competition |
| `dance` | `social-dance` | Social dance night | Salsa and social dance | salsa, bachata, kizomba, zouk, tango, swing, latin night |
| `festival` | `garba` | Garba night | Garba and dandiya | raas, ras garba, dandiya raas, disco dandiya, navratri, navaratri, garba pass |
| `festival` | `holi` | Holi party | Holi | rang, rang panchami, dhulivandan, colours, rain dance, phoolon ki holi |
| `festival` | `new-year` | New Year party | New Year's Eve | nye, 31st night, 31st party, thirty first, countdown |
| `festival` | `christmas` | Christmas event | Christmas | xmas, carols, christmas market, santa |
| `festival` | `celebrations` | Celebration | Diwali, Onam and more | deepavali, onam, durga puja, pujo, ganeshotsav, ganpati, dahi handi, janmashtami, lohri, pongal, vishu, bihu, baisakhi, ugadi, gudi padwa, eid, valentine |
| `festival` | `music-festivals` | Music festival | Music festivals | music fest, college fest |
| `festival` | `food-festivals` | Food festival | Food festivals | food fest, street food, food truck, mango festival, beer fest, wine fest |
| `festival` | `fairs-and-markets` | Fair or market | Fairs and markets | mela, flea market, flea, bazaar, haat, numaish, exhibition cum sale, handloom, craft fair, carnival, pop up shop, thrift, jatra |
| `festival` | `fan-events` | Fan event | Comics, anime and fan events | comic con, cosplay, anime, manga, k-pop, fan meet, gaming con |
| `festival` | `art-and-book-festivals` | Art or book festival | Art and book festivals | literature festival, lit fest, book fair, pustak mela, boi mela, sahitya sammelan, film festival, theatre festival |
| `sports` | `matches` | Match | Matches | cricket, football, kabaddi, hockey, tennis, kushti, dangal, wrestling, boxing, mma, league, final |
| `sports` | `match-screenings` | Match screening | Match screenings | live screening, big screen, fan park, world cup |
| `sports` | `runs-and-rides` | Run or cycle ride | Runs and cycle rides | marathon, half marathon, 5k, 10k, run club, walkathon, cyclothon, cycling, triathlon |
| `sports` | `tournaments` | Tournament | Tournaments to play in | box cricket, turf, pickleball, badminton, chess, carrom, esports, gaming, bgmi |
| `outdoors` | `treks` | Trek | Treks and hikes | trekking, hike, hiking, fort trek, killa, monsoon trek, night trek, sunrise trek |
| `outdoors` | `camping` | Camp | Camping and stargazing | tent, lake camping, star party, meteor shower, astronomy, fireflies, kajwa |
| `outdoors` | `water-sports` | Water sports outing | Water sports | rafting, kayaking, surfing, scuba, snorkelling, paddling, sailing |
| `outdoors` | `adventure-sports` | Adventure outing | Adventure sports | adventure, paragliding, parasailing, bungee, skydiving, hot air balloon, zipline, climbing, rappelling, caving |
| `outdoors` | `nature-walks` | Nature walk | Nature walks | bird watching, birding, butterfly, forest walk, nature trail, tide pool, tree walk |
| `outdoors` | `walks-and-day-trips` | Walk or day trip | Heritage walks and day trips | heritage walk, city walk, food walk, photo walk, one day trip, picnic, farm visit, agri tourism, hurda party, strawberry picking |
| `workshop` | `art-and-craft` | Art or craft workshop | Art and craft | pottery, painting, resin, candle making, block printing, paint and sip, rangoli, mehendi, crochet, warli, madhubani, calligraphy, diy |
| `workshop` | `cooking` | Cooking class | Cooking and baking | baking, cake, chocolate, barista, sushi, pasta |
| `workshop` | `photo-film-and-writing` | Photo, film or writing | Photography, film and writing | photography class, filmmaking, acting, screenwriting, creative writing, content creation |
| `workshop` | `music-and-dance-classes` | Music or dance class | Music and dance classes | garba workshop, garba class, salsa class, singing class, guitar, tabla class, choreography |
| `workshop` | `yoga-and-wellness` | Yoga or wellness class | Yoga and wellness | meditation, dhyan, pranayam, breathwork, sound bath, sound healing, ice bath, zumba, fitness, retreat |
| `workshop` | `business-and-tech` | Business or tech class | Business and technology | startup, coding, ai, marketing, public speaking, finance, career, hackathon |
| `workshop` | `childrens-camps` **new** | Children's camp | Children's camps | summer camp, holiday camp, diwali camp, shibir, hobby class, kids camp |
| `food` | `supper-clubs` | Supper club | Supper clubs and chef's tables | chef table, pop up dinner, home chef, tasting menu |
| `food` | `tastings` | Tasting | Tastings | wine tasting, whisky, gin, craft beer, coffee, cupping, tea, cheese |
| `food` | `feasts` | Feast or brunch | Feasts and brunches | onam sadhya, sadya, thali, iftar, sehri, daawat, dawat, high tea, buffet, christmas lunch |
| `talk` | `lectures` | Talk | Talks and lectures | lecture, vyakhyan, panel, debate, book launch, author talk, reading |
| `talk` | `poetry-and-storytelling` | Poetry or story evening | Poetry and storytelling | kavi sammelan, hasya kavi sammelan, mushaira, shayari, kavita, spoken word, dastangoi, qissa, open mic, poetry open mic |
| `talk` | `conferences` | Conference | Conferences | summit, conclave, seminar, symposium, convention |
| `talk` | `meetups` | Meetup | Meetups | community, book club, founders meet, networking, language exchange |
| `exhibition` | `art-and-photography` | Art exhibition | Art and photography | gallery, painting exhibition, photo exhibition, sculpture |
| `exhibition` | `immersive-shows` | Immersive show | Immersive shows | 360, projection, light show, digital art, planetarium, virtual reality |
| `exhibition` | `trade-fairs` | Expo | Expos and trade fairs | trade show, auto expo, property expo, job fair, education fair |

**Second homes:** the PM's six, and Fairs and markets (also Exhibitions).

### 2.1 Words nobody would say, and what I put there
The PM's name, then mine.
- **Too narrow for India:** Bollywood and pop → *Bollywood, film and pop* (film music in Kochi and Chennai is not Bollywood). Folk and regional → *Folk music* (a Malayalam concert in Kochi is not "regional", and the language is a filter already). Other celebrations → *Diwali, Onam and more* (Onam in Kochi is not "other"). Bhajan and kirtan → *Bhajan and devotional* (gospel and shabad belong here too).
- **Words of a catalogue:** Electronic → *EDM and techno* (HighApe tags "EDM" and "DJ Night", seen). Club nights → *DJ and club nights*. Flying and climbing → *Adventure sports*. Modern dance and ballet → *Contemporary and Bollywood dance* (ballet evenings are rare here, I infer). City walks and day trips → *Heritage walks and day trips* (the usual word in Pune and Mumbai, search).
- **Words that mean something else here:** Mixers → *Social mixers* (a mixer grinds chutney, and District says "Social Mixers", seen). Supper clubs and pop-ups → *Supper clubs and chef's tables* (a pop-up also sells clothes). Runs and rides → *Runs and cycle rides* (a ride is also a motorbike tour).
- **Hidden or taken:** Readings and poetry → *Poetry and storytelling* (it hid the mushaira, and readings go to Talks and lectures). Comic cons and fan events → *Comics, anime and fan events* ("Comic Con India" is one organizer's series, search).
- **Smaller:** Magic takes in the circus, Indian classical dance takes in folk dance, Social dance nights say "Salsa", Tournaments to join say "to play in", Feasts stand before brunches. Karaoke moved to the jams, so "Karaoke and quizzes" is now *Quiz and game nights*.

### 2.2 Pairs people would mix up
| Pair | What the form shows under the two |
|---|---|
| DJ and club nights / EDM and techno | People come for the night. / People come for the artist. |
| Stand-up / Comedy open mics | Known comedians, ready material. / New jokes, many names. |
| "open mic" alone | Offers three: Comedy open mics, Poetry and storytelling, Jams and karaoke |
| Social mixers / Meetups | To meet people. / To talk about one subject. |
| Food festivals / Feasts and brunches | Walk from stall to stall. / Sit down and be served. |
| Music festivals / Diwali, Onam and more | The music is the reason. / The day in the calendar is the reason. |
| Fairs and markets / Expos and trade fairs | Anybody can shop. / Companies show what they make. |
| Garba and dandiya / Music and dance classes, for "garba workshop" | The night itself. / Learning the steps before it. |
| Camping / Children's camps, for "camp" | A night in a tent. / Days with a programme, for children. |
| "jatra" | Offers two: Folk theatre (Bengal, Odisha), Fairs and markets (Maharashtra) |
| "sangeet" | Offers two: Indian classical, Themed parties (the fake wedding kind) |

**Missing for India, and left out for now:** college fests (they ask for a college card), fashion shows, film screenings with a talk, spiritual retreats of several days. The words lead to the nearest type or to "Something else". Three organizers bring a type, as the PM says.

## 3. The addresses
**Rules.** Small letters, digits and hyphens. English, except where the Indian word is the only one (`garba`, `holi`). No year, no "events", no "tickets", no `&`. **The slugs of all categories, types, periods and cities are in one closed list, and a test refuses the same word twice.** So a word after `/explore/` can mean only one thing.

- **Categories:** the slug is the code: `music`, `nightlife`, `comedy`, `theatre`, `dance`, `sports`, `outdoors`, `food`. Four are plural, because a page is a list: `festivals`, `workshops`, `talks`, `exhibitions`. `other` has none: `/explore?category=other` keeps opening, and is not on Google.
- **Types:** the slugs of section 2. The ten below Festivals stand in the path from the start (`/explore/mumbai/garba`), since the PM wants them on Google all year. The others stay `?type=stand-up` until somebody looks for them there. `/explore/pune/treks` is the likely next one.
- **Never a city, category or type:** `how`, `picks`, `free`, `new`, `today`, `tomorrow`, `this-weekend`, `next-7-days`, `map`, `near-me`, `all`, `online`.
- **Cities:** the official name, and the old one leads on: `bengaluru` (bangalore), `kochi` (cochin), `thiruvananthapuram` (trivandrum), `mysuru` (mysore), `visakhapatnam` (vizag), `delhi-ncr` (delhi, gurugram, noida), `mumbai` (thane, navi-mumbai), `goa`. On the page: Delhi NCR, without the hyphen.
- **Periods:** `today`, `tomorrow`, `this-weekend` (today `when=weekend`), `next-7-days` (today `when=week`), and `free` (today `price=free`). The old addresses lead on. "New this week" is `?sort=new`.

**The doubtful ones, argued**
- `garba`, not `navratri`: there is more than one Navratri in a year (search), and garba is danced at other times too.
- `new-year`, not `nye` or `new-years-eve`: it covers the 31st and the 1st, without an apostrophe that gets lost.
- `film-and-pop`, not `bollywood`: a Tamil film concert must not live under `bollywood` for ever.
- `electronic`, not `edm`, and `devotional`, not `bhajan`: fashion changes the word on the page, and the address has to outlive it.
- `lectures`, because `talks` is the category. `talks`, not `talks-and-poetry`: a heading may change, an address may not.
- `celebrations`, not `diwali`: when Diwali has three organizers it becomes a type of its own, and nothing moves.
- `walks-and-day-trips`, not `heritage-walks`: a farm visit is not heritage.
- `next-7-days`, not `this-week`: on a Saturday nobody knows which week "this" is.
- `outdoors`, not `adventure` or `outdoor-activities`: the PM reserves it already, and it fits the chip.

## 4. The pages
### 4.1 Titles, headings and the text under them
Search title: at most 60 characters. If a long name goes over, leave out ": dates and tickets". `{n events}` follows 4.2.

| Page | Title for search engines | Heading | Under it |
|---|---|---|---|
| Everywhere | What's on across India: events and tickets \| Kataar | What's on | {n events} in {m cities}, soonest first. |
| City | What's on in {city}: events and tickets \| Kataar | What's on in {city} | see 4.2 |
| Category | {many}: dates and tickets \| Kataar | {many} | the sentence of section 1 |
| Category in a city | {many} in {city}: dates and tickets \| Kataar | {many} in {city} | the sentence of section 1 |
| Festival type in a city | {many} in {city}: dates and tickets \| Kataar | {many} in {city} | {n events}, soonest first. |
| Festivals, by month (R2) | Festivals in India by month \| Kataar | Festivals | Which one, when and where, month by month. So the train is booked before it is full. |
| Outdoors (R2) | Treks, camps and walks near {city} \| Kataar | Outdoor activities near {city} | the sentence of section 1. Then: "Each card says how hard it is. Please believe it." |
| Free | Free events in {city} \| Kataar | Free in {city} | Costs nothing. You still need a ticket, so the organizer knows you are coming. |
| This weekend | This weekend in {city}: what's on \| Kataar | This weekend in {city} | Saturday {day} and Sunday {day} {month}. On a Sunday: Sunday {day} {month}, what is left of the weekend. |
| Today, Tomorrow | Today in {city}: what's on \| Kataar | Today in {city} | {Weekday} {day} {month}. |

**Text for search results** (at most 155 characters): "{Many} in {city}, soonest first. See dates, prices and what is left, and book on Kataar." For a city: "Concerts, comedy, workshops, treks and more in {city}. See dates, prices and what is left, and book on Kataar." It names only categories that have events there.

**At the foot of every list:** "Every event here sells its tickets on Kataar. So the price is the real one, and "Few left" is a count and not a push." Link: "How we order events".

### 4.2 One, five and many
| Events | Under the heading of a city | Count above a list | Then |
|---|---|---|---|
| 1 | One event in {city} right now. New ones show here as soon as they go on sale. | 1 event | "Elsewhere in India" |
| 2 to 7 | {n} events in {city}, soonest first. More from other cities below. | {n} events | "Elsewhere in India" |
| 8 and more | {n} events in {city}, soonest first. | {n} events | Shelves |

Rules: always "event", never "show" or "listing". Indian commas: 1,240 and 1,00,000. Never "only", "hundreds of", "over 50" or "coming soon". A series counts as **one**, because it is one card. While it loads the count says "Looking", as today.

### 4.3 Shelf titles
As planned on 2026-12-24. What is built, with more shelves: D29 in `docs/decisions/phase-5.5.md` and the table in `docs/product-flows.md` 2.3.

| Shelf | Title | Small text beside it | Link at the end |
|---|---|---|---|
| Period | This weekend | Sat 2 and Sun 3 Jan | See all {n} |
| Running now | On now | Already running, still time to go | See all {n} |
| New | New this week | Went on sale in the last 7 days | See all {n} |
| Free | Free | You still need a ticket | See all {n} |
| Category, from 500 events | {many} | none | See all {n} |
| Other cities | Elsewhere in India | Worth a train ride | See every city |
| By hand (R2) | Picked by Kataar | Chosen by a person. Nobody paid for it. | See the list |
| Everything | Everything, by date | {n events} | none |

### 4.4 Nothing there, or nothing any more
| Case | Title | Sentence | Buttons |
|---|---|---|---|
| City without events | Nothing on in {city} right now | No event in {city} is on sale on Kataar. The nearest city with something on is {nearest}, with {n events}. | See {nearest} · See every city |
| No event anywhere | Nothing on sale right now | An empty stage. New events show up here as organizers add them. | none (as today) |
| Weekend, or today | Nothing this weekend in {city} / A quiet {weekday} in {city} | The next one is {event}, on {date}. | See everything in {city} |
| Nothing free | Nothing free in {city} right now | The lowest price at the moment is {price}. | See lowest price first |
| Season over, festival type | {many} in {city}: that was it for {year} | {n} nights were on Kataar this season, the last one on {date}. The next ones show here as soon as organizers put them on sale. | See all festivals · See what else is on in {city} |
| City we do not know | We do not know "{word}" yet | It may be spelled another way, or no event there is on Kataar. | See every city |

- **We never write when the next Navratri or Onam is,** unless a person typed the date. Calendar sites disagree by a week (search).
- "Nights" for garba, "events" for every other type. A city without events does not call for organizers yet: section 16, question 6.

## 5. The card and its dates
### 5.1 The date
| Case | On the card | Rule |
|---|---|---|
| One date | Sat 2 Jan, 7:30 pm | Weekday, day, month, time. **No comma after the weekday** |
| Ends after midnight | Thu 31 Dec, 9:00 pm | Still one date when it ends before 6:00 am the next day |
| Starts between 12:00 am and 4:59 am | Fri 1 Jan, 12:30 am | The real date. The event page adds "(the night from Thu 31 Dec to Fri 1 Jan)" |
| Several days, same month | Sat 2 to Sun 3 Jan | The month once |
| Several days, two months | Fri 29 Jan to Sun 7 Feb | The word "to", never a dash |
| Running already | Until Sun 14 Feb | From the moment it has started. Also on the last day |
| Series, one time each day | Sat 2 Jan and 11 more dates. With one: and 1 more date | The time is on the event page |
| Series, all left are on one day | Sat 2 Jan, 11:00 am and 2 more times | |
| Series with one date left | Sat 20 Mar, 6:00 am | As one date |
| More than 11 months ahead, or past | Sat 15 Jan 2028 | The year only in these two cases |

### 5.2 Under the name of the place: price and state
**One state on a card, the first that is true:**

| # | State | Text | Beside the price? |
|---|---|---|---|
| 1 | No places left | Sold out | No, in its place. Poster in grey |
| 2 | Organizer closed sales | Sales closed | No, in its place. Poster in grey |
| 3 | Opens later | Opens Sat 2 Jan, 12 noon | Yes |
| 4 | Between two batches | Next tickets Fri 8 Jan, 10:00 am | Yes, with the price of the next batch |
| 5 | At most a tenth left | Few left | Yes, amber |
| 6 | None of these | nothing | |

**The price:** all tickets cost the same "₹900" · several prices "From ₹900" · all free "Free" · some free, some not "Free, or from ₹500".

### 5.3 Rules for a developer
1. **Day and time are those of the venue.** Never those of the phone.
2. Three letters for weekday and month: Mon, Sep. 12-hour clock, always with minutes: 7:00 pm. Small "am" and "pm", no full stops.
3. **12:00 pm is written "12 noon".** 12:00 am stays "12:00 am", with the night named on the event page.
4. **No "today" or "tomorrow" on a card.** A card is kept, shared and photographed, and the word is wrong the next day. Headings may say it.
5. "And 11 more dates" counts the **other coming days with places left**, not dates that are over, cancelled or sold out. None left: no "and".
6. The date shown in a series is the first with places **that fits the filter**. With "This weekend" set it is this weekend's.
7. All dates of a series sold out: first date, "and 11 more dates", then "Sold out". Here all coming dates count.
8. "Few left" is about the date shown, never the whole series.
9. "From" is the price of a ticket that can be bought now or, before the opening, first. Prices are what the buyer pays: nothing is added.
10. Money: ₹1,500 and ₹1,00,000. No space after ₹, no ".00".
11. Never "Hurry", "Selling fast", "Last chance", an exclamation mark or a countdown on a card.
12. Opening hours are the organizer's text, so a card never says "Open now".
13. For screen readers the full words: "Saturday 2 January, 7:30 pm, and 11 more dates".

**Two changes to today's code:** `formatDay` writes "Sat, 2 Jan" while the product flows say "Sat 10 Jan". I choose the one without a comma, for the whole product. And `formatFrom` says "Free" as soon as one ticket is free, also when the others cost money.

**Opening hours** (*drop in*). Pattern: "Tue to Sun, 11:00 am to 7:00 pm. Closed on Mondays." Last entry: "Last entry 6:00 pm." On the event page: "Open", then the text, and "One ticket, any one day you like." On the ticket: "Good for one visit, any day until Sun 14 Feb."

## 6. "Take part" words
| Fact | Label | Example | Without it |
|---|---|---|---|
| Venue | Meet at | Swargate bus stand, gate 2 | needed |
| Start | Be there at | 5:30 am. We leave on time. | needed |
| End | Back by | About 6:00 pm, at the meeting point | needed |
| Level | How hard | Needs fitness | needed for Outdoors |
| Included | Included · Not included | Bus from Pune, breakfast, a guide, first aid · Lunch, entry to the fort | left out |
| To bring | Bring | 2 litres of water, shoes with grip, a rain jacket | left out |
| Weather | If the weather is bad | see below | needed for Outdoors |
| Age | Youngest age | 12 years. Under 18 with a parent. | All ages |

For *watch* and *drop in* the first label is "Venue", and the start "Starts at", with "Doors open".

**The four levels, for outings.** The word on the card, the sentence on the event page and in the form:

| Word | Sentence |
|---|---|
| For everyone | Flat and short, up to 2 hours with rests: if you can stroll through a market for an evening, you can do this. |
| Easy | Up to 4 hours on your feet, partly uphill: you should manage 10 floors of stairs with one short rest. |
| Needs fitness | More than 4 hours, with long steep climbs and no quick way out: come only if you exercise every week and can climb 25 floors without feeling ill. |
| Needs experience | You handle steep rock, ropes or deep water yourself, where a mistake can injure or kill: come only if you have done this before. |

- Below the two higher ones: "Trouble with heart, lungs or knees, or pregnant? Ask your doctor and the organizer before you book."
- For the organizer: "In doubt, choose the harder one. Nobody should find out halfway up that it is too much."
- A tandem flight or a raft with a guide is judged by the effort of the guest, so it can be Easy.
- **The numbers are my judgement.** One trek operator calls 4 to 5 hours a day "easy" (seen). Ours is stricter on purpose, because beginners read it. A trek leader has to check this table before it goes live.

**Three levels for workshops,** label "Who it is for": **Beginners welcome** (You need nothing but time.) · **Some practice** (You have done it a few times and know the basics.) · **Advanced** (You do this regularly, and nobody explains the basics.)

**Bad weather, one of three** (what the organizer picks, then what the buyer reads)
- It goes ahead: "Goes ahead in rain. Dress for it."
- It may move: "May move to another date if the weather is dangerous. You hear from the organizer by email."
- It may be called off: "May be called off if the weather is dangerous. Then whoever has paid gets all their money back." (Not "you get": some outings are free.)

## 7. The organizer's form
Tone: we ask one thing at a time and say why. Labels are questions only where a word is not enough.

### 7.1 "What is it?"
| Part | Text |
|---|---|
| Label | What is it? |
| In the empty field | Type a word: dandiya, trek |
| Help | This decides where buyers find it, and what we ask you next. |
| Suggestion | {many}, and small: in {category} |
| No suggestion | Nothing fits "{word}". Try another word, or choose "Something else". |
| Last choice | Something else |
| Its field | What would you call it? Help: Buyers do not see this word. We read all of them every month and make new types from them. Your event is on Explore, but under no category. |
| Errors | Choose what it is, so buyers can find it. / "Something else" without a word: Tell us in a word or two what it is. |
| Changing it on sale | Buyers find it under {new} within a minute. Tickets and prices stay as they are. |

### 7.2 "When?"
| Answer | Help under it |
|---|---|
| **One date** | It happens once: a concert, a play, a match. |
| **Several days, one ticket** | A festival weekend, an exhibition that runs for weeks, a course on four Sundays. |
| **Several dates, a ticket for each** (R2) | People pick their date: a trek every Saturday, a play with eight shows, ten garba nights. |

| Field | Label | Help | Error |
|---|---|---|---|
| none chosen | When? | | Choose one of the three. |
| Start day | Date, or First day | In the venue's local time. | Choose a date. |
| Start | Start time | | Choose a start time. / That time has passed. Choose a later one. |
| End | Ends at | We filled in 3 hours. Change it if that is wrong: buyers plan their way home by it. | It ends before it starts. Check the time. |
| Last day | Last day | It stays on Explore until this day is over. | Choose the last day. / The last day has to come after the first. |
| Hours | Opening hours | For example: Tue to Sun, 11:00 am to 7:00 pm. Closed on Mondays. | Tell people when it is open. |
| Doors | Doors open | Optional. When people may come in. | Doors have to open before the start. / Doors can open 12 hours before the start at most. |

### 7.3 A series of dates (R2)
| Part | Text |
|---|---|
| Weekdays | On which days? |
| From, until | First date · Last date |
| Several a day | Start times. Button: Add another time |
| Preview | 12 dates: every Saturday, 6:00 am, from 2 January to 20 March. |
| Single dates | Buttons: Take it out · Add one more date. Then: "Sat 23 Jan is taken out", with Undo |
| What is copied | You type everything once. Each date has its own places and its own sales. |
| Single nights and a pass | Selling a season pass as well? Add it as one more event in this series. It has its own number of places. |
| Errors | Choose at least one day of the week. / A series needs at least 2 dates. For one, choose "One date" above. / That is {n} dates. A series holds 60. Choose an earlier last date, and add more later. / Two dates start at the same time: {date}. Take one out. |
| A later change | Change only {date}, or all {n} coming dates? Buttons: Only this date · All coming dates |
| On sale | Put {n} dates on sale? Buyers can choose any of them at once. Dates, venue and prices can no longer be changed. Buttons: Put {n} dates on sale · Not yet |
| Cancel one (R2.3) | Cancel {date}? {n} people get an email now and all their money back. The other dates stay on sale. This cannot be undone. Buttons: Cancel this date · Keep it |

### 7.4 The new fields
| Field | Label | Help | Error |
|---|---|---|---|
| Meeting point | Where do you meet? | Say it so that a stranger finds it at 5 in the morning. | Say where people should meet. |
| Address | Address | With it people find the way, and Google can show your event. | none |
| Poster | Poster | JPEG, PNG or WebP, up to 10 MB. Upright, 4 to 5, looks best. Without one we draw a poster for you. | This file is not a picture we can use. Send a JPEG, PNG or WebP. / This file is larger than 10 MB. |
| About | About | What happens, who it is for, what makes it yours. From 100 characters it can stand on a shelf. | Use at most 2,000 characters. |
| Age | Youngest age | Empty means all ages. | Use a number from 1 to 99. |
| Language | In which language? | More than one is fine. For music without words, leave it empty. | none |
| Place | Indoors, outdoors or both? | none | none |
| Children | Is it for children? | Made for them, not only allowed. | none |
| Performers | Who is on stage? | One name in each field, spelled as fans would search for it. | Two fields say the same name. |
| Level | How hard is it? | The sentence of section 6 under each choice. | Choose how hard it is. People's safety depends on it. |
| Included | What is included? | Separate with commas: bus, breakfast, guide. | none |
| Bring | What should people bring? | Separate with commas: water, shoes with grip, ID card. | none |
| Weather | What if the weather is bad? | People ask this first. Answer it once here. | Choose one of the three. |

### 7.5 "Show it on Explore?"
| State | Text |
|---|---|
| Label and help | **Show it on Explore?** On Explore people find it who do not know you yet. |
| Off | Only people with your link can see it. Good for private evenings and presales. |
| On, store not checked | You can sell by your link right away. It shows on Explore once we have checked your store, within a working day. |
| On, store checked | It shows on Explore as soon as it is on sale. |
| Turned off on sale | Off Explore within a minute. Your link and all tickets keep working. |

"Put on sale" for a store we have not checked, body of the question: "Everyone with your link can see it and buy at once. The date, venue and prices can no longer be changed. It is on Explore once we have checked your store."

## 8. The listing check
Title: "**{n} of {total} done**". Under it: "Nothing here stops you from selling. Each point brings more people." All done: "All {total} done. Nothing left that we could ask for."

| # | Point | While it is missing | Done |
|---|---|---|---|
| 1 | What it is | Say what it is, and people find it under the right category. | {many} |
| 2 | Poster | Add a poster, and this event can stand on shelves such as "This weekend". | Your poster |
| 3 | About | Write at least 100 characters about it, and it can stand on shelves. Now: {n}. | {n} characters |
| 4 | Address | Add the address, and it can stand on shelves and on Google. | {address} |
| 5 | End | We guessed that it ends at {time}. Is that right? Button: Yes, that is right | Ends {time} |
| 6 | Youngest age | Say from which age, and nobody is turned away at the gate. If all may come: All ages | From {n} years, or All ages |
| 7 | Language | **R1:** Say in which language it is, and nobody buys the wrong evening. **R2 also:** People who filter by language find it. | {languages} |

- **For the developer:** the end is always filled in, so "done" has to mean "confirmed or changed". Else this point is a present and no check.
- **Outings are not asked for a language,** so their total is 6. Nobody should stare at "6 of 7" for ever.

**Where it stands, and why.** On the event's page, three sentences at most: where, where not, what to do.

| Case | Sentence |
|---|---|
| On Explore | On Explore since {date}. You find it under {category} and {city}. |
| On shelves | On the shelves "This weekend" and "Free". |
| Not checked yet | Not on Explore yet. We are checking your store, and you hear from us by {day}. Your link works. |
| Switched off, or taken off by us | Not on Explore, because you chose so. Turn it on / Not on Explore, because {reason}. What you can do |
| Draft, or over | Not on Explore, because it is a draft. / Not on Explore any more, because it is over. |
| Not on a shelf: something missing | Not on "This weekend", because it has no {poster / address / description}. Add it |
| Sold out | Not on "This weekend", because it is sold out. It still stands in the full list. |
| Two others of yours | Not on "This weekend", because two of your events are there already: {event} and {event}. |
| Shelf full | Not on "This weekend", because {n} events that start earlier fill it. |
| No such shelf | "This weekend" shows from 4 events. {city} has {n} at the moment. |
| Does not fit | Not on "This weekend", because it is on {date}. (Only for the next shelf it could reach, not for every shelf.) |

## 9. How we order events (`/explore/how`)
> # How we order events
> Soonest first. That is the rule for every list on Kataar. The rest of this page is the small print, in normal size.
> ## In a list
> - The event that starts first stands first.
> - What is running already, such as an exhibition, comes after today's events. Otherwise it would sit on top for weeks.
> - Something with many dates is one card. It shows the next date that still has places.
> - Sold out events stay where they are, in grey. Places do come back.
> - You can also sort by lowest price or by newly added.
> - A search shows events that have every word you typed. Then it is soonest first again.
> ## On a shelf
> (As planned. The rules of today stand on the page itself and in D29 of `docs/decisions/phase-5.5.md`.)
>
> "This weekend", "New this week" and "Free" have room for a few events only. Four things decide, the most important first:
> 1. It fits the shelf: the days, the city, the price.
> 2. It has places left.
> 3. It has a poster, a description and an address, so that you know what you are going to.
> 4. No organizer gets more than two places on one shelf. After that, soonest first.
>
> A shelf with fewer than four events is not shown.
> ## What does not count
> - **Money.** Nobody can pay to stand higher, on a shelf or on Explore at all. If that ever changes, it will be written on the card, and here first.
> - How many tickets an event has sold, and how many people looked at it.
> - How big or how well known the organizer is.
> - Who you are, and what you looked at before. Everyone sees the same order.
> ## Who is on Explore
> Anyone can sell tickets on Kataar with their own link. Explore shows an organizer only after a person at Kataar has looked at the store: the name, a phone number that somebody answers, and a venue or an earlier event. That is a check and not a guarantee. If something looks wrong, tell us with "Report this event" at the foot of its page.
> ## If you run events
> - Every event in your dashboard says where it stands and why. No guessing.
> - Three things get you onto shelves: a poster, a description of at least 100 characters, and the address.
> - Putting an event on sale earlier does not move it up. The date decides.
> - Do you think we got it wrong? Write to {address}. A person answers.
>
> Last changed on {date}. When we change a rule, we change this page on the same day.

**R2 adds, before "What does not count":** "**Picked by Kataar.** These lists are made by a person who thinks the events are worth your evening. Nobody pays for it, and no organizer appears twice in a row in one city."

## 10. Trust
### 10.1 Report an event
| Part | Text |
|---|---|
| Link at the foot of every event page, then the title | Report this event · What is wrong with it? |
| Choices | **It is not real.** The organizer, the artist or the venue does not know about it. · **The details are wrong.** Date, place, price or description. · **It uses my picture or name.** · **It is not allowed or not safe.** · **It is in the wrong category.** |
| Details | Label "What did you see?", help "The more exactly, the faster we find it. A link helps." |
| Email | Label "Your email, if you want an answer", help "The organizer never sees it." |
| Button | Send report |
| Already bought? | You have a ticket and worry about your money? Say so above. We look at those first. |
| Sent | **Thank you. A person reads this.** With an email: "You get an answer within 48 hours." Without: "You left no email, so we cannot write back." |
| Failed, or no answer came | Your report was not sent. What you typed is still here. Try again. / We could not tell whether it was sent. Send it again: two are better than none. |
| Nothing chosen, or too many | Choose what is wrong. / You have sent several reports in a short time. Try again in an hour, or write to {address}. |

**Answers to the reporter.** Subject always: "Your report about {event}".

| Outcome | Text |
|---|---|
| Corrected | You were right, and it is corrected now: {what}. Thank you for telling us. |
| Off Explore | We have taken this event off Explore while we settle it with the organizer. Thank you for telling us. |
| Sales stopped | We have stopped the sales of this event. If you have a ticket, a separate email tells you what happens now. |
| Nothing found | We looked at it and asked the organizer. We found nothing wrong: {why}. If you know more, answer this email. |
| Not ours to decide | We cannot settle this between you and the organizer. This is where you can turn: {contact}. |

### 10.2 Mails to the organizer
Plain text, the fact first, no greeting, as our mails do today. Each ends with "Questions? Answer this email. A person reads it."

| When | Subject | Text |
|---|---|---|
| First event on sale, store not checked | We are checking your store | {event} is on sale, and your link works: {link}. Before Explore shows an organizer, a person here takes a look. You hear from us by {day}. We call {phone}, so please pick up. Until then, share your link. Nothing about your sales waits for us. |
| Yes | You are on Explore | {store} is checked, once and for all your events. {event} now shows in {city} under {category}: {link}. {n} of {total} points of its listing are done. The rest can bring you more people: {link} |
| Not yet | Not on Explore yet: one thing is missing | We could not finish checking {store}, because {reason}. What helps: {step}. Then answer this email, and we look again within a working day. You can go on selling with your link meanwhile. |
| Off Explore | {event} is off Explore for now | We took {event} off Explore on {date}, because {reason}. Your link still works, tickets are still on sale, and tickets sold stay valid. To bring it back: {step}. Do you see it differently? Answer this email and tell us why. |
| Sales stopped | We have stopped the sales of {event} | Nobody can buy tickets for {event} since {time}. The reason: {reason}. Tickets sold stay as they are for now. The money of this event is not paid out until this is settled. We need from you, by {day}: {what}. If it proves right, sales open again on the same day. |
| Sales open again | {event} is on sale again | We are done, and everything is in order. Sales opened at {time}, and payouts run as before. We are sorry for the stop. |
| Type changed by us | We moved {event} to {many} | People look for it there. Nothing else has changed. If that is wrong, change it back under "What is it?": {link} |

**Reasons for "not yet":** nobody answered {phone} · the name of your store looks like {other}, another organizer · we found neither the venue nor an earlier event of yours · Razorpay has not accepted your account yet, and your tickets cost money.
**Reasons for "off Explore":** the venue says it does not know about this event · the picture belongs to somebody else · the date or the place seems wrong · the type was wrong for the third time.

In the dashboard, one line each: "We are checking your store. You are on Explore by {day}." · "Off Explore: {reason}. See what to do" · "Sales stopped by Kataar: {reason}. See what to do". Never in pink, never with a face.

### 10.3 Pages of events that are over or stopped
| Page | Title | Text | Button |
|---|---|---|---|
| Past event | This one is over | It was on {date}, at {venue}. | See the next date, or What {store} has on, or See what's on in {city} |
| Past, had tickets | This one is over | You had {n tickets}. We hope it was a good one. Your order is under My tickets. | My tickets |
| One date cancelled (R2.3) | {date} is cancelled | The organizer called it off. Everyone with a ticket gets all their money back. The other dates go ahead. | See the other dates |
| Off Explore | no notice at all | We do not accuse anybody while we are not sure | |
| Sales stopped | You cannot buy tickets here right now | Kataar has stopped the sales of this event while we check something with the organizer. | See what's on in {city} |
| Sales stopped, has a ticket | We are checking this event | You have {n tickets}. They stay in My tickets, and your money is not paid to the organizer until this is settled. Please do not set out before you hear from us. We write to {email}. | My tickets |
| Proved not to be real | This event is not taking place | Kataar has ended its sales. If you bought a ticket here, you get all your money back, and an email tells you when. | See what's on in {city} |

**Mail to ticket holders, sales stopped.** Subject: "Please read this before you go to {event}". Text: "We have stopped the sales of {event} on {date}, because something about it has to be checked. We do not know yet how it ends, and we will not guess. Your {n tickets} stay in My tickets. The {total} you paid is not paid out to the organizer while we check. We write again within 48 hours, or earlier when we know. Please do not travel before that."
**Second mail, it is fine:** "{event} goes ahead. Everything is in order, and your tickets are valid. See you there, {date}, {venue}."
**Second mail, it is not:** "{event} is not taking place, and your tickets no longer work. All of the {total} you paid is on its way back. Banks usually take 5 to 7 working days. We are sorry that this happened on Kataar."

No jokes, no faces and no "oops" in this whole section. **What must be true first:** the sentences about the money need the switch that stops a payout (R1.8). "All your money back" needs refunds for a whole event (R2.3), or a person who sends each one by hand.

## 11. Search
| Part | Text |
|---|---|
| In the empty field (label "Search") | Event, place, or a word like trek. **R2:** Artist, event, place, or a word like trek |
| Nothing typed yet, phone | Title "Try": This weekend · Free · Stand-up · Treks. Only those that have events |
| Groups of suggestions | Kinds of events · Cities · Events · Organizers. R2 also: Artists |
| One suggestion of a kind | {many} in {city}, and small: {n events} |
| Last suggestion, then the heading | Search for "{word}" · Results for "{word}" |
| Nothing found, no filter | **Nothing for "{word}"** Check the spelling, or try one word less. The name of an event, a venue or a city works too. **R2:** An artist, an event, a venue or a city works too. |
| Nothing found, filters set | **Nothing for "{word}" with these filters** Tap one to take it away. (Then the chips, as today) |
| We know the word, but nothing is on | **Nothing on right now: {many}** You searched for "{word}". The next ones show here as soon as they go on sale. Button: See all {category} |
| Found elsewhere | **Nothing for "{word}" in {city}** But {n events} in other cities. Button: Look in every city |

"kavi sammelan" with nothing on has to answer "Nothing on right now: Poetry and storytelling", and not "Check the spelling". It tells people that we understood.

## 12. Taglines for the discovery side
"We queue. You book." stays the tagline of Kataar. These stand on Explore, in posts and on posters for a city.

| # | Tagline | Why | The risk |
|---|---|---|---|
| 1 | **Find your Saturday.** | Three words, a benefit, and it asks people to picture it. Works with a city: "Find your Saturday in Pune." **My choice** | Weekdays. "Find your Tuesday" is a second poster, not a problem |
| 2 | **Do more than dinner.** | Names the habit we compete with, and dares people out of it. The most personality | We list supper clubs. They are the "more" |
| 3 | **See what's on. Be there.** | The plainest. Says what the page does, then what you get | Nobody will quote it |
| 4 | **You find it. We queue.** | The sister of the main tagline, so both sides sound like one house | Needs the main tagline to be known |
| 5 | **Your weekend is in here.** | Warm, good above a full page | Untrue in a city with five events. Not for the start |

None of them promises a ticket or "no waiting". A quick search found 1, 2 and "Weekend, sorted" with no other event site. That is no check of trademarks.

## 13. The glossary
| We say | We do not say | Why |
|---|---|---|
| **event** | listing, experience, activity | One word for a play, a trek and a match, on both sides |
| **show** | for everything | Only for a show on a stage: "Stand-up show" |
| **date** | slot, occurrence, instance | People book a date. Two on one day are "times" |
| **series** | recurring event, season | Several dates that belong together. Organizers see the word, buyers see "and 11 more dates" |
| **session** | class, part | One meeting of a course that needs one ticket for all |
| **organizer** | host, partner, promoter, vendor | Who runs the event |
| **store** | page, profile, shop | The organizer's place on Kataar. "Sold by {store}" |
| **venue** | location, property | Where one watches or drops in |
| **meeting point**, "Meet at" | venue, reporting point | Where taking part begins. A bus stop on the way is a "pick-up" |
| **pass** | season ticket, combo | One ticket for all days or nights. Never for a single night, although garba sellers do so |
| **batch** | phase, tier, wave, drop | Tickets that go on sale together. Buyers see its name: "Early bird" |
| **queue**: in the queue, join the queue | line, in line, lobby | Kataar means queue. The page around it is the **waiting room**, the time to choose is a **turn** |
| **places** | capacity, inventory, spots, pax | What is left. "Seats" only when they are numbered |
| **type**, **category** | genre, tag, vertical | The type is for the organizer, the category for all |
| **off Explore** | delisted, banned, suspended | Says what happened, not who is guilty |
| **sales stopped**, **sales closed** | blocked, frozen | Stopped by us, closed by the organizer |

## 14. What has to change in `docs/product-flows.md`
**Section 0, every sentence:**

| Line | Today | Then |
|---|---|---|
| 21 | "**The line picture** (2.4.2) is made of the same strokes, for buyers who wait. It is no chart: each stroke is a person ahead of them." | "**The queue picture** (2.4.2) is made of the same strokes, for buyers who wait. It is no chart: each stroke is a person ahead of them." |
| 24 | "**Words for waiting:** the **waiting room** is the feature, the **line** the order in it, a **turn** the time to choose. Never queue, slot or admission." | "**Words for waiting:** the **waiting room** is the feature, the **queue** the order in it, a **turn** the time to choose. Kataar means queue. Never line, slot or admission." |
| 41 | "A line of 40 strokes shows why at a glance" | "A queue of 40 strokes shows why at a glance" |
| 18 | "**The house line** is the chart for places" | May stay. It counts places, not people, and no screen shows the name |
| 9 | "Buyers and organizers never share a page [...] The first page `/` is the only place where both are offered" | Add: "`/explore/how` is read by both, and leads nowhere else." |
| 27 | "An event is over 12 hours after it starts [...] We store no end time" | Done with R1.2 (2026-12-24) |
| 71 | "Categories, in this order everywhere: Music [...] Other. On one event the label is singular: Festival, Workshop, Talk." | The 13 of section 1. "On one event the label is its type in the singular, without a type its category." |
| 94 | "Reserved for later as well" | The PM's nine names, and `how` |

**The rest of the document** says "line" for people who wait in 2.4.2 (lines 317 to 351, nearly every row), 3.3 (553, 561), 3.7 (687, 688, 710, 711), section 5 (1170, 1171, 1175), section 7 (1332) and section 8 (1374). 2.3 and 2.4 need the pages of this plan. "In line with the stage" (997) is geometry and stays.

**On the screens** the same words stood in the code of `apps/web/src/modules`. Done on 26 December 2026, here and in `docs/product-flows.md`:

| Today | Then | Where |
|---|---|---|
| You are in line. / You are number 48,210 in line | You are in the queue. / You are number 48,210 in the queue | `event/helpers/says.ts:49`, `event/components/waiting-room.tsx:113` |
| Join the line. / The line then moves on | Join the queue. / The queue then moves on | `waiting-room.tsx:67, 72, 77, 188` |
| a random place in line. / Your place in line | a random place in the queue. / Your place in the queue | `waiting-room.tsx:86, 87, 96, 97, 189, 201`, `shows/components/review-step.tsx:84`, `opening-panel.tsx:64` |
| next in line. / the end of the line | next in the queue. / the end of the queue | `waiting-room.tsx:66, 155, 175`, `checkout/components/checkout-screen.tsx:179` |
| Buyers stand in line and are let in. / in the order they come | Buyers queue and are let in. / Buyers queue in the order they come | `opening-fields.tsx:91`, `review-step.tsx:84` |
| the line is in order of arrival | the queue is in order of arrival | `opening-fields.tsx:100` |
| To buy more, join the line again. | To buy more, join the queue again. | API: `inventory/domain/buyer-limits.ts:42` |
| Kataar is Hindi for a line of people. Give yours a seat. | Kataar. Hindi for queue. Our job. (chosen by the owner on 24 December) | `landing/pages/landing-page.tsx:64` |

Tests and stories that quote these change with them.

## 15. What I looked at
**Seen, on the page**
- [District, Bengaluru](https://www.district.in/events/upcoming-events-in-bengaluru): Nightlife, Performances, Fests & Fairs, Food & Drinks, Social Mixers. Dates as "Fri, 25 Dec onwards, Multiple Dates" and "Multiple slots". Its [Adventure page](https://www.district.in/activities/adventure-in-bengaluru) holds treks, day trips and escape rooms together. *I infer:* "Multiple" tells nobody how many, a number does. "Trek" on a card says more than "Adventure".
- [AllEvents, Mumbai](https://allevents.in/mumbai): Parties, Performances, Trips & Adventure, Food & Drinks. [HighApe](https://highape.com/bangalore): the tags DJ Night, Bollywood Night, EDM, Regional Music, and "Dec 24 onwards".
- [One trek operator](https://www.himalayashelter.com/trek-difficulty-level-explained): easy is 4 to 5 hours a day. *I infer:* with no common scale, our sentences have to stand alone.

**Search summaries only**
- [Disco dandiya, raas and garba](https://www.district.in/events/navratri-in-mumbai-book-tickets) side by side in titles. About a dozen [bhajan clubbing and jamming](https://www.district.in/events/bhajan-clubbing-by-the-band-sumiran-bengaluru-edition-jan9-2027-buy-tickets) listings. [Mushaira and kavi sammelan](https://www.district.in/events/yaaraana-mushaira-kavi-sammelan-nov15-2026-buy-tickets) sold as one evening. [Fake wedding parties](https://theprint.in/ground-reports/fake-wedding-parties-delhi/2705747) with a "sangeet".
- [Hurda parties near Pune](https://logout.world/tours/hurda-party-and-a-day-at-the-farm), [fireflies camps](https://www.treksandtrails.org/collections/kajwa-festival-2026), a [heritage food walk](https://www.district.in/events/tales-tastings-camp-heritage-food-walk-oct24-2026-buy-tickets), [summer camps in Pune](https://www.edustoke.com/summer-camps/pune) with ages and weeks.
- Folk theatre: tickets for Yakshagana at [Jagriti](https://www.jagrititheatre.com/vaali-moksha) and formerly on [Insider](https://insider.in/yakshagana-oct1-2023/event). Nothing found for jatra, tamasha and lavani, so this is the weakest of the three new types.
- Navratri 2027: most sites say 30 September, some 7 October. Indiahikes grades treks in five levels.

## 16. Open, and not checked
**Only the owner can decide**

| # | Question | My recommendation | With the other answer |
|---|---|---|---|
| 1 | Chip "Nightlife" or "Parties"? | Nightlife | "Parties" is plainer in smaller cities, and worse for quizzes. The slug would have to change now, not later |
| 2 | The three new types? | All three. If only two, drop Folk theatre | Its words lead to Plays |
| 3 | "₹900" without "From" when all tickets cost the same? | Yes. "From" hints at more | Everything keeps "From". Explore then needs no second price from the API |
| 4 | No comma after the weekday, and "12 noon"? | Yes, everywhere at once | The code stays, and the product flows are corrected instead |
| 5 | Who keeps "within a working day", "48 hours" and "the same day", with which address and phone number? | One named person before R1.8 | The sentences have to go. A promise nobody keeps is worse than none |
| 6 | May a city without events ask organizers to be the first? | Yes, one quiet line, "Do you run events in {city}? Yours would be the first.", to `/organizers` | The two sides stay apart, and we lose the best place to ask |
| 7 | Which tagline? | Find your Saturday. | |

**Unsure of the word**
- "Folk theatre": people in Mangaluru say Yakshagana. "DJ night" as the label for every club night: a techno club would mind. "Social mixer" is a word of the big cities. "Celebration" on the card of a Durga Puja evening is pale.
- Rabindra Sangeet and bhavgeet under Indian classical: neither is quite classical. Ask one listener in Kolkata and one in Pune.

**Not checked**
- No organizer, buyer or trek leader has read any of this. The numbers in the four levels are judgement.
- The words from Malayalam, Tamil, Kannada, Bengali and Marathi are from general knowledge, and only some of them turned up in listings today. A native speaker should read the last column of section 2.
- How often people search for a word was not measured. I saw what sites write, not what people type. BookMyShow I did not try, since the PM could not read it, and Indiahikes refused to be read.
- Whether "Comic Con" is a trademark in India: the search gave no answer. We avoid it as a name and only find it.
- The law on rankings, refunds and stopped payouts: a lawyer has to read 9 and 10.
- The designer's `ux.md` was not there when I finished. Lengths of chips and labels have to be tried on a phone.
