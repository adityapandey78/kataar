import { EventsController } from '@/modules/catalog/controllers/events.controller.js';
import { VenuesController } from '@/modules/catalog/controllers/venues.controller.js';
import { CheckoutController } from '@/modules/checkout/controllers/checkout.controller.js';
import { EventInventoryController } from '@/modules/inventory/controllers/event-inventory.controller.js';
import {
  HoldsController,
  SoldHoldsController,
} from '@/modules/inventory/controllers/holds.controller.js';
import { GreetingsController } from '@/modules/greetings/controllers/greetings.controller.js';
import { PicturesController } from '@/modules/media/controllers/pictures.controller.js';
import { VideosController } from '@/modules/media/controllers/videos.controller.js';
import { PayoutsController } from '@/modules/payouts/controllers/payouts.controller.js';
import { EventRoomController } from '@/modules/rooms/controllers/rooms.controller.js';
import { OrdersController } from '@/modules/sales/controllers/orders.controller.js';
import { ReportsController } from '@/modules/sales/controllers/reports.controller.js';
import { ShowsController } from '@/modules/sales/controllers/shows.controller.js';
import { csv, id, nothing, type Schema } from '@/openapi/schema.js';
import * as s from '@/openapi/schemas.js';
import { newVisit } from '@/openapi/visit.js';

interface Described {
  /** The class the request is checked with, and what it says. */
  dto: abstract new (...args: never[]) => object;
  schema: Schema<never>;
}
interface About<T> {
  /** `group.method`, as in the SDK. */
  name: `${string}.${string}`;
  summary: string;
  description?: string;
  /** Ids in the query that a pipe checks instead of a class. */
  queryIds?: string[];
  query?: Omit<Described, 'schema'> & { schema: { json: Record<string, unknown> } };
  body?: Omit<Described, 'schema'> & { schema: { json: Record<string, unknown> } };
  /** The request may come without a body at all. */
  bodyIsOptional?: true;
  /** Statuses besides the usual one, with the same answer. */
  alsoStatus?: number;
  answer: Schema<T>;
}
export interface Route extends Omit<About<never>, 'answer'> {
  controller: abstract new (...args: never[]) => object;
  handler: string;
  answer: { json: Record<string, unknown> };
}

/** Its address, method and status come from the controller, and the answer must be exactly what the controller gives. */
const route = <C extends object, K extends keyof C & string>(
  controller: abstract new (...args: never[]) => C,
  handler: K,
  about: About<C[K] extends (...args: never[]) => infer R ? Awaited<R> : never>,
): Route => ({ ...about, controller, handler });

