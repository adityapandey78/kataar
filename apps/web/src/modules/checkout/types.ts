import type { EventSummary, TicketLine } from '@/common/types/event';

export interface Hold {
  id: string;
  eventId: string;
  status: 'active' | 'confirmed' | 'released' | 'expired';
  totalMinor: number;
  currency: string;
  checkoutId: string | null;
  expiresAt: string;
  seats: { section: string; row: string; number: number }[];
  generalAdmission: { sectionId: string; quantity: number }[];
  /** The server's clock when it answered. */
  now: string;
}

export type CheckoutStatus = 'opening' | 'awaiting_payment' | 'completed' | 'refunding' | 'refunded' | 'failed' | 'expired';

export interface Checkout {
  id: string;
  holdId: string;
  status: CheckoutStatus;
  amountMinor: number;
  currency: string;
  clientParams: Record<string, string> | null;
  failureReason: string | null;
  expiresAt: string;
}

export interface CheckoutScreenProps {
  storeSlug: string;
  event: EventSummary;
  lines: TicketLine[];
  totalMinor: number;
  currency: string;
  /** Seconds left to pay. */
  secondsLeft: number;
  /**
   * `ready`: can pay (or claim, when the total is 0). `paying`: the provider's window is open or the payment is being
   * confirmed. `confirmed`: tickets issued. `expired`: time ran out. `refunding`: paid too late, money is going back.
   */
  state: 'ready' | 'paying' | 'confirmed' | 'expired' | 'refunding';
  error: string | null;
  onPay(): void;
  onRelease(): void;
}
