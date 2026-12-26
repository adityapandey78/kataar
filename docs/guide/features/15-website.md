# The website

The website is the part of Kataar that people touch: buyers in a store, organizers in their dashboard. This chapter tells how its pages are built, not what stands on each of them.
The pages themselves have chapters of their own: [The buyer's pages](16-buyer-pages.md) and [The organizer's pages](17-organizer-pages.md).

A few words first:
- **React:** the library that draws our pages from small parts, called **components**.
- **Next.js:** the framework around React. It turns folders into addresses and can draw a page on our server before the browser gets it.
- **Hook:** a function that gives a component something that lives longer than one drawing, such as an answer or a clock. Its name begins with `use`.
- **Toast:** a small message that slides in, says what happened and goes away. In our site it looks like a slip of paper.

## What people see

**Asha opens `/rang-bhavan`.**
1. The store is there at once, with one event large and the others on shelves. Every event has a poster, also those without a picture.
2. She presses a poster. The poster shows at once that it was pressed. If the event's page is slow, blank bars stand where its words will be.
3. She holds seat B12 for ₹500. The button turns until the next page is there.
4. Her connection drops while she saves an event. The site does not say "failed". It says that it could not tell, and what to do now.

**Ravi opens the dashboard of Rang Bhavan.**
1. He goes from Orders to Money and back. Orders is there without waiting, and brings itself up to date.
2. He changes a role in the team. A slip says so and offers "Undo".
3. He uses only the keyboard for a while. Every list, calendar and menu follows him.

## The idea in one picture

```mermaid
flowchart TD
  visit["Asha opens /rang-bhavan"] --> route["app/: reads the address"]
  route --> ask["getForVisitor: asks for her"]
  ask --> API["API"]
  route --> page["modules/store: draws the page"]
  page -->|"finished HTML"| browser["Asha's browser"]
  browser -->|"questions: useApiQuery"| memory["Memory of answers"]
  browser -->|"changes: useAction"| wayOut["api.ts: one way out"]
  memory --> wayOut
  wayOut -->|"with her cookie"| API
```

Two ways lead to the API. Our **server** asks for what everybody may see. The **browser** asks the API directly, for what belongs to one person.

## How it works, step by step

### 1. Routes are thin, modules are thick

A **route** is an address. In Next.js the folder `apps/web/src/app/[store]/` answers `/rang-bhavan` and every other store. Our rule: a route reads the address, fetches what is public and shows a page. It decides nothing. This is the whole page of a store, from `apps/web/src/app/[store]/page.tsx`:

```tsx
const Page = async ({ params }: Props) => {
  return <StorePage store={await fetchStore((await params).store)} />;
};
```

`StorePage` lives in a **module**: a folder for one part of the business. The website has 16 of them, such as `store`, `event`, `checkout`, `orders` and `team`. Each has the same folders inside: `pages`, `components`, `helpers`, `hooks`, `services`, `constants` and `types`, as far as it needs them.

A module may import `apps/web/src/common/` and nothing from another module. What two modules need moves to `common`. `pnpm lint` refuses the rest (`scripts/boundaries.ts`), so one can change checkout without reading team.

Two files near the routes do special work:
- `apps/web/src/proxy.ts` runs before Explore. Addresses such as `/explore/pune/comedy` are easier to read and to share than a question mark with filters behind it, and one page shows them all. See [Finding events](11-finding-events.md).
- `apps/web/src/app/__test__/reserved-addresses.spec.ts` is a test that reads the folder names. If somebody adds a page `/news`, it fails until no store can be called `news`.

### 2. What the server draws, and what the browser draws

| Drawn on our server, with its content | Filled in the browser |
|---|---|
| Stores, events, Explore, the API's documentation | The dashboard, tickets, checkout |
| The sitemap and the calendar files | Who is signed in, hearts, free seats |
| Titles, share pictures, facts for search engines | Everything that changes while you look |