/** The public API: everything an API key may do. A route that is neither here nor in the test's list of private ones fails that test. */
export const ROUTES: Route[] = [
  route(VenuesController, 'list', {
    name: 'venues.list',
    summary: 'List your venues',
    answer: s.venues,
  }),
  route(VenuesController, 'create', {
    name: 'venues.create',
    summary: 'Add a venue with its seats',
    body: s.newVenue,
    answer: s.venue,
  }),
  route(VenuesController, 'get', {
    name: 'venues.get',
    summary: 'Read one venue',
    answer: s.venue,
  }),
  route(VenuesController, 'changeMap', {
    name: 'venues.changeMap',
    summary: 'Change the map of a venue',
    description:
      'Places every section, or none for no map. Seats stay the same seats, so it also works while events are on sale. Buyers see it within 5 minutes.',
    body: s.changedMap,
    answer: s.venue,
  }),

  route(VenuesController, 'changePlace', {
    name: 'venues.changePlace',
    summary: 'Change the address, the point on the map and the gates of a venue',
    description:
      'All of it is replaced, also while events there are on sale. A ticket shows the gate of its section at once.',
    body: s.changedPlace,
    answer: s.venue,
  }),

  route(PicturesController, 'create', {
    name: 'pictures.create',
    summary: 'Get an address to send a picture to',
    description:
      'Then send the file itself to `upload.url` with PUT and the headers of `upload`, say that it is sent, and read it until it is `ready`. A picture that no event shows is deleted after a day.',
    body: s.newPicture,
    answer: s.pictureToSend,
  }),
  route(PicturesController, 'sent', {
    name: 'pictures.sent',
    summary: 'Say that the file is sent, so that we check it',
    answer: s.pictureFile,
  }),
  route(PicturesController, 'get', {
    name: 'pictures.get',
    summary: 'Read whether a picture is ready',
    answer: s.pictureFile,
  }),

  route(VideosController, 'create', {
    name: 'videos.create',
    summary: 'Get an address to send a video to',
    description:
      'As with a picture: send the file, say that it is sent, and read it until it is `ready`, which takes up to some minutes. Answers 503 `media.videos_off` where videos are switched off. A video that nothing shows is deleted after a day.',
    body: s.newVideo,
    answer: s.videoToSend,
  }),
  route(VideosController, 'sent', {
    name: 'videos.sent',
    summary: 'Say that the file is sent, so that we prepare it',
    answer: s.videoFile,
  }),
  route(VideosController, 'get', {
    name: 'videos.get',
    summary: 'Read whether a video is ready',
    answer: s.videoFile,
  }),

  route(ShowsController, 'list', {
    name: 'events.list',
    summary: 'List your events and how they sell',
    query: s.eventsQuery,
    answer: s.events,
  }),
  route(ShowsController, 'names', {
    name: 'events.names',
    summary: 'List the names of your published events, to choose one',
    answer: s.eventNames,
  }),
  route(EventsController, 'create', {
    name: 'events.create',
    summary: 'Create a draft event',
    body: s.newEvent,
    answer: s.event,
  }),
  route(EventsController, 'get', {
    name: 'events.get',
    summary: 'Read one event as it is set up',
    answer: s.event,
  }),
  route(EventsController, 'change', {
    name: 'events.change',
    summary: 'Replace a draft',
    description:
      'What is left out is taken back, except what `PUT /v1/events/{id}/visit` takes: that stays as it is, and null takes it back.',
    query: s.whichDates,
    body: s.changedEvent,
    answer: s.event,
  }),
  route(ShowsController, 'dates', {
    name: 'events.dates',
    summary: 'List all dates of an event and how each sells',
    description: 'Drafts and passes too. An event with one date is the only one on its list.',
    answer: s.eventDates,
  }),
  route(EventsController, 'remove', {
    name: 'events.delete',
    summary: 'Delete a draft',
    description: 'For good, and only what was never on sale. Of a series, this date alone.',
    answer: nothing,
  }),
  route(EventsController, 'addDates', {
    name: 'events.addDates',
    summary: 'Put the same event on more dates',
    description:
      'As drafts, with its details, sections and prices. An event with one date becomes a series.',
    body: s.moreDates,
    answer: s.addedDates,
  }),
  route(EventsController, 'publish', {
    name: 'events.publish',
    summary: 'Put a draft on sale',
    description: 'From then on its seats and prices are fixed.',
    query: s.whichDates,
    body: s.publishEvent,
    answer: s.event,
  }),
  route(EventsController, 'close', {
    name: 'events.close',
    summary: 'Stop selling',
    query: s.whichDates,
    answer: s.event,
  }),
  route(EventsController, 'reopen', {
    name: 'events.reopen',
    summary: 'Sell again',
    query: s.whichDates,
    answer: s.event,
  }),
  route(EventsController, 'changeOpening', {
    name: 'events.changeOpening',
    summary: 'Change when sales open, and whether buyers queue',
    description: 'Until sales have opened. To stop sales that are open, close them.',
    query: s.whichDates,
    body: s.newOpening,
    answer: s.event,
  }),
  route(EventsController, 'changeBatches', {
    name: 'events.changeBatches',
    summary: 'Change the batches of a ticket, also while on sale',
    description:
      'Send all batches of the ticket. What of each can change is its `mayChange` in the figures: of one on sale the number of tickets and the end, of one to come everything. More can be added before the last one, and the price of the ticket is that of the last.',
    body: s.newBatches,
    answer: s.event,
  }),
  route(EventsController, 'changeEnd', {
    name: 'events.changeEnd',
    summary: 'Say when an event ends, also while on sale',
    description:
      'Once: for an event that does not say it, or whose end was only a guess (`endIsGuess`). Send the same end to say that it is right.',
    query: s.whichDates,
    body: s.newEnd,
    answer: s.event,
  }),
  route(EventsController, 'changeType', {
    name: 'events.changeType',
    summary: 'Change what an event is, also while on sale',
    description: 'Send `type`, or `suggestedType` when none fits. The category follows from it.',
    query: s.whichDates,
    body: s.newType,
    answer: s.event,
  }),
  route(EventsController, 'describe', {
    name: 'events.describe',
    summary: 'Change the description, also while on sale',
    query: s.whichDates,
    body: s.newDescription,
    answer: s.event,
  }),
  route(EventsController, 'changePoster', {
    name: 'events.changePoster',
    summary: 'Change the poster, also while on sale',
    description:
      'With a picture that is `ready`. Buyers see it within a minute, and the one before is deleted an hour later unless another event shows it.',
    query: s.whichDates,
    body: s.newPoster,
    answer: s.event,
  }),
  route(EventsController, 'changeVideo', {
    name: 'events.changeVideo',
    summary: 'Change the video, also while on sale',
    description:
      'With a video that is `ready`. The one before is deleted an hour later unless another event shows it.',
    query: s.whichDates,
    body: s.newEventVideo,
    answer: s.event,
  }),
  route(GreetingsController, 'list', {
    name: 'greetings.list',
    summary: 'List the greetings of performers for an event',
    answer: s.greetings,
  }),
  route(GreetingsController, 'ask', {
    name: 'greetings.ask',
    summary: 'Make a link through which a performer sends a video',
    description:
      'They need no account. Buyers see the video only after you said so with `greetings.change`.',
    body: s.newGreeting,
    answer: s.greetingToSend,
  }),
  route(GreetingsController, 'change', {
    name: 'greetings.change',
    summary: 'Show a greeting to buyers, or not',
    body: s.changedGreeting,
    answer: s.greeting,
  }),
  route(GreetingsController, 'remove', {
    name: 'greetings.remove',
    summary: 'Take a link back, or delete a greeting',
    answer: nothing,
  }),
  route(EventsController, 'changePeople', {
    name: 'events.changePeople',
    summary: 'Change who is on stage and who pays for it, also while on sale',
    description:
      'Send both lists whole: whoever is not in them is gone. Send the `id` of each entry back, and it stays the same one under another name.',
    query: s.whichDates,
    body: s.newPeople,
    answer: s.event,
  }),
  route(EventsController, 'changeExplore', {
    name: 'events.changeExplore',
    summary: 'Show an event on Explore or not, also while on sale',
    description: 'Its page and its link stay as they are.',
    query: s.whichDates,
    body: s.newExplore,
    answer: s.event,
  }),
  route(EventsController, 'changeRules', {
    name: 'events.changeRules',
    summary: 'Change the youngest age, the languages and the terms, also while on sale',
    description:
      'People who already have tickets are not told, so tell them when it matters to them.',
    query: s.whichDates,
    body: s.newRules,
    answer: s.event,
  }),
  route(EventsController, 'changeVisit', {
    name: 'events.changeVisit',
    summary:
      'Say how hard an event is, what is included, what to bring and what happens in bad weather, or when it is open, also while on sale',
    description:
      'People who already have tickets are not told, so tell them when it matters to them.',
    query: s.whichDates,
    body: newVisit,
    answer: s.event,
  }),
  route(ShowsController, 'sales', {
    name: 'events.sales',
    summary: 'How one event sells, section by section',
    answer: s.eventSales,
  }),
  route(ShowsController, 'cancellation', {
    name: 'events.cancellation',
    summary: 'Whom cancelling an event concerns, and how far its refunds are',
    description:
      'To cancel it, someone on the team signs in: an API key cannot, because it sends back all the money and cannot be undone.',
    answer: s.cancellation,
  }),
  route(CheckoutController, 'retryRefunds', {
    name: 'events.retryRefunds',
    summary: 'Try every refused refund of an event again',
    description: 'In the background, one after the other. Asking twice sends each once.',
    answer: s.retriedRefunds,
  }),
  route(ShowsController, 'explore', {
    name: 'events.onExplore',
    summary: 'Where people find an event on Explore',
    answer: s.explorePlace,
  }),
  route(EventRoomController, 'figures', {
    name: 'events.queue',
    summary: 'The waiting room of an event, in numbers',
    answer: s.room,
  }),
  route(ShowsController, 'report', {
    name: 'events.fairness',
    summary: 'How fair a sale was: tickets for each buyer, the check for bots, and waiting times',
    answer: s.fairness,
  }),
  route(EventInventoryController, 'availability', {
    name: 'events.availability',
    summary: 'Places left in each section',
    answer: s.availability,
  }),
  route(EventInventoryController, 'seats', {
    name: 'events.seats',
    summary: 'Every seat of a section and whether it is free',
    queryIds: ['sectionId'],
    answer: s.seats,
  }),

  route(EventInventoryController, 'placeHold', {
    name: 'holds.place',
    summary: 'Hold seats or places for a buyer',
    description: 'All of them or none. They are free again when the hold expires.',

    body: s.newHold,
    answer: s.hold,
  }),
  route(HoldsController, 'confirm', {
    name: 'holds.confirm',
    summary: 'Sell a hold outside of Kataar',
    description:
      'For the box office and free tickets: you took the money yourself. To have Kataar take it, start a checkout instead. Sent again, it sells nothing twice and answers the order as it was made.',

    body: s.soldAtTheDoor,
    bodyIsOptional: true,
    answer: s.booking,
  }),
  route(HoldsController, 'release', {
    name: 'holds.release',
    summary: 'Give a hold back',
    answer: nothing,
  }),
  route(CheckoutController, 'start', {
    name: 'checkouts.start',
    summary: 'Take payment for a hold',
    description: 'Answers 201 with a new checkout, or 200 with the one this hold already has.',

    body: s.newCheckout,
    alsoStatus: 200,
    answer: s.checkout,
  }),
  route(CheckoutController, 'get', {
    name: 'checkouts.get',
    summary: 'Read one checkout',
    answer: s.checkout,
  }),
  route(CheckoutController, 'refund', {
    name: 'checkouts.refund',
    summary: 'Refund a whole order',
    description:
      'The tickets stop working at once. The money arrives when the payment provider pays it out.',

    answer: s.checkout,
  }),
  route(CheckoutController, 'retryRefund', {
    name: 'refunds.retry',
    summary: 'Try a refused refund again',
    answer: s.checkout,
  }),

  route(OrdersController, 'list', {
    name: 'orders.list',
    summary: 'List orders, newest first',
    query: s.ordersQuery,
    answer: s.orders,
  }),
  route(SoldHoldsController, 'cancel', {
    name: 'orders.cancel',
    summary: 'Cancel an order that was not paid through Kataar',
    description:
      'A sale at the box office, or free tickets. Its places are on sale again, and you give the money back yourself. An order paid through Kataar is refunded instead.',
    answer: nothing,
  }),
  route(OrdersController, 'get', {
    name: 'orders.get',
    summary: 'Read one order with its buyer and tickets',
    answer: s.order,
  }),

  route(OrdersController, 'view', {
    name: 'money.earned',
    summary: 'What you earned, in all and per event',
    answer: s.balance,
  }),
  route(PayoutsController, 'view', {
    name: 'money.payouts',
    summary: 'What was paid to your bank, and what comes next',
    answer: s.payouts,
  }),
  route(ReportsController, 'sales', {
    name: 'reports.sales',
    summary: 'Sales by day and by event',
    query: s.reportQuery,
    answer: s.salesReport,
  }),
  route(ReportsController, 'till', {
    name: 'reports.till',
    summary: 'What was sold at the box office on one day, by the way it was paid',
    query: s.tillQuery,
    answer: s.till,
  }),
  route(ReportsController, 'orders', {
    name: 'reports.ordersFile',
    summary: 'Every order of a period as CSV',
    query: s.reportQuery,
    answer: csv,
  }),
];

export const ID = id.json;
