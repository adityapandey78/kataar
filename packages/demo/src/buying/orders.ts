import {
  CHECKOUT_STATUS,
  EVENT_STATUS,
  HOLD_ERROR,
  HOLD_STATUS,
  type CheckoutView,
  type HoldStatus,
  type HoldView,
  isFreeAt,
  type Json,
  PAYMENT_PROVIDER,
  REFUND_REASON,
  REFUND_STATUS,
  VISIBLE_CHECKOUT_STATUS,
  type VisibleCheckoutStatus,
} from '@kataar/shared';
import { HOLD_SECONDS, MADE_UP } from '../constants/demo.ts';
import { idFor, seatId, seatIndexOf } from '../helpers/made-up-ids.ts';
import { found, Refusal } from '../helpers/refusal.ts';
import { eventAtPlace, findEvent } from '../recording.ts';
import type { OrderLine, PlacedOrder, SectionRows } from '../types/buying.ts';
import type { DemoEvent } from '../types/explore.ts';
import type { Answer, Question } from '../types/question.ts';
import type { DemoOrder, Visit } from '../types/visit.ts';

export const toSeconds = (at: Date) => Math.floor(at.getTime() / 1000);
export const toMoment = (seconds: number) => new Date(seconds * 1000).toISOString();

export const statusOf = ({ heldAt, paidAt }: DemoOrder, now: Date): HoldStatus => {
  if (paidAt !== null) {
    return HOLD_STATUS.CONFIRMED;
  }
  return toSeconds(now) < heldAt + HOLD_SECONDS ? HOLD_STATUS.ACTIVE : HOLD_STATUS.EXPIRED;
};

export const listOrders = ({ visit, now }: Pick<Question, 'visit' | 'now'>): PlacedOrder[] =>
  visit.orders.map((order) => ({ order, event: eventAtPlace(order.event, now) }));

const findOrder = (kind: typeof MADE_UP.HOLD | typeof MADE_UP.CHECKOUT, question: Question) =>
  found(listOrders(question).find(({ order }) => idFor(kind, order.n) === question.params.id));

const seatsOf = (sections: SectionRows[], index: number) => {
  for (const { id, rows } of sections) {
    const row = rows.find(
      ({ firstIndex, seats }) => index >= firstIndex && index < firstIndex + seats,
    );
    if (row) {
      return { sectionId: id, seat: { row: row.label, number: index - row.firstIndex + 1 } };
    }
  }
  return null;
};

/** One for each ticket, in the order they were chosen. */
export const linesOf = ({ order, event }: PlacedOrder): OrderLine[] => {
  const { sections } = event.details;
  const seated = order.seats.flatMap((index) => {
    const place = seatsOf(event.seatMap?.sections ?? [], index);
    const section = sections.find(({ id }) => id === place?.sectionId);
    return place && section ? { section, seat: place.seat } : [];
  });
  const standing = order.standing.flatMap(([place, quantity]) => {
    const section = sections[place];
    return section ? Array.from({ length: quantity }, () => ({ section, seat: null })) : [];
  });
  return [...seated, ...standing];
};

/** `totalMinor` is at the organizer's prices, and a section names the full one. */
export const totalOf = (lines: OrderLine[]) => {
  const bookingFeeMinor = lines.reduce((sum, { section }) => sum + section.bookingFeeMinor, 0);
  const fullMinor = lines.reduce((sum, { section }) => sum + section.priceMinor, 0);
  return {
    totalMinor: fullMinor - bookingFeeMinor,
    bookingFeeMinor,
    currency: lines[0]?.section.currency ?? 'INR',
  };
};

