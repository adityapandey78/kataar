import {
  HOLD_STATUS,
  type Json,
  MINUTE_MS,
  type MyTickets,
  TICKET_CODE_SECONDS,
  TICKET_STATUS,
  type TicketCodes,
} from '@kataar/shared';
import { HOLD_SECONDS, MADE_UP, SIDE } from '../constants/demo.ts';
import { idFor } from '../helpers/made-up-ids.ts';
import { found } from '../helpers/refusal.ts';
import { answerTo, asOfNow, PLACES } from '../recording.ts';
import type { PlacedOrder, Ticket } from '../types/buying.ts';
import type { Answer, Question } from '../types/question.ts';
import { linesOf, listOrders, statusOf, toMoment, totalOf } from './orders.ts';

const CODES_FOR_MS = 5 * MINUTE_MS;

const storeOf = ({ event }: PlacedOrder) => ({
  name: PLACES.stores[event.storeSlug]?.name ?? '',
  slug: event.storeSlug,
});

const toTicketEvent = ({ event: { details } }: PlacedOrder): Ticket['event'] => {
  const { venue, ...event } = details;
  return {
    id: event.id,
    name: event.name,
    category: event.category,
    type: event.type,
    isPass: event.isPass,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    endIsGuess: event.endIsGuess,
    doorsAt: event.doorsAt,
    bring: event.bring,
    openingHours: event.openingHours,
    venue: venue.name,
    city: venue.city,
    address: venue.address,
    coordinates: venue.coordinates,
    timezone: venue.timezone,
    cancelled: event.cancelled,
  };
};

const toTickets = (placed: PlacedOrder): Ticket[] => {
  const { order, event } = placed;
  const { gates } = event.details.venue;
  return linesOf(placed).map(({ section, seat }, item) => ({
    id: idFor(MADE_UP.TICKET, order.n, item),
    bookingId: idFor(MADE_UP.BOOKING, order.n),
    status: order.returned ? TICKET_STATUS.CANCELLED : TICKET_STATUS.VALID,
    ticketType: section.ticketType,
    section: section.name,
    seat,
    gate: gates.find(({ id }) => id === section.gateId) ?? null,
    event: toTicketEvent(placed),
    moved: null,
    store: storeOf(placed),
  }));
};

const toOpenHold = (placed: PlacedOrder): Json<MyTickets>['holds'][number] => {
  const lines = linesOf(placed);
  const { n, heldAt } = placed.order;
  return {
    id: idFor(MADE_UP.HOLD, n),
    store: storeOf(placed),
    event: toTicketEvent(placed),
    tickets: lines.length,
    ...totalOf(lines),
    heldAt: toMoment(heldAt),
    expiresAt: toMoment(heldAt + HOLD_SECONDS),
  };
};

/** Asha's own, which were recorded, after what the visitor bought. Meera has bought nothing before. */
const ticketsOf = (question: Question): Ticket[] => {
  const recorded = answerTo('buyer', '/v1/account/tickets') as Json<MyTickets>;
  const paid = listOrders(question).filter(({ order }) => order.paidAt !== null);
  return [
    ...paid.toReversed().flatMap(toTickets),
    ...(question.side === SIDE.BUYER ? asOfNow(recorded.tickets, question.now) : []),
  ];
};

export const myTickets: Answer = (question): Json<MyTickets> => {
  const { now, side } = question;
  const recorded = answerTo('buyer', '/v1/account/tickets') as Json<MyTickets>;
  return {
    now: now.toISOString(),
    holds: listOrders(question)
      .filter(({ order }) => statusOf(order, now) === HOLD_STATUS.ACTIVE)
      .map(toOpenHold),
    tickets: ticketsOf(question),
    refunds: side === SIDE.BUYER ? asOfNow(recorded.refunds, now) : [],
  };
};

export const storeTickets: Answer = (question) => ({
  tickets: ticketsOf(question).filter(({ store }) => store.slug === question.params.store),
});

/** They open no door, and say so to whoever scans one. */
export const ticketCodes: Answer = (question): Json<TicketCodes> => {
  const { now, params } = question;
  const ticket = found(ticketsOf(question).find(({ id }) => id === params.id));
  const stepMs = TICKET_CODE_SECONDS * 1000;
  const first = Math.floor(now.getTime() / stepMs);
  return {
    now: now.toISOString(),
    codes: Array.from({ length: CODES_FOR_MS / stepMs }, (_, nth) => ({
      code: `KATAAR DEMO, not a real ticket. ${ticket.id} ${first + nth}`,
      validFrom: new Date((first + nth) * stepMs).toISOString(),
      validUntil: new Date((first + nth + 1) * stepMs).toISOString(),
    })),
  };
};
