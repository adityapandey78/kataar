import type { RefundStatus } from '@kataar/shared';

const LATE = 'Your payment reached us after your time ran out, so there are no tickets.';

/** For a payment that came too late: where the money is now. After a refusal only the store can send it again. */
export function refundWords(status: RefundStatus, store: string): { title: string; body: string } {
  switch (status) {
    case 'pending':
      return { title: 'Refund on its way', body: `${LATE} All of it goes back to you. Banks usually take 5 to 7 working days.` };
    case 'succeeded':
      return { title: 'Refund sent', body: `${LATE} All of it was sent back. Banks usually take 5 to 7 working days.` };
    case 'failed':
      return { title: 'Your refund was not sent', body: `You paid after your time ran out, so there are no tickets. You are still owed all of the money. Please ask ${store} to send the refund again.` };
  }
}
