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
import type { CancellableOrder, ActionMessages } from '@/common/types/helpers';
import type { Order } from '@/common/types/services';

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

/** Null when there are more orders, or when it is being given back. */
export const firstSaleNews = ([only, another]: Pick<
  Order,
  'status' | 'refundRefused' | 'tickets'
>[]): string | null => {
  if (!only || another || only.status !== ORDER_STATUS.SOLD || only.refundRefused) {
    return null;
  }
  return only.tickets === 1 ? 'first ticket is out' : 'first tickets are out';
};

/** Someone who has only signed in with a code has no name. */
export const buyerName = (buyer: Order['buyer']): string =>
  buyer?.name || buyer?.email || 'Box office';

export const PAID_BY_NAMES: Readonly<Record<PaidBy, string>> = {
  [PAID_BY.CASH]: 'Cash',
  [PAID_BY.UPI]: 'UPI',
  [PAID_BY.CARD]: 'Card',
  [PAID_BY.FREE]: 'Free',
};

export const cancelMessages = ({
  reference,
  tickets,
  totalMinor,
  currency,
}: CancellableOrder): ActionMessages => ({
  success: {
    text: `Cancelled: order ${reference}`,
    screenReaderText: `Order ${reference} is cancelled. ${plural(tickets, 'ticket')} no longer ${tickets === 1 ? 'works' : 'work'}.${totalMinor > 0 ? ` Give ${formatPrice(totalMinor, currency)} back.` : ''}`,
    icon: SIGN.REFUND,
  },
  failure: { text: `Not cancelled: order ${reference}`, icon: SIGN.ALERT },
  unknownOutcome: {
    text: `We could not tell if it was cancelled: order ${reference}`,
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
