# Product proposal: what to build next, and how it should look

Written 2026-12-23. A proposal, not a decision: nothing here is approved, and no code was changed. Phase numbers follow
`PLAN.md` as it stood that day (Phase 4 is the organizer app, Phase 5 is Gate and Shield).

**How to read the evidence.** *Source* means a page listed at the end. *Code* means it was checked in this repository.
*Assumption* means nobody has proved it yet, including me. No organizer or buyer was interviewed for this.

## 1. The short version

Kataar already has the hard part: it does not sell a seat twice, and the money adds up. Buyers never see that. What they
remember is the panic before the sale, collecting money from friends, and the gate. So the three things to build are:

1. **Ready check.** Do the slow steps days before the sale. The organizer sees demand before selling anything.
2. **Hold together, pay apart.** One person holds four seats, each friend pays for their own.
3. **No signal ticket.** The ticket works at the gate with no network on either side.

They cover before, during and after the sale, each builds on something Kataar already does, and each gives the organizer
a reason to choose Kataar as well as the buyer a reason to like it.

## 2. The problems, from start to finish

### Buyers

| Moment | What goes wrong | How we know |
|---|---|---|
| Before the sale | Nothing to do but wait and refresh. People then sign in, find the show and choose seats in the same minute as everyone else | Source [1]: a fan was logged out as the sale opened. Code: signing in needs an emailed code unless a passkey was added |
| In the queue | The price is a surprise at the end | Source [2]: the UK regulator found Ticketmaster fans were not told prices while they queued |
| Choosing | A group wants seats together, and one person must decide for all | Source [3] |
| Paying | One person pays for everyone and chases the money | Source [3] |
| Paying by UPI | The bank says paid, the app says failed. People pay again, or lose trust | Source [4], one complaint about a film booking. Source [5] tells people not to retry |
| After buying | Plans change, and the only way out is a tout or a WhatsApp group | Source [6]: resale far above face value. Source [7]: fake tickets |
| At the gate | No network, unclear gates, slow scanning | Sources [8], [9]. That buyers cannot load a ticket for lack of signal is an assumption, though a common one |

### Organizers

| Moment | What goes wrong | How we know |
|---|---|---|
| Set up | They guess prices and capacity, and learn demand only when it is too late to add a night | Assumption |
| Set up | Seats for sponsors, artists, press and officials are tracked in a spreadsheet | Assumption, worth checking first in interviews |
| Sale day | They cannot tell "slow" from "broken", and the phone does not stop | Assumption |
| Show day | Everyone arrives at once and the gate falls behind | Source [8]: organizers blamed arrivals bunched into a short window |
| After | When will the money come, and what was taken from it? | Source [10] on fees of about 12%, one artist's figure. Payout dates are an assumption: I found only claims by competitors |

## 3. How others handle it

| Product | Worth learning from | Worth avoiding |
|---|---|---|
| BookMyShow | Reach, and a queue people know | Fans logged out at the front, and nobody able to show the queue was fair [1] |
| District (Zomato) | Resale inside the app: the old ticket is cancelled and a new one issued [11] | Resale was allowed at up to twice the current price when it launched [11]. That makes the platform part of the markup |
| DICE | Returned tickets go to a waiting list, and the organizer decides whether to use it [12] | A return is not a promise of a refund, so the wording must be plain |
| Ticketmaster | It now promises price ranges at the start of the queue and 24 hours' notice of tiered prices, in the UK [2] | Labels that suggest a better seat when it is the same one [2] |
| Luma | Messages by WhatsApp where SMS does not reach, and the guest controls the channel [13] | It is built for guest lists, not for a rush |
| Festicket, UK arenas | A group order where each person pays their part [14], [15] | Older examples. I could not confirm that either still runs |

## 4. Ranked ideas

Effort: **S** is days, **M** is one to two modules, **L** is a phase of its own. It is judged from the code as it is now.

