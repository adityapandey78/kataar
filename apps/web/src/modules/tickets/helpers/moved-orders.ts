import { TICKET_STATUS } from '@kataar/shared';
import { formatDayTime } from '@/common/helpers/format';
import type { MovedOrder } from '@/modules/tickets/types/helpers';
import type { Ticket } from '@/modules/tickets/types/tickets';

/** `tickets` are those of one event. */
export const findMovedOrders = (tickets: Ticket[], now: number): MovedOrder[] => {
  const validTickets = tickets.filter(
    ({ status, event }) => status === TICKET_STATUS.VALID && !event.cancelled,
  );
  const ticketsByOrder = Map.groupBy(validTickets, ({ bookingId }) => bookingId);
  return [...ticketsByOrder].flatMap(([bookingId, orderTickets]) => {
    const { moved } = orderTickets[0]!;
    if (!moved) {
      return [];
    }
    const canReturn = moved.returnBy !== null && now < Date.parse(moved.returnBy);
    return { bookingId, ticketCount: orderTickets.length, ...moved, canReturn };
  });
};

/** What changed, and what somebody can do who cannot come on the new date. `orders` has one at least. */
export const movedText = (
  { startsAt, timezone }: Pick<Ticket['event'], 'startsAt' | 'timezone'>,
  orders: MovedOrder[],
): string => {
  const oldStart = orders[0]!.from;
  const returnableOrders = orders.filter(({ canReturn }) => canReturn);
  const sentences: string[] = [];
  if (oldStart !== startsAt) {
    sentences.push(`It was on ${formatDayTime(oldStart, timezone)}.`);
  }
  sentences.push(
    `It is now on ${formatDayTime(startsAt, timezone)}, and your tickets are good for it.`,
  );
  if (returnableOrders[0]) {
    const returnBy = formatDayTime(returnableOrders[0].returnBy!, timezone);
    const wasPaidFor = returnableOrders.some(({ paidMinor }) => paidMinor > 0);
    const benefit = wasPaidFor ? ' and get all of your money back' : ', so that others can come';
    sentences.push(`Can you not come? Give them back by ${returnBy}${benefit}.`);
  }
  if (orders.some(({ returnBy }) => returnBy === null)) {
    sentences.push(
      'What you paid at the box office only the organizer can give back. Ask them if you cannot come.',
    );
  }
  return sentences.join(' ');
};

/** `refund` is what comes back. Null: the tickets were free. */
export const returnConsequences = (ticketCount: number, refund: string | null): string => {
  const placesOnSale =
    ticketCount === 1
      ? 'It stops working at once, and somebody else can buy the place.'
      : 'They stop working at once, and somebody else can buy the places.';
  const moneyBack = refund
    ? `You get all of your ${refund} back, the way you paid. Banks usually take 5 to 7 working days.`
    : 'There was nothing to pay, so there is nothing to send back.';
  return `${placesOnSale} ${moneyBack} This cannot be undone.`;
};
