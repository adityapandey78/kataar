# The organizer's pages

This chapter is about the web app of the people who sell: the owner of a theatre, the person who plans its events, the one who looks after its money.
Buyers never see it. It lives under `/dashboard`, and everything it does goes through the same API that an organizer's own software can use.
The code is in `apps/web/src/modules`, in the folders `dashboard`, `shows`, `orders`, `money`, `team`, `settings` and `docs`.

How pages are built in general is in [the website](15-website.md). What happens behind each button is in the chapters about the API. Here we follow the people in between.

A few words first:

- **Permission:** one thing that somebody may do, such as "refund an order". A **role** is a set of permissions.
- **Panel:** a box on a page that shows one thing, such as the poster or the date.
- **Toast:** the small ticket that slides in and says what happened.
- **SVG:** a way to draw with shapes (a path, a circle) that are part of the page. The browser knows each shape, so it can be pressed and styled.
- **Version:** a short fingerprint of an event. When something in the event changes, the fingerprint changes.

## What people see

**Ravi opens the store of Rang Bhavan.**
1. At `/signup` he types his name and address, and then the code from the mail. At `/welcome` he names the store. Now he is in the dashboard, on the page **Today**.
2. He presses "Create event". A form with four steps asks what it is, where, what it costs, and shows everything once more.
3. In step 2 he adds his hall, with 12 rows of seats. In step 4 he presses "Put on sale".
4. Later he opens the hall and draws its seat map: he drags the balcony behind the stalls and bends it.

**Meera looks after the money.** Her role is "finance".
5. She has the tabs Orders and Money, and no button to create an event. She refunds an order and looks up when the next payout goes.

**Ravi keeps an eye on it.**
6. He makes an API key for the till at the door, and reads under Activity who refunded what.

## The idea in one picture

```mermaid
flowchart TD
  frame["Dashboard frame: who is it, for which organization?"] -->|"GET /v1/account"| api
  frame --> ctx["Account with permissions"]
  ctx --> hide["Page shows what this role may do"]
  hide -->|"press"| check{"Form right?"}
  check -->|no| field["Words at the first wrong field"]
  check -->|yes| scope{"Several dates?"}
  scope -->|yes| ask["Only this date, or all?"]
  scope -->|no| send
  ask --> send["useAction sends it"]
  send --> api["API: may they? is it still the same event?"]
  api -->|"done"| ok["Toast, often with Undo"]
  api -->|"refused"| no["Reason beside the button"]
  api -->|"no answer"| unsure["We could not tell. Is a second press safe?"]
```

Two sentences hold for every page here. **The screen hides, the API refuses.** And **the screen never says "failed" when it does not know.**

## How it works, step by step

### 1. Which organization is this page for?

The address does not say it. `/dashboard/orders` looks the same for every organizer. The session in the API knows it: the row of the session has a column `active_organization_id`.

So before anything else, the frame of the dashboard asks `GET /v1/account`. The answer says who is signed in, which organization is open, and what this person may do there. From `apps/web/src/modules/dashboard/pages/dashboard-layout.tsx`, shortened:

```tsx
  return (
    // Begun anew for another person or organization, or a page would keep the rows of the one before until its own come
    <AccountContext key={personAndOrganization} value={{ account, active, reload }}>
      <Workspace theme={preferences.theme}>
        <TopBar />
        {/* ... the page */}
      </Workspace>
    </AccountContext>
  );
```

- **`getDetour`** sends somebody who is signed out to the login page, and somebody without an organization to `/welcome`.
- **`key`** is a React trick. When the key changes, React throws everything inside away and begins again. So no row of Rang Bhavan can stay on screen after Ravi opens another store.
- **Every answer is stored under person and organization** (`useOwnerQueryKey` in `apps/web/src/common/hooks/use-api-query.ts`). Two organizations never share one.
- **It asks again every 5 minutes, and when somebody comes back to the tab.** Perhaps Ravi chose another organization in a second tab.
- **Switching and logging out load the whole page anew** (`apps/web/src/modules/dashboard/hooks/use-switch-account.ts`). That is slower than changing a variable, and nothing can be forgotten.

