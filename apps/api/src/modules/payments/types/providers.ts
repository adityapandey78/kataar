import type {
  BusinessType,
  HTTP_METHOD,
  PaymentProviderName,
  PayoutAccountStatus,
  REFUND_STATUS,
} from '@kataar/shared';
import type { PAYMENT_EVENT_KIND } from '@/common/constants/payments.js';
import type { TRANSFER_OUTCOME } from '@/modules/payments/constants/transfers.js';

export interface CreatePaymentRequest {
  checkoutId: string;
  amountMinor: number;
  currency: string;
}

export interface ProviderPayment {
  /** Razorpay order id or Stripe PaymentIntent id: what the buyer pays against, and what webhooks refer to. */
  providerOrderRef: string;
  /** What the storefront hands the provider's checkout script. Never secret. */
  clientParams: Record<string, string>;
}

export interface RefundRequest {
  /** Names this refund at the provider: asking again under the same name never refunds twice. */
  refundRef: string;
  providerPaymentId: string;
  amountMinor: number;
}

export interface ProviderRefund {
  providerRefundId: string;
  status: typeof REFUND_STATUS.SUCCEEDED | typeof REFUND_STATUS.PENDING;
}

/** Money the provider has taken from a buyer. */
export interface CapturedPayment {
  providerOrderRef: string;
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
}

export interface PaymentCapturedEvent extends CapturedPayment {
  kind: typeof PAYMENT_EVENT_KIND.PAYMENT_CAPTURED;
}

export interface PaymentFailedEvent {
  kind: typeof PAYMENT_EVENT_KIND.PAYMENT_FAILED;
  providerOrderRef: string;
  providerPaymentId: string;
  reason: string;
}

export interface RefundEvent {
  kind: typeof PAYMENT_EVENT_KIND.REFUND_SUCCEEDED | typeof PAYMENT_EVENT_KIND.REFUND_FAILED;
  providerPaymentId: string;
  providerRefundId: string;
  /** The `refundRef` it was asked for under, or null for a refund made outside Kataar (the provider's dashboard). */
  refundRef: string | null;
}

export type PaymentEvent = PaymentCapturedEvent | PaymentFailedEvent | RefundEvent;

export interface CapturedPaymentPage {
  payments: CapturedPayment[];
  /** Pass back for the next page; null on the last one. */
  nextCursor: string | null;
}

export type WebhookHeaders = Record<string, string | string[] | undefined>;

/** What Razorpay and Stripe both do for us. */
export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createPayment(request: CreatePaymentRequest): Promise<ProviderPayment>;
  refund(request: RefundRequest): Promise<ProviderRefund>;
  /** One page of the payments captured between `from` and `to` that belong to an order or PaymentIntent. */
  listCapturedPayments(from: Date, to: Date, cursor: string | null): Promise<CapturedPaymentPage>;
  /** Verifies the signature, then reads the event. Returns null for events Kataar does not act on. */
  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, now: Date): PaymentEvent | null;
}

export interface RazorpayCredentials {
  apiUrl: string;
  keyId: string;
  keySecret: string;
}

export interface RazorpayRequest {
  method: typeof HTTP_METHOD.GET | typeof HTTP_METHOD.POST | typeof HTTP_METHOD.PATCH;
  path: string;
  body?: object;
  headers?: Record<string, string>;
}

export interface BankAccount {
  holderName: string;
  accountNumber: string;
  ifsc: string;
}

export interface NewLinkedAccount extends BankAccount {
  /** Ours: Razorpay keeps one account per reference. */
  reference: string;
  legalName: string;
  businessType: BusinessType;
  pan: string;
}

export interface LinkedAccount {
  accountId: string;
  productId: string;
  status: PayoutAccountStatus;
}

export interface TransferRequest {
  /** Names this payout at Razorpay: asking again under the same name never pays twice. */
  payoutId: string;
  accountId: string;
  amountMinor: number;
  currency: string;
  /** When the payout was written down: no transfer of it can be older. */
  since: Date;
}

export type TransferAnswer =
  | { outcome: typeof TRANSFER_OUTCOME.SENT; transferId: string }
  | { outcome: typeof TRANSFER_OUTCOME.REFUSED; reason: string };

export interface RazorpayConfig extends RazorpayCredentials {
  webhookSecret: string;
}

export interface StripeConfig {
  apiUrl: string;
  secretKey: string;
  webhookSecret: string;
}
