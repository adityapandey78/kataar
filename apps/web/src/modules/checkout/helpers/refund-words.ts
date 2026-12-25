import { REFUND_STATUS, type RefundStatus } from '@kataar/shared';

const LATE = 'Your payment reached us after your time ran out, so there are no tickets.';

const EVENT_OFF = 'The organizer has cancelled this event, so there are no tickets.';

/** For a payment that could not become tickets: where the money is now. After a refusal only the store can send it again. */
export const refundWords = (
  status: RefundStatus,
  store: string,
  isEventOff: boolean,
): { title: string; body: string } => {
  const why = isEventOff ? EVENT_OFF : LATE;
  switch (status) {
    case REFUND_STATUS.PENDING:
      return {
        title: 'Refund on its way',
        body: `${why} All of it goes back to you. Banks usually take 5 to 7 working days.`,
      };
    case REFUND_STATUS.SUCCEEDED:
      return {
        title: 'Refund sent',
        body: `${why} All of it was sent back. Banks usually take 5 to 7 working days.`,
      };
    case REFUND_STATUS.FAILED:
      return {
        title: 'Your refund was not sent',
        body: `${why} You are still owed all of the money. Please ask ${store} to send the refund again.`,
      };
  }
};
