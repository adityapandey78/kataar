import { REFUND_REASON, REFUND_STATUS, type RefundStatus, TICKET_STATUS } from '@kataar/shared';
import { standingLines } from '@/common/helpers/standing-lines';
import type { TicketLine } from '@/common/types/event';
import type { MyTicket } from '@/common/types/services';
import type { Hold, Order } from '@/modules/checkout/types/checkout';

export const countTickets = ({ seats, generalAdmission }: Hold): number =>
  seats.length + generalAdmission.reduce((sum, { quantity }) => sum + quantity, 0);

export const listTickets = ({ hold, event }: Order): TicketLine[] => {
  const seated = hold.seats.map(({ section, row, number }) => ({ section, seat: { row, number } }));
  const standing = hold.generalAdmission.flatMap(({ sectionId, quantity }) => {
    const section = event.sections.find(({ id }) => id === sectionId);
    return standingLines(section?.name ?? '', quantity);
  });
  return [...seated, ...standing];
};

/** Until it is known which booking is the new one, any valid ticket for this event is close enough. */
export const findNewTicket = (
  tickets: MyTicket[] | undefined,
  { checkout, event }: Order,
): MyTicket | undefined =>
  tickets?.find((ticket) => {
    const isOfThisOrder = checkout?.bookingId
      ? ticket.bookingId === checkout.bookingId
      : ticket.event.id === event.id;
    return isOfThisOrder && ticket.status === TICKET_STATUS.VALID;
  });

export const lateRefundStatus = ({ checkout }: Order): RefundStatus =>
  checkout?.refunds.find(({ reason }) => reason === REFUND_REASON.LATE_PAYMENT)?.status ??
  REFUND_STATUS.PENDING;