| # | Idea | For | Effort | Phase |
|---|---|---|---|---|
| 1 | Ready check | Both | M | 4 part 2, before the waiting room |
| 2 | Hold together, pay apart | Buyers | M | 4, after part 2 |
| 3 | No signal ticket | Both | M | Decide now, build before the Phase 6 scanner |
| 4 | Where is my money | Buyers | S | 4 part 2 |
| 5 | Find four together | Buyers | M | 4 part 2 or early 5 |
| 6 | Kept seats and guest list | Organizers | M | 4 part 2 |
| 7 | Next in line | Both | M | 6, before resale |
| 8 | Show day card | Both | S | 4 part 2 |
| 9 | Money as a receipt | Organizers | S to M | 4 part 3 |
| 10 | The whole price, early | Buyers | S | 4 part 2, then 5 |
| 11 | Public sale report | Both | S | 5 |
| 12 | Sale rehearsal | Organizers | L | After 5 |

### 1. Ready check
- **Problem:** buyers do every slow step in the worst minute. Organizers set prices blind.
- **Idea:** a show can be announced before it goes on sale. Its page counts down and lists what is left to do: sign in, add
  a passkey, choose a first and second place. When the sale opens the page goes straight to that plan. The organizer sees
  how many people are ready and what they want.
- **Evidence:** source [1]. Decision D1 in `docs/decisions/phase-3.md` already says the store should ask people to sign in early.
  That demand data changes what organizers do is an assumption.
- **Effort M:** today publishing a show puts it on sale at once, and there is no sale opening time (code). It needs that time,
  enforced by the API when seats are held, a saved plan per buyer, a page state and a reminder email.
- **Overlap with the plan:** the pre-queue and on-sale settings are planned. The checklist, the plan and the demand view are new. The
  opening time should move here from Phase 5.
- **Risk:** people think being ready moves them up the line. The page must say it does not. People may also save plans they do
  not mean, so demand is a hint and never a forecast.
- **Measure:** share of buyers signed in before opening; time from opening to first hold, ready against not ready; organizers who
  change a price, a limit or a date after seeing demand.

### 2. Hold together, pay apart
- **Problem:** one person pays for everybody, or the group loses the seats while it decides.
- **Idea:** after holding seats, send a link. Each friend takes a seat, pays for it and gets the ticket on their own phone. The
  clock does not restart. Unpaid seats go back on sale, and the first person can pay for them instead.
- **Evidence:** sources [3], [14], [15]. That Indian groups would share it on WhatsApp is an assumption.
- **Effort M:** when the link is shared, the hold is split into one hold per seat with the same expiry, and each friend claims one.
  Checkout, booking, tickets, ledger and refunds then work as they do now, because each already belongs to one hold. A hold
  with a payment already open cannot be split.
- **Side benefit:** every person at the gate has their own ticket, so fewer people wait for the friend with all four. Limits per
  person become more honest too.
- **Risk:** holds become a way to keep seats off sale. The clock never restarts, and organizers can turn it off for a show. The
  second risk is an awkward gap when one friend does not pay, so say clearly what happens to that seat.
- **Measure:** share of orders that use it; share of split seats paid in time, against normal holds; new buyer accounts from links.

### 3. No signal ticket
- **Problem:** entry codes come from the server ten at a time, five minutes' worth, and the wallet needs the network to open
  (code). A phone that reaches the gate with no signal has nothing to show. The planned scanner works offline, but the ticket does not.
- **Idea:** opening a ticket creates a key on that phone which cannot be copied out through the browser. The server signs "this
  ticket belongs to this key". From then on the phone makes its own changing code, and the scanner checks both signatures offline.
- **Evidence:** source [9] on network trouble at an older show, source [8] on gate delays. Attendees at a December 2026 show said
  scanners stopped working [16]; that is their claim, not a finding.
- **Effort M:** the code starts with a version byte, so a second format fits beside the first. The work is the page that opens offline,
  moving a ticket to another phone, and a fallback to today's codes.