const toHoldView = (placed: PlacedOrder, now: Date): Json<HoldView> => {
  const { order, event } = placed;
  const lines = linesOf(placed);
  return {
    id: idFor(MADE_UP.HOLD, order.n),
    eventId: event.id,
    status: statusOf(order, now),
    ...totalOf(lines),
    seatIds: order.seats.map((index) => seatId(MADE_UP.SEAT, index)),
    checkoutId: order.hasCheckout ? idFor(MADE_UP.CHECKOUT, order.n) : null,
    expiresAt: toMoment(order.heldAt + HOLD_SECONDS),
    seats: lines.flatMap(({ section, seat }) => (seat ? { section: section.name, ...seat } : [])),
    generalAdmission: order.standing.map(([place, quantity]) => ({
      sectionId: event.details.sections[place]!.id,
      quantity,
    })),
    now: now.toISOString(),
  };
};

const checkoutStatusOf = (order: DemoOrder, now: Date): VisibleCheckoutStatus => {
  if (order.returned) {
    return CHECKOUT_STATUS.REFUNDED;
  }
  switch (statusOf(order, now)) {
    case HOLD_STATUS.CONFIRMED:
      return CHECKOUT_STATUS.COMPLETED;
    case HOLD_STATUS.ACTIVE:
      return CHECKOUT_STATUS.AWAITING_PAYMENT;
    default:
      return VISIBLE_CHECKOUT_STATUS.EXPIRED;
  }
};

const toCheckoutView = (placed: PlacedOrder, now: Date): Json<CheckoutView> => {
  const { order } = placed;
  const { totalMinor, bookingFeeMinor, currency } = totalOf(linesOf(placed));
  const amountMinor = totalMinor + bookingFeeMinor;
  const id = idFor(MADE_UP.CHECKOUT, order.n);
  return {
    id,
    holdId: idFor(MADE_UP.HOLD, order.n),
    provider: PAYMENT_PROVIDER.RAZORPAY,
    status: checkoutStatusOf(order, now),
    amountMinor,
    currency,
    clientParams: { keyId: 'demo', orderId: id },
    bookingId: order.paidAt === null ? null : idFor(MADE_UP.BOOKING, order.n),
    failureReason: null,
    createdAt: toMoment(order.heldAt),
    expiresAt: toMoment(order.heldAt + HOLD_SECONDS),
    refunds: order.returned
      ? [
          {
            id: idFor(MADE_UP.REFUND, order.n),
            reason: REFUND_REASON.ORGANIZER_REQUEST,
            status: REFUND_STATUS.SUCCEEDED,
            amountMinor,
          },
        ]
      : [],
  };
};

export const changeOrder = (visit: Visit, n: number, change: Partial<DemoOrder>): Visit => ({
  ...visit,
  orders: visit.orders.map((order) => (order.n === n ? { ...order, ...change } : order)),
});

/** Only this visitor sees them taken, because nobody else is told. */
export const standingOrders = (visit: Visit, event: DemoEvent, now: Date): PlacedOrder[] =>
  listOrders({ visit, now }).filter(
    ({ order }) =>
      order.event === event.place &&
      !order.returned &&
      statusOf(order, now) !== HOLD_STATUS.EXPIRED,
  );

const wantedOf = ({ body }: Question, event: DemoEvent) => {
  const { seatIds, generalAdmission } = (body ?? {}) as {
    seatIds?: unknown;
    generalAdmission?: unknown;
  };
  const seats = (Array.isArray(seatIds) ? seatIds : []).map((id) => seatIndexOf(MADE_UP.SEAT, id));
  const standing = (Array.isArray(generalAdmission) ? generalAdmission : []).map(
    (line: { sectionId?: unknown; quantity?: unknown }): [number, number] => [
      event.details.sections.findIndex(({ id }) => id === line.sectionId),
      Number(line.quantity),
    ],
  );
  const isKnown =
    seats.every((index) => index !== null) &&
    standing.every(([place, quantity]) => place >= 0 && Number.isInteger(quantity) && quantity > 0);
  if (!isKnown) {
    throw new Refusal(422, HOLD_ERROR.UNKNOWN_SEAT, 'These places are not in this venue');
  }
  return { seats: seats.filter((index) => index !== null), standing };
};