The rule behind it: **public pages come finished, private data never passes through our web server.** Search engines and people on slow phones get a page with words in it. And the web server holds no session, so it has nothing of Asha's that could leak (`docs/decisions/phase-3.md`, D16).

The dashboard and the first page are also drawn on the server, but without knowing who asks. The browser fills in the rest.

The addresses of the API and the waiting room are read for each request, in `apps/web/src/app/layout.tsx`, and written into the page. So the image that we tested is the image that runs, on every server.

### 3. The server says for whom it asks

The API lets one address ask 1,200 times a minute. When our web server draws pages for a thousand people, all of these questions would come from one address: its own. So it passes on the address of the visitor. From `apps/web/src/common/services/visitor.ts`:

```ts
export const getForVisitor = async <Answer>(path: string): Promise<Answer> => {
  const visitor = (await headers()).get(FORWARDED_FOR);
  return api.get<Answer>(path, {
    headers: visitor ? { [FORWARDED_FOR]: visitor } : {},
    env: IS_DEMO ? { fetch: askDemo } : undefined,
  });
};
```

The last line is for the demo without a server: there our own package answers, and nothing goes over the network ([D10 in `phase-8.md`](../../decisions/phase-8.md)).

The API believes this only from servers that it was told about ([Bots and limits](09-bots-and-limits.md)). Nobody can forget the function: lint refuses `api` itself inside `app/`.

`fetchPublic` stands on top of it. A page needs the store twice, for its title and for its content. React's `cache` makes one request of the two. And "there is no such store" becomes our page for "not found".

### 4. One way out: `api.ts`

Every call goes through `apps/web/src/common/services/api.ts`. Inside is axios, a well-known library for requests, with our rules around it (`docs/decisions/phase-5.5.md`, D28):
- **A question is given up after 20 seconds. A change never is.** If we stopped waiting for "pay", nobody would know whether it happened.
- **There are two kinds of failure.** `ApiError`: the API answered "no" and says why, with a `code`. `NetworkError`: no answer came.
- **Every failure is written to the browser's console, once,** by `logFailure`. It says what was asked and what came back. It never says what was sent, because that may be a password. It also leaves out what stands behind the question mark, because an organizer may search for a buyer's address.
- **"Nobody is signed in" and "not there" are answers,** not failures. When a question gets one of them, the console stays quiet.

The most important function in this file is small. It decides whether we may say "failed":

```ts
/** The auth client says 0, or nothing, when it reached nobody. */
export const isOutcomeUnknown = (failure: unknown): boolean =>
  !(failure instanceof ApiError) ||
  failure.status === 0 ||
  failure.code === IDEMPOTENCY_ERROR.IN_PROGRESS ||
  (failure.status >= 500 && !failure.code);
```

### 5. Questions, and the memory of answers

A **question** is a key and a request, side by side in a `services` file. From `apps/web/src/common/services/team.ts`:

```ts
export const teamQuery = { key: ['team'], fetch: () => api.get<Team>('/v1/team') };
```

A page asks it with `useApiQuery(teamQuery)`, or with `useApiList` when the answer has pages. Behind these two hooks is **TanStack Query**. It keeps answers in the memory of the tab, under their key. If two pages ask the same question, they share the answer.

These are our rules for it (`docs/decisions/phase-5.5.md`, D7):
- **Show the old, ask again.** A remembered answer is shown at once and asked for again. It is kept for 30 minutes after it was last on screen.
- **Names stand in front.** In the dashboard the hooks put the person and the organization before every key. What belongs to a buyer begins with their address. So two people on one computer never share an answer.
- **It never decides about money.** A price from memory may be shown. The API still checks the total when Asha holds seats.
- **A form never starts from memory** (`skipCache`). It would save old values over newer ones.
- **No silent second tries.** After a failure the page says what did not load, offers "Try again", and tries by itself once the connection is back.
- **On the server each request gets a new memory.** Otherwise one visitor would see the answers of another.

