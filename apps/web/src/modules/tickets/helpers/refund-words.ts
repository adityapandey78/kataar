import type { RefundReason, RefundStatus } from '@kataar/shared';

const LONG_AGO_MS = 30 * 86_400_000;

export function whyRefunded(reason: RefundReason, store: string): string {
  switch (reason) {
    case 'late_payment':
      return 'Your payment arrived after the seats were let go. No ticket was sold, and all of it goes back.';
    case 'duplicate_payment':
      return 'You were charged twice. The second payment goes back.';
    case 'organizer_request':
      return `${store} refunded this order.`;
  }
}

export function whereRefundIs(status: RefundStatus, on: string): string {
  switch (status) {
    case 'pending':
      return 'On its way. Banks usually take 5 to 7 working days. You do not need to pay again.';
    case 'succeeded':
      return `Sent back on ${on}.`;
    case 'failed':
      return 'The payment company could not send it yet. You are still owed this money.';
  }
}

/** Money that arrived over a month ago is no longer news. */
export const stillMatters = ({ status, updatedAt }: { status: RefundStatus; updatedAt: string }, now: number) => status !== 'succeeded' || now - Date.parse(updatedAt) < LONG_AGO_MS;
