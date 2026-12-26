# Files: selling, in the API

The six modules that take a seat, take the money and make the ticket: `inventory`, `checkout`, `payments`, `ledger`, `payouts` and `tickets`. All of them are in `apps/api/src/modules/`.

Tests are not in these tables. A unit test stands in a `__test__` folder beside the file that it is about. Tests that need a real database are in `apps/api/test/`.

The chapters that explain how these files work together: [Holding seats](../features/03-holding-seats.md), [Checkout and payments](../features/04-checkout-and-payments.md), [Money](../features/05-money.md),
[Tickets and batches](../features/06-tickets-and-batches.md).

## inventory

Knows which seats and standing places exist for an event, who holds them and who has bought them. This is where overselling is made impossible.
Open `services/place-hold.ts` first: it is the one transaction that everything else in this module serves.

### `apps/api/src/modules/inventory/`

| File | What it does |
|---|---|
| `inventory.module.ts` | Puts the module together, and lets other modules use its services for holds, bookings, stock and live seats. |

### `apps/api/src/modules/inventory/constants/`

| File | What it does |
|---|---|
| `inventory.ts` | The fixed words of this module: how to choose a bucket, what held tickets become, and whether a seat in the live map is free. |

### `apps/api/src/modules/inventory/controllers/`

| File | What it does |
|---|---|
| `event-inventory.controller.ts` | Routes under one event for organizers and API keys: what is free, the seats of a section, and placing a hold. |
| `holds.controller.ts` | Routes for a hold that exists: confirm it at the box office or let it go. Also cancels an order that was paid outside Kataar. |

### `apps/api/src/modules/inventory/domain/`

| File | What it does |
|---|---|
| `batches.ts` | Rules for batches while people buy: which one sells, whether the price is higher than the buyer has seen, and what an organizer may still change. |
| `box-office.ts` | What was paid at the till, and why an order that was paid through Kataar cannot be cancelled by hand. |
| `buyer-limits.ts` | How many tickets one person may have, one purchase for each turn in the waiting room, and at most ten unpaid holds. |
| `ga-buckets.ts` | Splits the number of standing places into buckets, resizes them, and spreads one order over several of them. |
| `hold-lifecycle.ts` | Yes-or-no rules around a hold: is the seat free, is the event on sale, may this hold be confirmed or let go. |
| `hold-request.ts` | Checks a request for a hold and sorts its seats, so that every transaction locks them in the same order. |
| `pricing.ts` | Adds up what a hold costs, with the booking fee for buyers and without it for organizers. |
| `sales-windows.ts` | Works out from the batches when an event sells something, and which opening the waiting room draws for. |

### `apps/api/src/modules/inventory/dto/`

| File | What it does |
|---|---|
| `confirm-hold.dto.ts` | The shape of a sale at the box office: how it was paid, and the buyer's name and email if they gave them. |
| `place-hold.dto.ts` | The shape and the size limits of a request for a hold: seats, standing places, and the total that the buyer has seen. |

### `apps/api/src/modules/inventory/repositories/`

| File | What it does |
|---|---|
| `available-inventory.ts` | The SQL that takes what is free: locks seats with `SKIP LOCKED`, and counts standing places up in their buckets. |
| `batch-buckets.ts` | The SQL that counts the tickets of a batch with a number: take, sell, give back, resize, and mark as full. |
| `batches.ts` | Loads the batches of each ticket type, and writes down which batch a hold took from and at what price. |
| `held-inventory.ts` | The SQL for what a hold has already: give it back, or read its places and prices. The other side of `available-inventory.ts`. |
| `holds.ts` | Reads and locks the holds themselves: a buyer's live hold, what they have bought so far, and whether the event sells. |

### `apps/api/src/modules/inventory/services/`

| File | What it does |
|---|---|
| `admissions.ts` | Checks the signed note from the waiting room that lets a buyer hold tickets, and tells the room when their turn is over. |
| `bookings.service.ts` | Turns a hold into a booking, for paid, free and box office sales, and cancels a booking so that its seats are free again. |
| `hold-speed.ts` | Measures how long holds take for each event and reports it to Valkey, so that the waiting room can let people in slower. |
| `holds.service.ts` | The entry point for holds: place with retries, read, let go, and take back those that ran out. |
| `inventory.service.ts` | Makes the stock of an event when it is published, and answers what is free, as numbers and as a seat map. |
| `live-seats.ts` | Keeps a copy of the seat map in Valkey, one bit for each seat, so that thousands can watch without asking Postgres. |
| `place-hold.ts` | The one transaction that places a hold: checks, locks seats, takes from batches, counts places and writes the hold. |
| `set-batches.ts` | Writes the organizer's list of batches: new, copied to another event, or changed while the event is on sale. |
| `take-from-batches.ts` | Takes the tickets of an order from the first batch that is not over and has enough, and remembers why it skipped others. |