Lint keeps the library inside three files. Not everything goes through it: live seats, the waiting room and the checkout's questions about a payment have a rhythm of their own ([The live seat map](07-live-seat-map.md), [The waiting room](08-waiting-room.md)).

### 6. Changes: `useAction`

Holding, inviting, saving a form: almost every change runs through `apps/web/src/common/hooks/use-action.ts`. Shortened:

```ts
    try {
      const answer = await action();
      if (messages) {
        announceDone(operation, messages, answer);
      }
      setState(navigate ? ACTION_STATE.LEAVING : ACTION_STATE.IDLE);
      navigate?.(answer);
      return true;
    } catch (thrown) {
      // ...
      setError(reasonFor(thrown, messages, explain));
      // ...
    } finally {
      // Also after a no, and without an answer: something may be other than what we remember
      if (messages || navigate) {
        clearPrivateQueries();
      }
    }
```

Three things happen here that are easy to forget:
1. **The button stays busy until the next page is there.** Before, it could be pressed again as soon as the API had answered. A second press made a second draft.
2. **Everything private that is not on screen is forgotten,** whatever was changed. The page on screen asks again itself.
3. **It forgets after a "no" as well.** A refusal can mean that something is other than what we remember.

Why do we forget everything, and not just what the change touches? A list of what each change touches needs one entry for each. One forgotten entry, and Asha sees a ticket that she gave back. Forgetting too much costs one request.

### 7. What the site says afterwards

Many websites know two answers, "done" and "failed". We know three (`docs/decisions/phase-5.md`, D18):

| What came back | What we say |
|---|---|
| Yes | "Invited: meera@example.com" |
| A refusal | "Not invited: meera@example.com", and the reason beside the button |
| No answer | "We could not tell if it was sent", and how to find out |

- The words stand in `helpers/<module>-messages.ts` of each module. They are plain functions, so tests can read them. A page never writes its own.
- `apps/web/src/common/helpers/announce-result.ts` chooses between the three.
- A toast for "done" stays 6 seconds, longer if it has more words or a button. One for "failed" stays 15 seconds and leaves a small stub at the edge, because whoever looked away needs it most.
- **The toast repeats and never tells alone.** The page says the same thing where the button is.
- **"Undo" is a second change.** The first one is made at once. We offer Undo only where the API can put back exactly what was there. A refund or a removed member gets a question *before* instead.

### 8. While something loads, and when nothing is there

`apps/web/src/common/components/waiting.tsx` decides, by the clock:

| Waited | What is shown |
|---|---|
| Under 0.4 seconds | Nothing. A fast answer needs no sign |
| From 0.4 seconds | Blank bars in the shape of the page, or our loader if the shape is not known. Never one after the other |
| From 2 seconds | The loader also says what it is getting |
| From 8 seconds | "This is taking longer than it should" |
| 20 seconds | The question is given up: "did not load", with "Try again" |

- **All bars glow together.** The browser starts each animation when its bar appears, so late bars would glow out of time. `blank-shimmer.ts` sets them all to one clock.
- **A press is answered at once.** Next.js keeps the old page until the new one begins to arrive. On 3G that was 0.6 to 1.5 seconds in which nothing happened. `navigation-indicator.tsx` marks the pressed link right away and hangs a sign from the top edge after 0.3 seconds.
- **"Nothing here" has a reason.** `Empty` says whether there is none yet, whether nothing fits the filters, whether all is done, or whether this person may not see it. Mostly it offers a next step.
- **"We could not ask" is not "no".** Without a connection the site once said that people had no tickets. Now only a real refusal by the API counts as an answer (`docs/decisions/phase-5.md`, D17).
- **If a page breaks,** `error.tsx` stands in its place and tells buyers that their tickets are safe. The dashboard has one of its own, so that Ravi keeps his menu.

### 9. A press before the code is there