When any question is answered with 401 or 403, all remembered answers of this person are dropped and the account is asked for again (`apps/web/src/common/components/query-provider.tsx`). That is what happens when Ravi removes somebody whose dashboard is open.

### 2. What a role sees, and why hiding protects nothing

The list of roles and permissions is one table in `packages/shared/src/constants/access.ts` ([Accounts and organizations](01-accounts-and-organizations.md)). The API sends the permissions of this person, and the pages ask `can(...)`:

| Role | Tabs besides Today and Events | Cannot do here |
|---|---|---|
| Owner | Orders, Money, Team | |
| Admin | The same | Change the bank account, make somebody an owner |
| Event manager | Orders, Money without Payouts | Refund, and so also move or cancel an event |
| Finance | Orders, Money with Payouts | Create or change events |
| Support | Orders, Money without Payouts | Create or change events, see payouts |
| Gate staff | None | Today tells them what their role is for |

Some buttons depend on the role **and** on the thing. From `apps/web/src/modules/orders/helpers/order-permissions.ts`:

```ts
  const isSold = status === ORDER_STATUS.SOLD;
  const wasPaidThroughKataar = checkoutId !== null;
  return {
    canRefund: isSold && wasPaidThroughKataar && can(PERMISSION.ORDER_REFUND),
    canCancel:
      isSold &&
      !wasPaidThroughKataar &&
      can(boxOffice ? PERMISSION.SALE_OPERATE : PERMISSION.ORDER_REFUND),
    canRetry: refundRefused && can(PERMISSION.ORDER_REFUND),
  };
```

We can only give back money that went through us. A ticket that was paid in cash at the door can be cancelled, and the cash goes back by hand.

**None of this is protection.** This code runs in the browser of the person it is about. Anybody can open the tools of the browser, change it, or send the request with another program. The API checks the permission of every request again (`docs/decisions/phase-4.md`, D11).
Hiding is kindness: nobody should press a button only to read "no". Somebody who opens a hidden page by its address reads why it is empty.

### 3. From sign-up to the first event

1. **`/signup`** asks for a name and an address, and no password. A password set before the address is proven could belong to an attacker ([chapter 1](01-accounts-and-organizations.md)).
2. **`/welcome`** asks for the name of the store and suggests its address from it. The address stays for good, because it will stand on posters. Names of our own pages, such as `explore`, are refused.
3. **Today** shows a store without events only one thing: the way to the first one. If the visitor typed the name of an event on our landing page, it already stands in the form.

These two pages are in the module `auth`. Later, **Today** (`apps/web/src/modules/dashboard/hooks/use-today.ts`) has two rhythms. The next events and the latest orders are asked for every 20 seconds, everything else every 5 minutes.
A part that this role may not see is not asked for at all. "Needs you" collects what waits for a person: refused refunds, stopped events, drafts, open invitations.

### 4. One change, from the press to "Undo"

Ravi makes Meera "admin" by mistake. This is the way of every small change (pseudocode, the real files are `team-page.tsx`, `team-messages.ts` and `team-api.ts` in `apps/web/src/modules/team`):

```
press "Change role"
  change the role, then load the team again
    worked:     "Role changed to Admin: Meera", with Undo
    refused:    "Still Finance: Meera"
    no answer:  "We could not tell whether it worked"
press "Undo"
  somebody else is signed in now?   "Not undone. Another account or organization is open now."
  Meera is not Admin any more?      "Not undone. The role is now Support: Meera"
  otherwise give her the old role back
```

`useAction` runs it, keeps the button busy, and chooses one of the three messages. How it does that is in [the website](15-website.md). What matters for organizers:

