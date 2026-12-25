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
      return 'Refund on its way';
    case 'refunded':
      return 'Refunded';
    case 'cancelled':
      return 'Cancelled';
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

/** Worth a word while there is one order and no other. Null when there are more, or when it is being given back. */
export function firstSale([only, another]: Pick<Order, 'status' | 'refundRefused' | 'tickets'>[]): string | null {
  if (!only || another || only.status !== 'sold' || only.refundRefused) return null;
  return only.tickets === 1 ? 'first ticket is out' : 'first tickets are out';
}

/** Who an order belongs to. Someone who has only signed in with a code has no name. */
export const buyerName = (buyer: Order['buyer']): string => buyer?.name || buyer?.email || 'Box office';