### `apps/api/src/modules/inventory/types/`

| File | What it does |
|---|---|
| `domain.ts` | Types that the rules in `domain/` work with, such as a batch, a buyer's record and a sales window. |
| `repositories.ts` | Types that the SQL in `repositories/` takes and gives: a line of a batch, and seats that are held. |
| `services.ts` | Types of the services: what somebody wants to hold, one attempt at it, and how a sale was confirmed. |

## checkout

Takes a buyer from a hold to a sold ticket, and gives money back. It decides what a payment means, and leaves the talking with Razorpay and Stripe to `payments`.
Open `services/payment-events.service.ts` first: that is the moment when a payment becomes a sale.

### `apps/api/src/modules/checkout/`

| File | What it does |
|---|---|
| `checkout.module.ts` | Puts the module together on top of inventory, and lets the store and the catalog use checkouts, event refunds and returns. |

### `apps/api/src/modules/checkout/constants/`

| File | What it does |
|---|---|
| `checkout.ts` | The fixed words for what to do with a report about a payment, and for how a refund changed. |

### `apps/api/src/modules/checkout/controllers/`

| File | What it does |
|---|---|
| `checkout.controller.ts` | Routes for organizers: start a checkout, read it, refund it, and try refused refunds again. |
| `payment-webhooks.controller.ts` | The public route that Razorpay and Stripe call. It passes on the raw bytes, because the signature is about them. |

### `apps/api/src/modules/checkout/domain/`

| File | What it does |
|---|---|
| `checkout-lifecycle.ts` | Decides what a report about a payment means for this checkout: sell, note a failure, give back, or ignore. |
| `refund-attempts.ts` | Gives each attempt at a refund its own name, and decides what a late report about one of them still changes. |
| `returns.ts` | Decides whether a buyer may give tickets back because the event was moved. |

### `apps/api/src/modules/checkout/dto/`

| File | What it does |
|---|---|
| `start-checkout.dto.ts` | The shape of a request to pay: with which provider. |

### `apps/api/src/modules/checkout/services/`

| File | What it does |
|---|---|
| `checkout.service.ts` | Opens a payment for a hold: one short transaction, then the provider, then a second short transaction. |
| `event-refunds.service.ts` | Gives back every order of a cancelled event, slowly and one after the other, also after a restart. |
| `payment-events.service.ts` | Takes a payment that was reported by a webhook or found at night, and makes it a sale or a refund. |
| `reconciliation.service.ts` | Asks the providers every night for their payments, and sends those that we missed through `payment-events.service.ts`. |
| `refund-requests.service.ts` | Writes down that a person wants a refund or another attempt, and then starts the work in `refunds.service.ts`. |
| `refunds.service.ts` | The durable workflow that gives one payment back: cancel the booking, ask the provider, and book it in the ledger. |
| `returns.service.ts` | Lets a buyer give back an order after the event was moved. |

### `apps/api/src/modules/checkout/types/`

| File | What it does |
|---|---|
| `domain.ts` | Types for the rules: the state of a checkout, the state of a refund, and an order that may be returned. |
| `services.ts` | Types of the services. Some are saved with running workflows, so their fields may be added to and never renamed. |

## payments

Speaks with Razorpay and Stripe, and hides their differences. It knows nothing about seats or tickets, and it writes nothing into the database.
Open `types/providers.ts` first: it is the list of what every provider must be able to do.

### `apps/api/src/modules/payments/`

| File | What it does |
|---|---|
| `payments.module.ts` | Makes the configured providers available to the whole API. |

### `apps/api/src/modules/payments/constants/`

| File | What it does |
|---|---|
| `razorpay.ts` | Razorpay's own words for events, payments and accounts, so that they are written in one place only. |
| `stripe.ts` | The same for Stripe: its words for events and refunds, and the parts of its signature. |
| `transfers.ts` | The two answers to a transfer to an organizer: sent or refused. |

### `apps/api/src/modules/payments/providers/`

| File | What it does |
|---|---|
| `payment-provider.ts` | What all providers share: the call with a time limit, comparing signatures, and the error that says whether asking again makes sense. |
| `razorpay-api.ts` | One signed-in call to Razorpay, used by both `razorpay.ts` and `razorpay-route.ts`. |
| `razorpay-route.ts` | Pays organizers through Razorpay Route: opens their account there, changes its bank details, and sends transfers. |
| `razorpay.ts` | Takes buyers' payments through Razorpay: opens orders, refunds, lists payments, and reads webhooks. |
| `stripe.ts` | The same as `razorpay.ts` for Stripe, with Stripe's keys against doubles and its signature with a time in it. |

