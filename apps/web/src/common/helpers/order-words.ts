import {
  ORDER_STATUS,
  PAID_BY,
  type PaidBy,
  PAYMENT_PROVIDER,
  type PaymentProviderName,
  REFUND_REASON,
  REFUND_STATUS,
  type RefundReason,
  type RefundStatus,
} from '@kataar/shared';
import { SIGN } from '@/common/constants/moods';
import { formatPrice, plural } from '@/common/helpers/format';
import type { Says } from '@/common/helpers/operation';
import type { Order } from '@/common/services/sales';

// How orders, payments and refunds are named to people who work with them.

export const PROVIDERS: Readonly<Record<PaymentProviderName, string>> = {
  [PAYMENT_PROVIDER.RAZORPAY]: 'Razorpay',
  [PAYMENT_PROVIDER.STRIPE]: 'Stripe',
};

export const orderStatus = ({
  status,
  refundRefused,
}: Pick<Order, 'status' | 'refundRefused'>): string => {
  if (refundRefused) {
    return 'Refund refused';
  }
  switch (status) {
    case ORDER_STATUS.SOLD:
      return 'Sold';
    case ORDER_STATUS.REFUNDING:
      return 'Refund on its way';
    case ORDER_STATUS.REFUNDED:
      return 'Refunded';
    case ORDER_STATUS.CANCELLED:
      return 'Cancelled';
  }
};

export const REFUND_REASON_NAMES: Readonly<Record<RefundReason, string>> = {
  [REFUND_REASON.LATE_PAYMENT]: 'Paid too late',
  [REFUND_REASON.DUPLICATE_PAYMENT]: 'Paid twice',
  [REFUND_REASON.ORGANIZER_REQUEST]: 'Refunded by your team',
  [REFUND_REASON.BUYER_REQUEST]: 'Given back after the date changed',
};

export const REFUND_STATUS_NAMES: Readonly<Record<RefundStatus, string>> = {
  [REFUND_STATUS.PENDING]: 'On its way',
  [REFUND_STATUS.SUCCEEDED]: 'Sent back',
  [REFUND_STATUS.FAILED]: 'Refused',
};

/** Worth a word while there is one order and no other. Null when there are more, or when it is being given back. */
export const firstSale = ([only, another]: Pick<Order, 'status' | 'refundRefused' | 'tickets'>[]):
  string | null => {
  if (!only || another || only.status !== ORDER_STATUS.SOLD || only.refundRefused) {
    return null;
  }
  return only.tickets === 1 ? 'first ticket is out' : 'first tickets are out';
};

/** Who an order belongs to. Someone who has only signed in with a code has no name. */
export const buyerName = (buyer: Order['buyer']): string =>
  buyer?.name || buyer?.email || 'Box office';

export const PAID_BY_NAMES: Readonly<Record<PaidBy, string>> = {
  [PAID_BY.CASH]: 'Cash',
  [PAID_BY.UPI]: 'UPI',
  [PAID_BY.CARD]: 'Card',
  [PAID_BY.FREE]: 'Free',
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
    mark: SIGN.REFUND,
  },
  failed: { words: `Not cancelled: order ${reference}`, mark: SIGN.ALERT },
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