The server draws a button. On a slow phone it takes seconds until the code behind it has arrived. A press in between would be lost. So a few lines inside the page itself remember the last press (`apps/web/src/common/helpers/early-press.ts`). When the button is ready, it is pressed once, if that press is less than 5 seconds old. Only buttons that *open* something do this. One that holds, pays or deletes does not: by then the person may think differently.

The same lines stop the browser from sending a form by itself. This was a real fault: pressing Enter too early on `/login` loaded `/login?email=...&password=...`, with the password in the address bar (`docs/decisions/phase-5.md`, D30).

### 10. The shared parts

`apps/web/src/common/components/` holds what both sides are built from: buttons, fields, posters, tickets, rows. Three choices in it:

- **Lists, calendars and menus stand on React Aria.** This library knows how such a control behaves for a keyboard and a screen reader (a program that reads the page aloud). It draws nothing. The look, the words and the place on the page are ours.
- **There is one door to it,** `controls.tsx`. The library is heavy, so the door loads it *after* the page. Until then the control that the server drew stays, with its place and the keyboard on it.
- **What the browser can do, the browser does.** Questions are the browser's own `<dialog>`. Forms use `required` and `type="email"`. The browser finds the mistake, and we say it in our words, under the field: "Add an @, as in asha@example.com."

### 11. Our look

The bar was "the best consumer apps in India" (`docs/decisions/phase-3.md`, D18). The idea is print: dark paper, posters, and a ticket as the main object. It is blank while seats are held, and printed in colour once they are paid.

- **Colours and type** stand once, in `apps/web/src/app/globals.css`. Buyers get the dark look. Organizers can choose light, dark or what their device says (`apps/web/src/modules/dashboard/workspace.css`).
- **Icons** are drawn by us, on one grid with one stroke. One drawing has one meaning on the whole site (`apps/web/src/stories/icon-names.ts`).
- **Sounds** are eight, and there are no sound files. The browser makes them from tones and noise (`apps/web/src/common/constants/sounds.ts`). They are on with a mouse and off on a phone, because a silent phone could click in a theatre. They are never heard before the first press, in a hidden tab, or beside an entry code. Whatever is heard can also be seen.

**A poster is drawn from the event's id.** No picture is needed. From `apps/web/src/common/helpers/poster-seed.ts`:

```ts
export const paletteFor = (seed: string): Palette => {
  return PALETTES[hash(`${sheetOf(seed)}:ink`) % PALETTES.length]!;
};
```

A **hash** turns a text into a number that looks random but is always the same for the same text. This number picks one of 7 sets of inks and one of 7 drawings, and moves the details. So the server and every browser draw the same poster, and nothing is stored or loaded. All dates of a series share a poster, because their ids end in the same 12 digits, and only these count.

If the organizer adds a picture, it lies on this sheet and is never cut. If the picture does not load, the drawn poster is still there.

### 12. The landing page and the store page

**`/organizers` is a working example, not a list of features.** A visitor types the name of an event and its poster changes. They pick seats in a hall of 98, race made-up buyers for them, and have 20 seconds to pay. Then they try to cheat with a screenshot of the ticket. All of it runs in the browser and never asks the API.

The rules of this small sale are one plain function, `updateSale` in `apps/web/src/modules/landing/helpers/sale.ts`: what was, what happened, what is now. The made-up buyers are called made up. Parts that are not on screen stand still.

**`/rang-bhavan` is one organizer's page.** `arrangeShelves` puts the first event that still has tickets on top, the others on "More on sale", and the rest on "Sales closed". The page is drawn on the server, with all its events in it.

### 13. For everybody

"Accessibility" means that people can use the site without a mouse, without seeing it, or with little movement. It is part of each component:
- A link at the top jumps over the menu. After a step, the keyboard stands on the new title.
- Seats are a grid with names. The arrow keys move through it, and each seat says its name.
- Colour never says something alone. The clock of a hold is read out three times, not every second.
- A test keeps the letters on every poster readable.
- If somebody asked their device for less movement, ours stands still.