- **Undo is a second change, not a delay.** The first one is made at once, and both stand in the activity. A request that waits until the toast is gone would be lost with the tab (`docs/decisions/phase-5.md`, D19). We offer it only where the API can put back exactly what was there: a role, a removed seat map, a deleted draft, a video.
- **What takes something from somebody asks before.** A refund, a cancelled event, a revoked key: a question with the consequences, such as how many people get their money back. The keyboard starts on the button that changes nothing.
- **A repeated press must be safe.** Suppose "Put on sale" worked, but the answer got lost. Ravi presses again, and the API says "this is no draft". From `apps/web/src/modules/shows/services/shows-api.ts`:

```ts
/** Whoever asks again because an answer was lost is refused for what the first try has done. That is what they wanted, and no failure, unless sales were closed since. */
const acceptIfOnSale = (eventId: string, code: string) => async (error: unknown) => {
  const isRefusedForThis = codeOf(error) === code;
  if (!isRefusedForThis || (await fetchSetup(eventId)).status !== EVENT_STATUS.ON_SALE) {
    throw error;
  }
};
```

### 5. Forms that find what is wrong

There are two kinds of forms, and both say the problem in our words, at the field.

- **Small forms** (a name, an email, a key) use what the browser can check by itself: `required`, `type="email"`, a pattern. The browser finds the mistake and tells our field, and our field writes "Add an @, as in asha@example.com." The browser's own yellow box never comes up (`docs/decisions/phase-5.md`, D25).
- **Large forms** have checks as plain functions. Each takes what was typed and gives back a list: name of the field, words. `apps/web/src/modules/shows/helpers/time-errors.ts` is a good example. They are tested without a browser.

An error is shown only when somebody has **left** the field or tried to send the form. While you type "Mo", nobody tells you that it is too short. When you press the button, the keyboard goes to the first wrong field.
The browser never sends a form by itself, on no page. A form that was sent before our code had arrived once put a password into the address (D30, told in [the website](15-website.md)).

### 6. The big form: from nothing to a draft

`apps/web/src/modules/shows/pages/event-wizard.tsx` is the form for an event. It has four steps: Details, Venue, Tickets, Review.

- **The step is in the address** (`?step=tickets`), so the Back button goes one step back. But the address is only a wish. `findFirstUnfinishedStep` checks all steps before it, and shows the first one that is not finished.
- **The form holds text, not numbers.** A half typed price is no number yet. `apps/web/src/modules/shows/helpers/event-form.ts` turns an event into text, and `apps/web/src/modules/shows/helpers/event-body.ts` turns the finished form into the request.
- **Prices are read from the text.** "499.50" becomes 49,950 paise by moving digits, and is never a decimal number on the way. Below the field stands what Asha will pay: for ₹500 it says "Buyers pay ₹517.70".
- **The end is filled in** with three hours after the start, and marked as a guess. Later one press says "Yes, that is right".
- **Leaving asks first.** Links and closing the tab are easy to catch. Back is not, because a page cannot stop it. So `apps/web/src/modules/shows/hooks/use-leave-guard.ts` puts a second entry of the same page into the history. Back lands on that one, and we can ask.

"Put on sale" is two requests: save the draft, then publish it, with the version that came back from saving. If a colleague changed a price between the two, the second is refused. If only the second fails, Ravi lands on the page of the event and reads "Saved, but not on sale", with the reason.

### 7. After that: a page of small forms

An event on sale has no big form any more. Its page is a list of panels, and each has a small form for one thing (`apps/web/src/modules/shows/components/show-panels.tsx`). What may still change is explained in [venues and events](02-venues-and-events.md).

All small forms work the same way, so the way is written once. `editable-panel.tsx` shows the thing, or the form for it. `inline-form.tsx` has "Save" and "Cancel". `use-inline-edit.ts` puts the keyboard into the first field, and back on "Change" afterwards. A new panel only brings its fields.

