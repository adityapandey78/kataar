import type { RefundReason, RefundStatus, VisibleCheckoutStatus } from '../constants/checkout.ts';
import type { PaymentProviderName } from '../constants/payments.ts';

export interface CheckoutView {
  id: string;
  holdId: string;
  provider: PaymentProviderName;
  status: VisibleCheckoutStatus;
  /** All that the buyer pays, booking fee included. */
  amountMinor: number;
  currency: string;
  clientParams: Record<string, string> | null;
  bookingId: string | null;
  failureReason: string | null;
  createdAt: Date;
  /** When the hold, and with it the chance to pay, runs out. */
  expiresAt: Date;
  refunds: { id: string; reason: RefundReason; status: RefundStatus; amountMinor: number }[];
}
