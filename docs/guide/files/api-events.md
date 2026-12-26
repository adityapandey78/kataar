# API: events

Every source file of the three modules that make up "an event": `catalog` (venues and events), `media` (files that people send) and `greetings` (videos from performers).

The stories behind them are in three chapters: [venues and events](../features/02-venues-and-events.md), [dates, passes and changes](../features/12-dates-passes-and-changes.md) and
[pictures, videos and greetings](../features/13-pictures-videos-greetings.md).

**How to read a module.** A request comes in at `controllers`. A `dto` checks its size and shape. A file in `services` owns the use case and its transaction. The rules are in `domain`, as plain functions without a database.
Longer queries are in `repositories`. Tests of the rules are in `__test__` folders beside the files they are about, and are not listed here. Tests with a real database are in `apps/api/test`.

## Catalog

Halls and events, from the first draft to the last change. It is the largest of the three, because each thing that may change on an event that is on sale is a use case of its own. Open
`apps/api/src/modules/catalog/controllers/events.controller.ts` first: it is the list of everything that can be done. Then `apps/api/src/modules/catalog/services/setups.service.ts`, which nearly all others use.

### `apps/api/src/modules/catalog/`

| File | What it does |
|---|---|
| `catalog.module.ts` | Puts the module together and names the modules it needs, such as inventory, checkout and media. Gives out only what Kataar's own commands use |

### `apps/api/src/modules/catalog/controllers/`

| File | What it does |
|---|---|
| `events.controller.ts` | All routes under `/v1/events`: create, change, publish, close, move, cancel, and one small route for each thing that can change on sale |
| `venues.controller.ts` | The routes under `/v1/venues`: create, list, read, change the seat map, change the address and gates |

### `apps/api/src/modules/catalog/domain/`

Rules only. Nothing here knows about HTTP or the database, so all of it is tested in about a second.

| File | What it does |
|---|---|
| `batches.ts` | Rules for prices in steps, such as early bird: the order, no price below the one before, and whether they fit between opening and end of sales |
| `event-kind.ts` | The type of an event decides its category. Also: a youngest age and "all ages" cannot both be said |
| `event-people.ts` | Rules for the list of performers and sponsors: no name twice, who keeps their id, and who has left the list |
| `event-sections.ts` | Every section has exactly one ticket type, all in one currency. A standing section may sell fewer places than it has |
| `event-settings.ts` | How long a hold lasts and how many tickets one person may take, with the values used when nobody says |
| `event-state.ts` | What is allowed in which state: draft, on sale, stopped, cancelled, over. Also refuses a change that is based on an old version |
| `event-times.ts` | The order of times: sales open, doors, start, end. Also when an end may still be said, once buyers have the event |
| `event-version.ts` | Makes the fingerprint of an event, so that two people cannot overwrite each other without knowing |
| `move.ts` | Moving to another date: which times go along, when it is refused, and how a season pass grows to reach the new date |
| `seat-layout.ts` | Checks a new hall and its seat map, counts its places, and makes the list of seats from the rows |
| `series.ts` | Rules for several dates together: how many, no two at the same start, whether a pass fits, and how the others follow a new start time |
| `venue-gates.ts` | Each gate has a name of its own, and each section belongs to one gate at most |

### `apps/api/src/modules/catalog/dto/`

A DTO describes what a request may contain. These files check length, range and form. Whether the values make sense together is decided in `domain`.

| File | What it does |
|---|---|
| `change-event.dto.ts` | The bodies of all changes to an event that exists: the whole draft, or one thing such as the date, the end, the poster or the batches |
| `change-map.dto.ts` | New places of the sections and the stage on the seat map |
| `change-place.dto.ts` | The address, the point on the map and the gates of a venue. All three have to be sent, because all are replaced |
| `create-event.dto.ts` | The body of a new event, with ticket types, batches and more dates. Changing a draft is built on it |
| `create-venue.dto.ts` | The body of a new venue, with sections, rows and their places on the map |
| `event-people.dto.ts` | Performers and sponsors: names, a few words, a picture, and for sponsors a link that must be `https` |
| `visit.dto.ts` | What visitors ask before they come: what is included, what to bring, how hard it is, what happens when it rains |

### `apps/api/src/modules/catalog/helpers/`

| File | What it does |
|---|---|
| `event-columns.ts` | Turns the body of a request into the columns of the table `events`, and works out the times of a further date |
| `media-choice.ts` | Tells "take the picture off" from "the form never saw one, because the storage was off". Otherwise saving a draft could lose its poster |
| `person-only.ts` | Refuses an API key for moving and cancelling, so that a stolen key cannot send all the money back |

### `apps/api/src/modules/catalog/repositories/`

| File | What it does |
|---|---|
| `event-prices.ts` | Writes and reads ticket types, their sections and batches, and copies them to further dates |
| `event-setups.ts` | Reads events with all their columns, as an organizer sees them. The order of the columns matters, because the version is made from it |
| `series.ts` | Locks all dates of a series, copies an event into new drafts, and adds up what a pass and the dates sell together |
| `venues.ts` | Reads and locks a venue, writes its sections and seats 5,000 at a time, and replaces its gates |