**One date or all dates?** When the event has several dates, `apps/web/src/modules/shows/hooks/use-series-scope.tsx` asks after "Save": "Change only Sat 2 Jan, or all 12 coming dates?" So nobody has to know in advance that there is a choice. The change waits for the answer.
Whoever closes the question gets an `ActionCancelledError`. `useAction` knows it and says nothing: nothing was done, and nothing failed.

**The listing check** stands on the same page and in step 4. It says "4 of 7 done", and for each missing point what it would bring and one button that fixes it. It never stops a sale. A listing with a gap sells more than none (`docs/decisions/phase-5.5.md`, D22).

### 8. Dates, passes and batches

**A series** (a play on many evenings) is typed as a pattern: weekdays, first and last date, one or more times. The page says it back in a sentence: "12 dates: every Saturday, 6:00 am, from 2 January to 20 March". Each date is a chip that can be taken out.
Only the dates are sent. The API never hears of the pattern, and nothing remembers it. At most 60 dates can lie ahead.

**A season pass** is one more event in the series, with places of its own. The form opens only if every section still has places that no date sells. How both work in the API is in [dates, passes and changes](12-dates-passes-and-changes.md).

**Batches** are prices in steps: "Early bird" ₹400 for the first 100, then "Regular" ₹500. The rules for buyers are in [tickets and batches](06-tickets-and-batches.md). For the organizer the hard part is changing them during the sale:

- The API says for each batch what may still change (`mayChange`): all, only the times, number and end, or nothing. The form draws only those fields.
- Imagine that Ravi opens the form at 9:58, and "Regular" opens at 10:00. At 10:02 he presses "Save". His form still has a field for a price that buyers have already seen. `outdatedFormMessage` in `apps/web/src/modules/shows/helpers/batch-text.ts` finds this and asks him to start again.
- Before it sends, `changeBatches` asks for the event once more and compares. If a colleague changed the batches since, the change is refused. And because it sends the version of what it compared, nobody can slip in between.

### 9. The seat map editor

A venue starts as a list: "Stalls, 12 rows of 20". The editor adds where each section lies. It opens with everything arranged in rows in front of a stage, so there is something to push around (`apps/web/src/modules/shows/helpers/map-arrangement.ts`).

**The same geometry as for buyers.** Where a seat lies is worked out by `apps/web/src/common/helpers/seat-geometry.ts`, here and on the buyer's page ([the buyer's pages](16-buyer-pages.md) shows the formula). So the two pictures agree, because there is only one formula.

**Another way to draw.** The buyer's map paints 50,000 seats one by one, with PixiJS. The editor does not need single seats: Ravi moves sections. So it uses SVG, and a row is **one** line. Dashes turn it into seats (`apps/web/src/modules/shows/venue-map.css`, `stroke-dasharray: 0.66 0.34`).
One unit on the map is one seat wide. A dash of 0.66 and a gap of 0.34 make 1, so each seat is one dash. A ground of 50,000 seats is 72 sections with a line for each row. `SectionPlate` in `apps/web/src/modules/shows/components/map-parts.tsx` is wrapped in `memo`, so while one section is dragged, only that one is drawn again (`docs/decisions/phase-4.md`, D38).

**Undo in the drawing.** A drawing is never changed in place. Each step gives a new one, and the list of the last 100 is the memory. From `apps/web/src/modules/shows/hooks/use-drawing.ts`:

```ts
  const change = (drawing: MapDrawing, what: string) => {
    setDraggedDrawing(null);
    setSteps((before) => {
      const continuesLastStep = before.length > 1 && before.at(-1)!.what === what;
      const stepsToKeep = continuesLastStep ? before.slice(0, -1) : before.slice(-MAX_UNDO_STEPS);
      return [...stepsToKeep, { drawing, what }];
    });
  };
```

`what` is a name such as `turn <section>`. Pushing the slider from 0 to 30 degrees gives thirty changes with the same name, and they become one step. While something is dragged, the drawing is kept beside the list, and becomes a step when the finger lifts.