const refuseHold = (
  question: Question,
  event: DemoEvent,
  { seats, standing }: Pick<DemoOrder, 'seats' | 'standing'>,
): void => {
  const count = seats.length + standing.reduce((sum, [, quantity]) => sum + quantity, 0);
  const { status, salesOpenAt, maxTicketsPerHold } = event.details;
  if (status !== EVENT_STATUS.ON_SALE || salesOpenAt !== null) {
    throw new Refusal(409, HOLD_ERROR.EVENT_NOT_ON_SALE, 'This event is not on sale');
  }
  if (count === 0) {
    throw new Refusal(422, HOLD_ERROR.EMPTY, 'Choose at least one ticket');
  }
  if (count > maxTicketsPerHold) {
    throw new Refusal(
      422,
      HOLD_ERROR.TOO_MANY_TICKETS,
      `One order can have ${maxTicketsPerHold} tickets at most`,
    );
  }
  const free = Buffer.from(event.free.seats, 'base64');
  const theirs = standingOrders(question.visit, event, question.now).flatMap(
    ({ order }) => order.seats,
  );
  if (seats.some((index) => !isFreeAt(free, index) || theirs.includes(index))) {
    throw new Refusal(
      409,
      HOLD_ERROR.SEATS_UNAVAILABLE,
      'Somebody was faster: one of these seats is taken. Choose another one.',
    );
  }
};

export const placeHold: Answer = (question) => {
  const { now, visit, params } = question;
  const event = findEvent(params.id, now);
  const wanted = wantedOf(question, event);
  refuseHold(question, event, wanted);
  const order: DemoOrder = {
    n: (visit.orders.at(-1)?.n ?? 0) + 1,
    event: event.place,
    ...wanted,
    heldAt: toSeconds(now),
    hasCheckout: false,
    paidAt: null,
    returned: false,
  };
  // Whoever changes their mind gets new seats for the same event, and not a second order
  const kept = visit.orders.filter(
    (other) => other.event !== event.place || statusOf(other, now) !== HOLD_STATUS.ACTIVE,
  );
  question.visit = { ...visit, orders: [...kept, order] };
  return toHoldView({ order, event }, now);
};

export const getHold: Answer = (question) =>
  toHoldView(findOrder(MADE_UP.HOLD, question), question.now);

export const releaseHold: Answer = (question) => {
  const { order } = findOrder(MADE_UP.HOLD, question);
  if (order.paidAt !== null) {
    throw new Refusal(409, HOLD_ERROR.ALREADY_CONFIRMED, 'These tickets are yours already');
  }
  const { visit } = question;
  question.visit = { ...visit, orders: visit.orders.filter(({ n }) => n !== order.n) };
};

const refuseLate = (order: DemoOrder, now: Date) => {
  if (statusOf(order, now) === HOLD_STATUS.EXPIRED) {
    throw new Refusal(409, HOLD_ERROR.EXPIRED, 'The time for these tickets has run out');
  }
};

export const startCheckout: Answer = (question) => {
  const placed = findOrder(MADE_UP.HOLD, question);
  const { order, event } = placed;
  refuseLate(order, question.now);
  question.visit = changeOrder(question.visit, order.n, { hasCheckout: true });
  return toCheckoutView({ order, event }, question.now);
};

export const getCheckout: Answer = (question) =>
  toCheckoutView(findOrder(MADE_UP.CHECKOUT, question), question.now);

const markPaid = (question: Question, { order }: PlacedOrder) => {
  refuseLate(order, question.now);
  question.visit = changeOrder(question.visit, order.n, {
    paidAt: order.paidAt ?? toSeconds(question.now),
  });
};

/** What the pretend window sends in place of a bank. */
export const pay: Answer = (question) => markPaid(question, findOrder(MADE_UP.CHECKOUT, question));

/** Only for tickets that cost nothing. */
export const claimFree: Answer = (question) => {
  const placed = findOrder(MADE_UP.HOLD, question);
  if (totalOf(linesOf(placed)).totalMinor > 0) {
    throw new Refusal(409, HOLD_ERROR.NOT_FREE, 'These tickets have to be paid for');
  }
  markPaid(question, placed);
};