### `apps/api/src/modules/catalog/services/`

| File | What it does |
|---|---|
| `batches.service.ts` | Changes the price steps of an event that is on sale, as far as buyers have not seen or bought them yet |
| `cancellations.service.ts` | Calls an event off for good, in a short transaction. Then it starts the refunds, which are in the module `checkout` |
| `details.service.ts` | The small changes at any time: description, type, ages, what to bring, poster, Explore yes or no, and the end |
| `event-sales.service.ts` | Publishes an event and makes its seats in one transaction. Also closes and reopens sales and changes when they open |
| `event-videos.service.ts` | Puts a video on an event or takes it off. Refuses one that a performer sent as a greeting |
| `events.service.ts` | Drafts: create, change, delete, add dates, make a season pass. As soon as something is on sale, other services take over |
| `moderation.service.ts` | What only Kataar may do, such as stopping sales or taking a poster down. It has no route: the operator's commands call it |
| `moves.service.ts` | Moves an event that is on sale to another date, notes the old one, and has every buyer told |
| `people.service.ts` | The only place that writes performers and sponsors. It also keeps the names in the event, where Explore searches |
| `posters.service.ts` | Puts a checked picture on an event as its poster, or lets the old one go |
| `setups.service.ts` | Loads an event as the organizer sees it, locks it and its series, and makes one change on all coming dates. Nearly every service here uses it |
| `venues.service.ts` | Creates a hall with all its seats, and changes the parts that may change: the map, the address and the gates |

### `apps/api/src/modules/catalog/types/`

Types stand apart from the code, in a file named after the folder that uses them.

| File | What it does |
|---|---|
| `domain.ts` | The shapes that the rules work with, such as the five times of an event or a section with its rows |
| `repositories.ts` | The prices of an event, as they are read from the database |
| `services.ts` | The rows of the tables as types, the names of audit entries, and "this date or all coming dates" |

## Media

Pictures and videos on their way in. The module hands out a signed address, notes that a file has arrived, and knows who may use it. It never touches the file itself: that is the worker's job, in
`apps/api/src/worker/services/file-queue.ts`. Open `files.service.ts` first. The two other services are thin covers around it.

### `apps/api/src/modules/media/`

| File | What it does |
|---|---|
| `media.module.ts` | Puts the module together, and gives its two services to the events and the greetings |

### `apps/api/src/modules/media/controllers/`

| File | What it does |
|---|---|
| `pictures.controller.ts` | Three routes: ask for an address, say that the picture is there, ask how far it is |
| `videos.controller.ts` | The same three routes for videos |

### `apps/api/src/modules/media/dto/`

| File | What it does |
|---|---|
| `new-picture.dto.ts` | Which picture somebody wants to send: its type and its exact size, 10 MB at most |
| `new-video.dto.ts` | The same for a video, 200 MB at most. Greetings use it too |

### `apps/api/src/modules/media/services/`

| File | What it does |
|---|---|
| `files.service.ts` | The life of a file of either kind: reserve a place, arrived, in use, let go, taken down. Holds all limits and puts work into the worker's queues |
| `pictures.service.ts` | Pictures for the routes, and for events that want to show one. Checks the permission and leaves the rest to `files.service.ts` |
| `videos.service.ts` | The same for videos. It also asks first whether any worker can make videos now, before somebody sends 200 MB |

### `apps/api/src/modules/media/types/`

| File | What it does |
|---|---|
| `services.ts` | The limits and messages that differ between pictures and videos, and the row of a file |

## Greetings

A performer sends a short video from a phone, by a link and without an account. The organizer decides whether buyers see it. The two sides are two services, because they may do very different things. Open
`apps/api/src/modules/greetings/domain/greeting-link.ts` first: it holds the rules of the link.

### `apps/api/src/modules/greetings/`

| File | What it does |
|---|---|
| `greetings.module.ts` | Puts the module together, and gives the organizer's service to the events, which need it when a performer is taken off the list |

### `apps/api/src/modules/greetings/controllers/`

| File | What it does |
|---|---|
| `greetings.controller.ts` | Two groups of routes: for the organizer, who is signed in, and for the performer, who has only the link |

### `apps/api/src/modules/greetings/domain/`

| File | What it does |
|---|---|
| `greeting-link.ts` | Makes the secret of a link and its fingerprint, and says when a link works, when it is used up and when it has run out |

### `apps/api/src/modules/greetings/dto/`

| File | What it does |
|---|---|
| `greeting.dto.ts` | What the organizer sends: which performer to ask, and later whether to show the video, where, and with which words |

### `apps/api/src/modules/greetings/services/`

| File | What it does |
|---|---|
| `greeting-links.service.ts` | The performer's side: open the link, get an address for one video, say that it is sent. Shows nothing else to them |
| `greetings.service.ts` | The organizer's side: ask for a greeting, see what came, show it or delete it. Also removes those of a performer who has left |

### `apps/api/src/modules/greetings/types/`

| File | What it does |
|---|---|
| `domain.ts` | What the rules of a link need to know about its event: its times, and whether it is cancelled or stopped |
| `services.ts` | The row of a greeting in the database |