- **Everything has a field too.** Turn, bend, place and size can be typed or moved with sliders. The arrow keys move a section by half a seat, with Shift by 5. So the editor works without a mouse.
- **Bend is an angle.** The API stores a radius, and nobody can picture a radius of 43 seats. "Bend 60°" means: the longest row covers a sixth of a circle.
- **Sections on top of each other are a warning.** A balcony above the stalls is real. Only the organizer knows.
- **The map can change after sales began, the seats cannot.** A ticket is for "Stalls, B12", and that stays the same wherever the stalls are drawn. Buyers see a new map within five minutes.

### 10. Orders

The filters are in the address: event, status, days, words. So Meera can send a colleague a link to "refused refunds of this event". The days are days in her own time zone, and the page turns them into moments for the API.

The list lives, and still holds still (`apps/web/src/modules/orders/hooks/use-live-orders.ts`). At the top, new orders appear every 15 seconds. As soon as Meera scrolls, searches or loads more, the rows stop moving, and a button says "3 new orders". A list that jumps while you read a phone number from it is worse than an old one.

A refund is a request that somebody else finishes. Meera presses "Refund", the API writes it down, and the payment company sends the money. While it is on its way, the page asks every 5 seconds. If the company refuses, a warning stays with "Try again". That is a **new attempt** with a new name, because the same name would get the same refusal (`docs/decisions/phase-4.md`, D25).

### 11. Money

No page here calculates money. The sums come from the ledger in the API ([Money](05-money.md)). The pages explain them.

- **Earned:** what was sold, refunded, charged and is left, for each currency and each event.
- **Payouts** answers one question: why is my money not here yet? `apps/web/src/modules/money/helpers/payout-summary.ts` has a sentence for each reason: no bank account, details are being checked, the bank account is new (24 hours of rest), less than ₹100 is due, or the first event ended less than 2 days ago.
- **Bank details:** only an owner sees the form. The account number is typed twice. PAN (the Indian tax number) and account number go to Razorpay, and we keep only the last 4 digits (D27). If the answer is lost, the page sends the owner to look first, because a second try with other details would be refused.
- **Sales report:** days are days in India, for every store (D29). Up to 92 days are drawn day by day, longer periods by week. The strokes can be read with the arrow keys, and there is a table below them.
- **The file of all orders** is fetched whole before it is saved. If the connection breaks, Meera gets an error and not half a list. She is told that it holds names, and the download stands in the activity.

### 12. Team, keys, webhooks and activity

**Team:** an invitation works for 2 days. Only an owner can choose the role "owner". A role is chosen first and changed by a button. With the arrow keys you pass every role in the list, and each would have been given for a moment.

**API keys:** the key is shown once, in a box with "Copy". Afterwards the list has only its name. If the answer to "create" is lost, a key exists that nobody has seen. The page says so: revoke the one you do not know, and make a new one.

**Webhooks** tell the organizer's software about each sale ([events, mails and webhooks](10-events-mails-webhooks.md)). The page shows what was sent, what came back, and "Send again". After somebody pressed "Send a test", it asks every 3 seconds for half a minute, because somebody is watching.

**Activity** turns the audit log into sentences: "**Meera** refunded ₹517.70 on order 7F3K2M9Q". The sentences are in `apps/web/src/modules/settings/helpers/activity-sentences.ts`, in a `Readonly<Record<AuditAction, SentenceWriter>>`: one function for each kind of entry.
`AuditAction` is the list of all actions, shared with the API. Whoever adds an action there and forgets the sentence cannot build the website. Sales are left out at first: one flash sale writes ten thousand entries between two changes of a role (D30).

### 13. The description of the API

`/docs` is public. The server of the website asks the API for its own description, `GET /v1/openapi.json` (**OpenAPI** is a standard form for that), and `apps/web/src/modules/docs/helpers/reference.ts` turns it into groups, calls and fields with words such as "whole number, 1 to 10".
Nobody writes this list by hand. In the API, the compiler checks that the description fits what each route really returns, and a test fails for a route without one (`docs/decisions/phase-4.md`, D34). Only five guides around it are written by people: start, errors, never twice, lists and money, webhooks.