### 14. Storybook

**Storybook** is a workshop: `pnpm --filter @kataar/web storybook` shows our parts one by one, in every state. One can see a failed toast without breaking a connection. A story stands beside its component as `*.stories.tsx`. The site knows nothing of it.

## The data

The website has no database. This is all it remembers:

| Where | What | Until |
|---|---|---|
| Memory of the tab | Answers of the API | 30 minutes after they were last shown, or a sign-out |
| The tab's own storage | A toast for the next page, what somebody wanted before signing in, the last list on Explore, that Razorpay said "paid" for a hold | The tab is closed, or a sign-out. The toast counts for 10 seconds, the wish for 15 minutes |
| The device's storage | A place in a waiting room | A sign-out |
| The device's storage | Sound on or off | Somebody changes it. It belongs to the device, not to the person |
| A cookie | A random token, which our code cannot read | The API ends the session |

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| No answer after "Save" | Says "we could not tell", and what to look at before a second press | `apps/web/src/common/helpers/announce-result.ts` |
| The connection is gone | Says what did not load. Tries again when it is back | `apps/web/src/common/components/waiting.tsx` |
| The API says "signed out" or "not allowed" | Everything private is forgotten, and the page asks who it is now | `apps/web/src/common/components/query-provider.tsx` |
| Pressed too early | Remembered and done, if it only opens something | `apps/web/src/common/helpers/early-press.ts` |
| Back to a page whose button was busy | The button wakes up again | `apps/web/src/common/hooks/use-action.ts` |
| An organizer's picture does not load | The drawn poster stands there | `apps/web/src/common/components/poster-picture.tsx` |
| The API knows a kind of event that this open page does not | It is shown as "other", and the page goes on | `apps/web/src/common/helpers/event-label.ts` |
| A link wants to send people on to another site after signing in | Refused. Only our own addresses count | `apps/web/src/common/helpers/sign-in-path.ts` |
| An address is missing when the server starts | In production it stops and says which one | `apps/web/src/instrumentation.ts` |

## Why this way, and not the popular other way

**Sending every call through the Next.js server.** Many sites do this.
- *What is good about it:* one address for everything, and the API can stay hidden.
- *Why not:* in a sale the traffic is holds, live seats and questions about payments. A server in the middle is one more thing that has to grow and can fail (`docs/decisions/phase-3.md`, D16).
- *What it costs us:* the website and the API have to live under one domain, because of the cookie.

**Drawing everything in the browser.** It is simpler, because there is only one place where things happen. But search engines and shared links need pages that arrive with words in them (`PLAN.md`).

**Our own hooks for questions.** We had them, and they needed no library. But every page asked again, and nothing was remembered. TanStack Query cost 7 to 14 KB, and Today went from 28 requests a minute to 4. The advice was to use it for organizers only. The owner chose both sides.

**`fetch` instead of axios.** We had that too, and it weighs nothing. The owner chose axios because everybody who knows it can read our calls. It costs about 22 KB, once for each visitor (`docs/decisions/phase-5.5.md`, D28).

**A ready set of components.** Radix and Headless UI are popular, and good at menus. Neither has a calendar, so the hardest part would have stayed ours (`docs/decisions/phase-5.md`, D21).

**A ready toast library, such as Sonner.** It is quick to add. But it brings its own look and its own timing, and it has no third answer. We need one component and one list (D18). **A public set of icons** is quicker too, and looks like every other site (D23).

**Undo by waiting.** Some apps hold the request back until the message is gone. It feels the same. But whoever closes the tab in these seconds was told of a change that never happens (D19).

**Loading every next page in advance.** Links would feel instant. But people on 3G would pay for pages that they never open (D16).

For most of these we did not write down when we would choose differently.

## Limits today

