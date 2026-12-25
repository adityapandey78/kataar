import type { RefundReason, RefundStatus } from '@kataar/shared';

const LONG_AGO_MS = 30 * 86_400_000;

/** `isEventOff`: the organizer has cancelled the event. */
export const whyRefunded = (reason: RefundReason, store: string, isEventOff: boolean): string => {
  switch (reason) {
    case 'late_payment':
      return isEventOff
        ? `${store} cancelled this event. No ticket was sold, and all of it goes back.`
        : 'Your payment arrived after the seats were let go. No ticket was sold, and all of it goes back.';
    case 'duplicate_payment':
      return 'You were charged twice. The second payment goes back.';
    case 'organizer_request':
      return isEventOff
        ? `${store} cancelled this event. You get back everything you paid.`
        : `${store} refunded this order.`;
    case 'buyer_request':
      return 'You gave these tickets back, because the event was moved.';
  }
};

export const whereRefundIs = (status: RefundStatus, on: string, store: string): string => {
  switch (status) {
    case 'pending':
      return 'On its way. Banks usually take 5 to 7 working days. You do not have to do anything.';
    case 'succeeded':
      return `Sent back on ${on}. Banks usually take 5 to 7 working days to show it.`;
    case 'failed':
      return `Not sent: the payment company refused it. You are still owed this money. Please ask ${store} to send it again.`;
  }
};

/** Money that arrived over a month ago is no longer news. */
export const stillMatters = (
  { status, updatedAt }: { status: RefundStatus; updatedAt: string },
  now: number,
) => status !== 'succeeded' || now - Date.parse(updatedAt) < LONG_AGO_MS;