## The data

This part of Kataar has no tables of its own. It matters where each thing is remembered:

| What | Where | Why there |
|---|---|---|
| Which organization is open | `active_organization_id` in the session, in the API | Every request needs it, and the browser must not decide it |
| What this person may do | The answer of `GET /v1/account`, asked again every 5 minutes | The API works it out from the role |
| Filters, step of the form, period of a report | The address of the page | Back works, and a link shows the same |
| What was typed | The memory of the open page | Never stored. That is why leaving asks first |
| What became of saving, for the next page | The memory of the tab (`save-outcome.ts`) | In the address it would come back with every reload |
| The version of the event a form was opened with | In the form, sent with the change | The API refuses a change that is based on something old |

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| Ravi removes somebody whose dashboard is open | Their next request is refused, remembered answers are dropped, and they choose another organization or name a store of their own | `apps/web/src/common/components/query-provider.tsx`, `apps/web/src/modules/dashboard/components/choose-organization.tsx` |
| Another organization was chosen in a second tab | The first tab notices when somebody comes back to it, or after 5 minutes, and begins anew | `apps/web/src/modules/dashboard/pages/dashboard-layout.tsx` |
| The answer to "Save as draft" is lost | "We could not tell whether it was saved. Look under Drafts before you try again." A second press could make a second draft | `apps/web/src/modules/shows/helpers/show-messages.ts` |
| Two people change one draft | The second one is refused: the version is an old one | `apps/web/src/modules/shows/hooks/use-save-event.ts` |
| A batch opens while its form is open | The form is refused with the reason, and what Ravi typed stays on screen | `apps/web/src/modules/shows/helpers/batch-text.ts` |
| The start time passes while Ravi types | The check runs again when he saves, and leads back to step 1. The clock of the API counts | `apps/web/src/modules/shows/hooks/use-wizard-steps.ts` |
| One part of Today does not load | The others stand. One message names what is missing, with one "Try again" | `apps/web/src/modules/dashboard/components/failed-blocks.tsx` |
| A newer API sends an activity that this page does not know | Its raw name is shown | `apps/web/src/modules/settings/helpers/activity-text.ts` |

## Why this way, and not the popular other way

**The organization in the address,** `/dashboard/rang-bhavan/orders`. Many products do this. *Good:* two tabs can show two organizers, and a link says whose page it is. *Why not:* every route of the API would need it too, and most people belong to one organization.
*When we would:* when agencies run several organizers side by side (`docs/decisions/phase-4.md`, D5).

**A form library, such as React Hook Form, with a schema.** *Good:* less code for each field, and everybody knows it. *What we have instead:* plain functions that take the form and give back errors. They need no library to be tested, and they can compare any field with any other, such as the end of a batch with the end of sales. We did not write down a reason.

**The buyer's PixiJS map in the editor as well.** *Good:* one way to draw. *Why not:* with SVG each section is a part of the page. It gets presses, colours and a sharp edge at every size from the browser. PixiJS pays off when thousands of single seats change colour (D38).

**Pages with numbers, or a list that loads for ever.** With numbers, a row moves to another page while somebody reads. A list without an end never lets you reach the foot of the page. So the next rows come by themselves twice, then a button asks (D27).

**A ticket type for each batch.** *Good:* no new idea needed. *Why not:* the seat map would have to be priced again in the middle of a sale (`docs/decisions/phase-5.5.md`, D2).

**An API description made from decorators,** as NestJS offers. *Good:* it stands beside the code. *Why not:* it says nothing about the answers (`docs/decisions/phase-4.md`, D34).

## Limits today

