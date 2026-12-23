import type { RefundStatus } from '@kataar/shared';

const LATE = 'Your payment reached us after your time ran out, so you did not get the tickets.';

/** For a payment that came too late: where the money is now. */
export function refundWords(status: RefundStatus): { title: string; body: string } {
  switch (status) {
    case 'pending':
      return { title: 'Refund on its way', body: `${LATE} All of the money goes back to where you paid from. Banks usually take 5 to 7 working days.` };
    case 'succeeded':
      return { title: 'Refund sent', body: `${LATE} All of the money was sent back to where you paid from. Banks usually take 5 to 7 working days.` };
    case 'failed':
      return { title: 'Refund not sent yet', body: `${LATE} The payment company could not send the money back yet. You are still owed this money.` };
  }
}
