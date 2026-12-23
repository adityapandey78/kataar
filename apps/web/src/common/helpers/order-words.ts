import type { PaymentProviderName, RefundReason, RefundStatus } from '@kataar/shared';
import type { Order } from '@/common/services/sales';

// How orders, payments and refunds are named to people who work with them.

export const PROVIDERS: Readonly<Record<PaymentProviderName, string>> = { razorpay: 'Razorpay', stripe: 'Stripe' };

export function orderStatus({ status, refundRefused }: Pick<Order, 'status' | 'refundRefused'>): string {
  if (refundRefused) return 'Refund refused';
  switch (status) {
    case 'sold':
      return 'Sold';
    case 'refunding':
      return 'Going back';
    case 'refunded':
      return 'Refunded';
  }
}

export const REFUND_REASON_NAMES: Readonly<Record<RefundReason, string>> = {
  late_payment: 'Paid too late',
  duplicate_payment: 'Paid twice',
  organizer_request: 'Refunded by your team',
};

export const REFUND_STATUS_NAMES: Readonly<Record<RefundStatus, string>> = {
  pending: 'On its way',
  succeeded: 'Sent back',
  failed: 'Refused',
};

/** Who an order belongs to. Someone who has only signed in with a code has no name. */
export const buyerName = (buyer: Order['buyer']): string => buyer?.name || buyer?.email || 'Box office';