- **Two windows with two organizations** can differ for up to 5 minutes. The name of the organization is always on screen.
- **Two people who draw the same map:** the last one to save wins. The activity shows both.
- **Undo has a small gap.** Between its look ("is she still admin?") and the change, somebody else could change the role. The note `ponytail:` in `team-api.ts` says so. It ends when the API takes the old role with the request. Putting a map back has the same gap.
- **"Put on sale" on a draft's own page sends no version.** It publishes what is saved at that moment. Several drafts of a series also go on sale from there, and only the version of the open one can be checked. A colleague's change to another date goes along unseen.
- **The form makes venues in India only,** with at most 20 sections and rows named A, B, C. The API takes more.
- **One status without dates is slow** in a very large list of orders: 1.9 seconds with 200,000 orders on a laptop. With no filter it takes 8 ms (`docs/decisions/phase-5.5.md`, D27).
- **The editor, and everything else, was tried in Chrome.** A real screen reader is still missing.

## Questions you may be asked

**1. How does the dashboard know what to show me?**
It asks the API once who I am, which organization is open, and what I may do there. The answer is a list of permissions, not a role name. Every page then asks "can they refund?" and never "is this an admin?". So a new role needs no change in the pages.

**2. If the button is hidden, why check again in the API?**
Because the page runs on the computer of the person we want to stop. They can change the page or send the request without it. The API checks every request. Hiding only saves people from pressing something that answers "no".

**3. How do you stop two people from overwriting each other?**
Every event has a version, which is a fingerprint of its content. The form sends back the one it was opened with. If the event is different by now, the API answers 409, and the person is told that somebody changed it. We do not lock the event while a form is open, because nobody can say whether somebody still sits at an open form.

**4. Why is the editor SVG and the buyer's map not?**
They have different jobs. A buyer looks at single seats, and thousands of them change colour in a second, which is work for the graphics card. An organizer moves whole sections, and there are 72 of them in a ground of 50,000 seats. With SVG each is a normal part of the page, and a row is one dashed line. Both take the positions from the same function, so they cannot disagree.

**5. How would you build Undo for something like a role change?**
As a second change, not as a delay. The role is changed at once. Undo first looks whether it is still what we made it, then sets the old one. If somebody else changed it in between, it says so and does nothing. For things that cannot be put back, such as a refund, we ask before.

**6. An organizer has a form open while the thing it changes moves on. How do you handle that?**
That happens with batches: one opens at ten, and the form was opened at two minutes to ten. We keep what the form was opened with, and compare it with what the API says now. If less may change than before, we refuse and say why, and what was typed stays on screen. The API checks the same again, because our comparison is a moment old.

**7. How do you keep the public documentation of the API true?**
The description is code, and the compiler compares it with what each route returns. A test fails if a route is not described. The page only draws that description, so there is no second text that can get old. What is not checked are limits such as the longest name, which are typed in two places.

## Read the code in this order

1. `apps/web/src/modules/dashboard/pages/dashboard-layout.tsx`: who is it, and for which organization. Everything else stands inside.
2. `apps/web/src/modules/team/pages/team-page.tsx`: a small page with everything in it: permission, list, change, Undo.
3. `apps/web/src/common/hooks/use-action.ts`: what happens between the press and the message.
4. `apps/web/src/modules/shows/pages/event-wizard.tsx`: the big form, and how its parts are split.
5. `apps/web/src/modules/shows/helpers/event-errors.ts`: the checks of each step, as plain functions.
6. `apps/web/src/modules/shows/services/shows-api.ts`: how a repeated or outdated change is recognized.
7. `apps/web/src/modules/shows/components/map-editor.tsx`, then `apps/web/src/modules/shows/hooks/use-drawing-gestures.ts`: the editor.
8. `apps/web/src/modules/orders/hooks/use-live-orders.ts`: a list that lives without jumping.
9. `apps/web/src/modules/settings/helpers/activity-sentences.ts`: how a type makes sure that nothing is forgotten.

Every file of these folders is listed in [the map of the organizer's pages](../files/web-organizers.md).