- **Why now:** it changes what a scanner must read. It costs little before the scanner exists and much more after.
- **Risk:** three things to test before promising it.
  - The code gets denser: about 65 squares across against 49 today, estimated with the library the store uses.
  - Safari may clear a site's stored data after seven days of use without a visit [17]. So ask people to open the ticket on the day, and
    keep the server's codes as a fallback.
  - A phone with a flat battery still needs a help desk.
- **Measure:** share of tickets saved to a phone before doors open; share of scans that worked with no network; manual checks per show.

### 4. Where is my money
- **Problem:** a payment is slow or arrives late, and the buyer cannot tell whether to pay again.
- **Idea:** one page per order that says what Kataar knows: not received, received, going back. It says "do not pay again" when that is
  true, and shows the refund with its bank reference and expected date. It stays in the account.
- **Evidence:** sources [4], [5]. Checkout already knows these states, but the refund message is lost when the page is closed (code).
- **Effort S.** **Risk:** promising a date the bank misses, so give a range and its source.
- **Measure:** second payments for one hold; support contacts about payments. **Phase:** 4 part 2, with orders and refunds.

### 5. Find four together
- **Problem:** choosing single seats on a small screen is slow, and others take them meanwhile. D13 accepts that this happens.
- **Idea:** "4 together, up to ₹2,000". The server finds and holds the best block in one step. The map stays for those who want it.
- **Evidence:** assumption, though common in ticketing. **Effort M:** the hold code exists; finding neighbouring seats under load is new.
- **Risk:** everyone is sent to the same block, so spread the choices. **Measure:** refused holds per completed order; time to hold.
- **Phase:** 4 part 2 or early 5. Ready check is much better with it, and works without it by opening the chosen section.

### 6. Kept seats and guest list
- **Problem:** organizers keep seats for sponsors, artists, press and officials, and need free tickets with names.
- **Idea:** mark seats as kept, with a reason and a release date. Send some as named free tickets. Release the rest in one click.
- **Evidence:** assumption, and the first thing to ask in interviews. Seats today are only available, held or sold (code).
- **Effort M:** an organizer can already hold and confirm without payment, but a hold expires within an hour at most.
- **Risk:** kept seats sold on the side. Every change goes in the audit log, and the public report (idea 11) shows the total.
- **Measure:** shows using it; kept seats released before the show. **Phase:** 4 part 2, because it belongs on the seat map editor.

### 7. Next in line
- **Problem:** a sold out show has empty seats, and buyers who cannot go turn to touts.
- **Idea:** give a ticket back, and it is offered to the next person at the price paid. The refund happens when it sells.
- **Evidence:** source [12]. **Effort M:** refunds and reselling a returned seat exist; the list and timed offers are new.
- **Overlap with the plan:** Phase 6 has face-value resale. This changes its shape: buyers return to a list and never meet or set a price.
- **Risk:** people think a return is a refund. Say "you are paid when it sells". **Measure:** returned tickets sold; empty seats at the gate.

### 8. Show day card
- **Problem:** a show has a name, a start time and a venue name. There is no address, door time, gate, age limit or contact (code).
- **Idea:** add those fields, show them on the event page and the ticket, and email them on the morning of the show. WhatsApp follows when the
  planned notification work reaches it.
- **Evidence:** source [10]: a concertgoer describes no map or directions to the gates. **Effort S** for fields, page and email.
- **Risk:** wrong details are worse than none, so changes after sale must notify buyers. **Measure:** opens on show day; "where do I go" contacts.

### 9. Money as a receipt
- **Problem:** organizers want to know what was taken and when the rest arrives.
- **Idea:** a statement per show: sales, fee, GST on the fee, refunds, what is yours, and the date it reaches the bank. Every line opens to
  the orders behind it. No chart.