- **The site does not yet say which scripts may run.** The security header stops other sites from showing ours in a frame, and stops forms from going elsewhere. A list of allowed scripts is step 5 of `docs/decisions/phase-8.md` and not built.
- **Failures stay in the visitor's console.** Nobody at Kataar sees them. That is step 13 of the same plan.
- **Checked in Chrome only.** Safari and a real screen reader still have to be tried by hand.
- **Weight.** A store's page asked for 234 KB of compressed JavaScript, Explore for 338 KB (2026-12-25, `docs/decisions/phase-5.5.md`, D7). Axios came a day later and is not in these numbers.
- **Without JavaScript no form works.** And what somebody types on `/login` before the code is there is lost.
- **Two windows with two organizations** can differ for up to 5 minutes, because a request does not say which organization the page means.
- **English only.** There is no layer for translations.

## Questions you may be asked

**1. What is Next.js for, if you have an API?**
The API speaks in data, and people need pages. Next.js draws public pages on our server, so they arrive with words in them, for search engines and for slow phones. It holds no session. Everything private goes from the browser straight to the API.

**2. How do you decide between a server component and a client component?**
We ask whether it is public and whether it moves. A store's page is public and mostly still, so the server draws it. A seat map moves, and tickets are private, so the browser does those. Client components are still drawn once on the server, so there is something to see before the code arrives.

**3. Why do you need a library for asking questions?**
Because the hard part is not the request. It is who shares an answer, when it is old, and when it must be forgotten. We hide the library behind two hooks of our own, and lint keeps it there. So our rules, such as "no second tries" and "never in a form", stand in one place.

**4. After a change, how do you know which answers are old?**
We do not try to know. We forget everything private that is not on screen, and what is on screen asks again. A list of what each change touches would be faster, but one missing line in it shows somebody a ticket that they gave back. One extra request is the better price.

**5. What do you show when a payment or a save gets no answer?**
We say that we cannot tell. No answer is not a "no": the change may have been made, and only the answer was lost. So the message says where to look, and whether a second press is safe. A "failed" here would make people pay twice.

**6. A thousand people open one event. Your web server calls the API for all of them. Does the API's limit not stop you?**
It did not tell them apart at first. Now the web server passes on each visitor's address, and the API believes this from our own servers only. So each visitor keeps their own limit. The function for it is the only one that lint allows in a route.

**7. How can server and browser draw the same random poster?**
It only looks random. The id of the event goes through a hash, and the number picks the colours, the drawing and the details. The same id gives the same number everywhere. We round positions to a tenth, because Node and browsers can differ in the last digit of a sine.

**8. What would you do first before a real sale?**
Name the scripts that may run, because a foreign script on the checkout page is the worst thing that can happen to a shop. Then send failures from the browsers to us, because today we would only hear of them from the buyers. Both are in the plan of phase 8. After that I would try Safari and a screen reader by hand.

## Read the code in this order

1. `apps/web/src/app/[store]/page.tsx`: how short a route is.
2. `apps/web/src/modules/store/pages/store-page.tsx`: a page that reads like a list of its parts.
3. `apps/web/src/common/services/api.ts`: every call, and the two kinds of failure.
4. `apps/web/src/common/services/visitor.ts`: how the server asks for somebody else.
5. `apps/web/src/common/hooks/use-api-query.ts`: one question, its key and its memory.
6. `apps/web/src/common/components/query-provider.tsx`: the rules of that memory.
7. `apps/web/src/common/hooks/use-action.ts`: one change from the press to the next page.
8. `apps/web/src/common/helpers/announce-result.ts`: done, refused, or "we could not tell".
9. `apps/web/src/common/components/waiting.tsx`: what is shown at 0.4, 2 and 8 seconds.
10. `apps/web/src/common/helpers/poster-seed.ts`: a poster out of an id.

Every file of these folders is listed in [the map of the website's ground floor](../files/web-foundation.md).