### `apps/api/src/modules/payments/services/`

| File | What it does |
|---|---|
| `payment-providers.ts` | Knows which providers have keys in the settings, and hands out the right one by its name. |

### `apps/api/src/modules/payments/types/`

| File | What it does |
|---|---|
| `providers.ts` | The interface `PaymentProvider` and the types around it. Both `razorpay.ts` and `stripe.ts` fulfil it. |

## ledger

The book of all money. It has no routes and no module file: other modules call its functions inside their own transaction.
Open `domain/postings.ts` first: all the arithmetic is there.

### `apps/api/src/modules/ledger/domain/`

| File | What it does |
|---|---|
| `postings.ts` | Splits a sale into share, fee and GST, and makes the lines of every kind of entry. Plain functions, no database. |

### `apps/api/src/modules/ledger/services/`

| File | What it does |
|---|---|
| `ledger.ts` | Writes one entry with its lines into the caller's transaction, and says whether it was new. |

### `apps/api/src/modules/ledger/types/`

| File | What it does |
|---|---|
| `domain.ts` | Types for one line of an entry, and for a sale that is split into its three parts. |
| `services.ts` | The type of a whole entry, as `ledger.ts` takes it. |

## payouts

Pays organizers what the ledger says they are owed, two days after their event. It also keeps where the money goes, without keeping the account number.
Open `domain/payout-rules.ts` first, then `services/payouts.service.ts`.

### `apps/api/src/modules/payouts/`

| File | What it does |
|---|---|
| `payouts.module.ts` | Puts the module together: one controller and two services. |

### `apps/api/src/modules/payouts/controllers/`

| File | What it does |
|---|---|
| `payouts.controller.ts` | Routes to see payouts and to set the bank account. Requests with bank details are never kept, not even to recognize a repeat. |

### `apps/api/src/modules/payouts/domain/`

| File | What it does |
|---|---|
| `payout-rules.ts` | When an event is paid out, how much one payout is, and how long we wait after new bank details. |

### `apps/api/src/modules/payouts/dto/`

| File | What it does |
|---|---|
| `payout-account.dto.ts` | The shape of an organizer's bank and tax details. Takes out the spaces that people copy with them. |

### `apps/api/src/modules/payouts/repositories/`

| File | What it does |
|---|---|
| `organizer-shares.ts` | Adds up from the ledger what is still owed for each event, without what earlier payouts covered. |

### `apps/api/src/modules/payouts/services/`

| File | What it does |
|---|---|
| `payout-accounts.service.ts` | Opens and changes the organizer's account at Razorpay, tells all owners by mail, and keeps only the last four digits. |
| `payouts.service.ts` | The morning run and the durable workflow of each payout: write it down, send it, and note how it ended. |

### `apps/api/src/modules/payouts/types/`

| File | What it does |
|---|---|
| `domain.ts` | The type for the share of one event in a payout. |
| `services.ts` | Types for a payout that is under way, and for what an event is still owed. |

## tickets

Makes tickets when something is sold, and the codes that people show at the door. The routes for buyers are in the modules `store` and `account`, which call this one.
Open `domain/ticket-code.ts` first.

### `apps/api/src/modules/tickets/`

| File | What it does |
|---|---|
| `tickets.module.ts` | Offers `TicketsService` to the store and to the buyer's account. |

### `apps/api/src/modules/tickets/constants/`

| File | What it does |
|---|---|
| `ticket-code.ts` | The three reasons to refuse a code: forged, for another event, or out of its time. |

### `apps/api/src/modules/tickets/domain/`

| File | What it does |
|---|---|
| `ticket-code.ts` | Makes and checks the signed code that changes every 30 seconds. Plain functions, no database. |

### `apps/api/src/modules/tickets/helpers/`

| File | What it does |
|---|---|
| `ticket-event-columns.ts` | The columns about the event and its venue that every page with a ticket needs, in one place. |

### `apps/api/src/modules/tickets/services/`

| File | What it does |
|---|---|
| `issue-tickets.ts` | Writes and cancels tickets inside the caller's transaction, with the price that was paid. No class, because it needs nothing of its own. |
| `tickets.service.ts` | Shows a buyer their tickets, and makes the next five minutes of codes for one of them. |

### `apps/api/src/modules/tickets/types/`

| File | What it does |
|---|---|
| `services.ts` | The type of a booking that was just sold, as `issue-tickets.ts` takes it. |