- **Evidence:** partly source [10]; the rest is an assumption. **Effort S to M:** the ledger has the figures; payouts are planned already.
- **Overlap with the plan:** this is a shape for the planned payouts and reports, not a new module.
- **Risk:** promising a payout date the provider cannot keep. **Measure:** payout questions per show; organizers who run a second show.

### 10. The whole price, early
- **Idea:** show the full price from the first screen, say that nothing is added, and later show prices and what is left inside the queue.
- **Evidence:** source [2]. Buyers pay a booking fee since 2026-12-25 (the owner's decision), so every price has it in it from the first screen on (`docs/decisions/phase-5.md`, D36).
- **Effort S.** **Risk:** a price without the fee somewhere. **Measure:** drop-off between price and payment.
- **Phase:** wording in 4 part 2, prices in the queue with Phase 5.

### 11. Public sale report
- **Idea:** the fairness report is planned for Phase 5. Give it a public page the organizer can share: seats on sale, seats kept back, how long people
  waited, tickets per person.
- **Evidence:** source [1] shows how little trust there is when nobody can check. That a report repairs it is an assumption.
- **Effort S** once the report exists. **Risk:** it embarrasses an organizer, so they choose to publish it before the sale, not after.
- **Measure:** reports published; visits to them.

### 12. Sale rehearsal
- **Idea:** an organizer runs a pretend sale of their real show with made-up buyers, sees the live screen move, and finds mistakes in limits and prices.
- **Evidence:** assumption. **Effort L:** it needs a copy of a show kept fully apart from real stock and money.
- **Risk:** test data near real sales. **Measure:** mistakes fixed after a rehearsal. **Phase:** after 5, when the live screen and queue exist.

## 5. Why these three first

- **Ready check** solves the organizer's problem and the buyer's with the same screen. It also takes work out of the first minute, which
  helps the waiting room that follows. Without a sale opening time, Kataar cannot really run a flash sale.
- **Hold together, pay apart** is the one people will tell friends about, because using it means sending it to them. The code
  is ready for it: one hold already leads to one payment and its own tickets.
- **No signal ticket** is a promise that is easy to say and easy to check. It is third only because nobody can use it before there is a scanner. The
  format decision should not wait.

**Order of work:** the sale opening time and show day fields go into part 2 of the organizer app, since both live on the event form. Ready check comes
next, then hold together. Agree the ticket format on paper before Phase 6.

**Before building:** talk to about five organizers and ten buyers who bought in a group recently. Ask organizers about kept seats and payout dates first,
because those are my weakest assumptions.

## 6. Considered and rejected

| Idea | Why not |
|---|---|
| Prices that rise with demand | It breaks the fairness promise, and buyers hate finding out late |
| Resale above face value | It makes Kataar earn from what it exists to stop |
| Paying to skip the queue | The same problem in another form |
| A city guide to all events | **Overruled on 2026-12-23:** the owner wants buyers to see every store's events after they log in, with search and filters. It is `/explore`, see `docs/product-flows.md`. The risk remains: it competes with District and with our own organizers for the same buyer |
| Points and rewards | No repeat habit to reward yet, and it adds a liability to the ledger |
| Face recognition at the gate | Sensitive data with heavy duties under the DPDP Act, for a problem that a good code solves |
| Blocking money before the sale with UPI Reserve Pay | Tempting, but providers describe different limits [18], and it takes money from people who may get nothing. Look again after Phase 5 |
| A native app first | The web app can hold an offline ticket. Look again if tests on iPhones fail |
| Generated event descriptions | Not a problem anyone described. Doors, gate and address matter more |

## 7. Design critique of the site today

Seen on the running demo on 2026-12-23, at 390 and 1440 pixels wide: landing, store, one event and sign-in. Checkout and tickets need a
purchase, so they were judged from the code only.

**Keep:** the posters, the ticket, the big serif type, the line of strokes that counts down, pink for one action only. It does not look like
anybody else, and the landing page shows the product instead of describing it.

| # | What is wrong | Fix |
|---|---|---|
| 1 | The event page asks for sign-in before anything else, in the brightest block on the page. The map below looks usable and is not | Let people choose first, and ask for sign-in at "Hold". The seats are held after sign-in, as now. D1 stays true |
| 2 | On a phone the poster, name and date fill the first screen. The map starts well below it | Cut the poster to about 13rem on phones and put date and venue on one line |
| 3 | Section names cover a large part of the map on a phone, so free seats are hidden | Before zooming, show one name per price. Show section names after the first zoom |
| 4 | Sections that share a price repeat the same row: Stalls left, centre and right, then Circle left and right | Group by price: "Stalls ₹1,800", then three small choices with what is left |
| 5 | Some seats overlap where the stalls meet, because the demo's sections are wider than the angle between them | Fix the demo in `apps/web/demo/shows.ts`, and have the seat map editor warn when sections overlap |
| 6 | The event page never says what the show is, when doors open, where it is or who to contact | Idea 8 |
| 7 | At 1440 pixels the right column is empty after the poster | Keep the poster small and make it the running order: what you chose, the total, the button |
| 8 | On a phone the first store poster takes the whole screen, so nothing suggests there are more shows | Use a slightly shorter poster so the next title shows |
| 9 | Two shows in the demo got the same poster drawing, and it looks like a mistake | Choose the drawing by position in the store as well as by id, or let organizers pick one of the seven |
| 10 | The landing page speaks to organizers but its only way forward is a demo | When sign-up exists, make "Put it on sale" keep the show's name and lead to it |
| 11 | "Only 12 left" uses the same pink as the buyer's own seats and the main button | Use the amber alert colour, so pink means yours or act |
| 12 | All copy is in English | Keep it, but check that Hindi event names fit the posters. The display font has the letters; the text font is loaded for Latin only |

## 8. Direction for the organizer app: house lights on

The store is dark because the audience sits in the dark. Backstage, the lights are on. Same type, same ink, same strokes, the other side of the curtain.

- **Layout:** a 56 px top bar with the organizer's name, five words (Today, Shows, Orders, Money, People) and one search box. No icon sidebar. Below it,
  white sheets on cool grey: a wide column for work and a 320 px column for money and recent events. On a phone it is one column in the order
  live sale, needs you, shows, money.
- **Home answers three questions:** is a sale running, what needs me, how is each show doing. It has no greeting and no row of number cards.
- **Type:** Anek Latin at 15 px, 13 px for table headings, figures lined up. Rozha One appears in two places only: the organizer's name and the live number.
- **Colour:** ground `#eeebf0`, sheets white, ink `#0a090b`, quiet text `#645d68`, rules `#d9d5dc`. Pink means held or live and nothing else; on white it is
  darkened to `#e01e63`. A show's poster is its only other colour, as a 32 px chip that helps the eye find a row.
- **Density:** rows of about 55 px with two lines of text, thin rules, 6 px corners, no shadows. The raised button appears once per screen; everything else is
  an underlined word.
- **Signature, the house line:** each show is one line of strokes. Tall is paid, pink is being paid for, short is free. It is the store's queue motif used as the
  chart, and it reads the same on home, in lists, in the live screen and at the gate. The numbers always stand beside it.
- **Live means dark:** a running sale is a black band across the page, and the live sale screen is fully dark. The change of light says that this is real.
- **Money** looks like a receipt with a dashed line above the total.
- **Motion:** strokes change when a seat does. Nothing else moves.
- **Words:** "Hold ran out, 2 places back", not "Inventory released". Each item in "Needs you" ends in the action that clears it.

The app will offer light, dark and system. Design light first and make it the default. The dark theme should reuse the store's colours.

Mockups of the top three and the organizer home were made as one page, `product-mockups.html`, kept outside the repository. People, sales and prices in it are made
up. It shows idea 1 together with idea 5, which can follow later.

## 9. What this changes in part 1, now being built

1. **Gate staff per show, with an end date.** The role covers the whole organization today. Gate staff are often hired for one night. Leave room for a member to be tied to
   shows and to expire, even if the screen comes later.
2. **Joining must work on a shared phone.** Plan for an invite by link or QR code that opens only the scan screen.
3. **Support can refund any amount.** Consider separate permissions to ask for a refund and to approve it. "Needs you" on the home screen depends on that difference.
4. **The organization needs more than a name:** a support email or phone shown to buyers, and later a legal name and GSTIN for payouts.
5. **Build the shell as in section 8,** with room for search from the start, and default the theme to light.
6. **Buyers need a first name** for shared holds. Ask when they first share or claim a seat, not at sign-up.

## 10. What I could not verify

- District's app was not used, and its resale rules are from its 2024 launch. They may have changed.
- Some pages refused to open or no longer exist. Those marked "search summary" below were read only as summaries in search results.
- No reliable source was found on when Indian platforms pay organizers, or on tickets that failed to load for lack of signal.
- Nothing was tested on real phones: neither the denser code nor stored data on iPhones.
- Effort is judged from reading the code, not from a trial build.

## Sources

Read in full, or through a summary of the page itself:

1. Coldplay on-sale and trust in the queue: https://news.pollstar.com/2024/10/15/its-become-a-joke-coldplay-onsale-exposes-issues-with-indias-ticketing-systems/
2. UK regulator on Ticketmaster and Oasis: https://www.gov.uk/government/news/cma-secures-changes-from-ticketmaster-following-oasis-tickets-investigation
3. Group buying problems, by a reseller: https://newsroom.stubhub.com/2026/07/30/group-ticket-buying-how-to-coordinate-friends-and-payments/
4. One customer's complaint, paid but not booked: https://voxya.com/consumer-complaints/refund-money/244856
10. Problems at Indian concerts, and fees: https://www.outlookbusiness.com/explainers/indias-love-for-live-concerts-still-faces-operational-hurdles

Search summary only:

5. Why not to retry a UPI payment: https://paytm.com/blog/payments/don-double-tap-retrying-failed-but-debited-payment/
6. Resale prices and raids: https://www.siasat.com/coldplay-diljeet-concerts-ed-raids-in-5-cities-against-ticket-black-marketeers-3120434
7. Fake tickets in Delhi: https://www.tribuneindia.com/news/delhi/btech-dropout-sells-fake-tickets-of-diljit-dosanjhs-concert-held
8. Entry delays in Delhi, the organizer's account: https://loudest.in/news/team-innovation-issues-statement-clarifying-entry-delays-at-karan-aujlas-new-delhi-concert-19288.html
9. Network and payment trouble at a Mumbai show: https://www.businessinsider.in/india/news/bookmyshow-and-phonepe-earn-fans-wrath-at-u2-the-joshua-tree-concert-in-mumbai/articleshow/72755439.cms
11. Zomato's resale feature: https://inc42.com/buzz/zomatos-book-now-sell-anytime-feature-goes-live
12. DICE waiting list: https://dicefm.zendesk.com/hc/en-gb/articles/4409662022289-How-the-Wait-List-queue-works and https://dice.fm/blog/identify-fan-demand-with-the-waiting-list
13. Luma messages: https://help.luma.com/p/sms-whatsapp-messages
14. Festicket group payments: https://ticketnews.com/2019/09/festicket-launches-pay-with-friends-allowing-split-payments
15. UK arenas group booking: https://www.thebusinessdesk.com/westmidlands/news/2019070-arenas-agree-uk-first-social-group-booking
16. Attendee claims about a Gurugram show: https://www.newsbytesapp.com/news/entertainment/fred-agains-gurugram-debut-hit-by-ticketing-chaos-and-traffic/tldr
17. Safari and stored data: https://bugs.webkit.org/show_bug.cgi?id=209501
18. UPI Reserve Pay: https://www.cashfree.com/docs/payments/upi-reserve-pay/upi-reserve-pay and https://docs.payu.in/docs/upi-reserve-pay
