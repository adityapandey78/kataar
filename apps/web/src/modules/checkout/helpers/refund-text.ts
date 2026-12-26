import { REFUND_STATUS, type RefundStatus } from '@kataar/shared';

const PAID_TOO_LATE = 'Your payment reached us after your time ran out, so there are no tickets.';

const EVENT_CANCELLED = 'The organizer has cancelled this event, so there are no tickets.';

/** After a refusal only the store can send it again. */
export const refundText = (
  status: RefundStatus,
  storeName: string,
  isEventCancelled: boolean,
): { title: string; body: string } => {
  const reason = isEventCancelled ? EVENT_CANCELLED : PAID_TOO_LATE;
  switch (status) {
    case REFUND_STATUS.PENDING:
      return {
        title: 'Refund on its way',
        body: `${reason} All of it goes back to you. Banks usually take 5 to 7 working days.`,
      };
    case REFUND_STATUS.SUCCEEDED:
      return {
        title: 'Refund sent',
        body: `${reason} All of it was sent back. Banks usually take 5 to 7 working days.`,
      };
    case REFUND_STATUS.FAILED:
      return {
        title: 'Your refund was not sent',
        body: `${reason} You are still owed all of the money. Please ask ${storeName} to send the refund again.`,
      };
  }
};

export const cancelledText = (isEventCancelled: boolean): { title: string; body: string } =>
  isEventCancelled
    ? {
        title: 'This event is cancelled',
        body: 'The organizer called it off, so there are no tickets any more. Whatever you have paid goes back to you, and My tickets says where it is.',
      }
    : {
        title: 'This order was refunded',
        body: 'Its tickets no longer work. The refund is under My tickets.',
      };
