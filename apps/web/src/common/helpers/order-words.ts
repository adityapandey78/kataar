import type { PaidBy, PaymentProviderName, RefundReason, RefundStatus } from '@kataar/shared';
import { formatPrice, plural } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import type { Order } from '@/common/services/sales';

// How orders, payments and refunds are named to people who work with them.

export const PROVIDERS: Readonly<Record<PaymentProviderName, string>> = {
  razorpay: 'Razorpay',
  stripe: 'Stripe',
};

export const orderStatus = ({
  status,
  refundRefused,
}: Pick<Order, 'status' | 'refundRefused'>): string => {
  if (refundRefused) {
    return 'Refund refused';
  }
  switch (status) {
    case 'sold':
      return 'Sold';
    case 'refunding':
      return 'Refund on its way';
    case 'refunded':
      return 'Refunded';
    case 'cancelled':
      return 'Cancelled';
  }
};

export const REFUND_REASON_NAMES: Readonly<Record<RefundReason, string>> = {
  late_payment: 'Paid too late',
  duplicate_payment: 'Paid twice',
  organizer_request: 'Refunded by your team',
  buyer_request: 'Given back after the date changed',
};

export const REFUND_STATUS_NAMES: Readonly<Record<RefundStatus, string>> = {
  pending: 'On its way',
  succeeded: 'Sent back',
  failed: 'Refused',
};

/** Worth a word while there is one order and no other. Null when there are more, or when it is being given back. */
export const firstSale = ([only, another]: Pick<Order, 'status' | 'refundRefused' | 'tickets'>[]):
  string | null => {
  if (!only || another || only.status !== 'sold' || only.refundRefused) {
    return null;
  }
  return only.tickets === 1 ? 'first ticket is out' : 'first tickets are out';
};

/** Who an order belongs to. Someone who has only signed in with a code has no name. */
export const buyerName = (buyer: Order['buyer']): string =>
  buyer?.name || buyer?.email || 'Box office';

export const PAID_BY_NAMES: Readonly<Record<PaidBy, string>> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  free: 'Free',
};

/** Sold for money that Kataar never saw, or for nothing. */
export type CancellableOrder = Pick<
  Order,
  'id' | 'reference' | 'tickets' | 'totalMinor' | 'currency'
>;

export const cancelSays = ({
  reference,
  tickets,
  totalMinor,
  currency,
}: CancellableOrder): Says => ({
  done: {
    words: `Cancelled: order ${reference}`,
    spoken: `Order ${reference} is cancelled. ${plural(tickets, 'ticket')} no longer ${tickets === 1 ? 'works' : 'work'}.${totalMinor > 0 ? ` Give ${formatPrice(totalMinor, currency)} back.` : ''}`,
    mark: 'refund',
  },
  failed: { words: `Not cancelled: order ${reference}`, mark: 'alert' },
  unsure: {
    words: `We could not tell if it was cancelled: order ${reference}`,
    reason: 'We could not tell whether it was cancelled. Press again: it is cancelled once.',
  },
});

export const cancelBody = ({ tickets, totalMinor, currency }: CancellableOrder): string => {
  const back =
    totalMinor > 0
      ? `Give ${formatPrice(totalMinor, currency)} back yourself. Kataar never had it. `
      : '';
  return `${back}${tickets === 1 ? 'The ticket stops working at once, and the place goes' : 'The tickets stop working at once, and the places go'} back on sale. This cannot be undone.`;
};
