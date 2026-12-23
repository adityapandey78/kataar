import type { CheckoutView, HoldView, Json, RefundStatus } from '@kataar/shared';
import type { EventSummary, TicketLine } from '@/common/types/event';

export type Hold = Json<HoldView>;
export type Checkout = Json<CheckoutView>;

/** What Razorpay's window last said. `paid` is not proof: the tickets come once its signed message has reached the API. */
export type PaymentWindow = 'closed' | 'open' | 'paid';

export interface CheckoutScreenProps {
  storeSlug: string;
  event: EventSummary;
  lines: TicketLine[];
  totalMinor: number;
  currency: string;
  /** Seconds left to pay. */
  secondsLeft: number;
  /**
   * `ready`: can pay (or claim, when the total is 0). `paying`: the provider's window is open. `confirming`: it says that it was
   * paid, and the API has not heard yet. `confirmed`: tickets issued. `expired`: time ran out. `refunding`: paid too late, money is
   * going back, or already has: `refund` says which. `cancelled`: the organizer refunded the order afterwards.
   */
  state: 'ready' | 'paying' | 'confirming' | 'confirmed' | 'expired' | 'refunding' | 'cancelled';
  refund: RefundStatus;
  /** A payment was begun, so the API does not let these tickets go before the time runs out. */
  started: boolean;
  error: string | null;
  /** Kataar does not answer at the moment. The page goes on asking. */
  unreachable: boolean;
  /** Letting the hold go: under way, or why it was refused. */
  release: { busy: boolean; error: string | null };
  /** The first new ticket, once it is known which one that is. */
  ticketHref: string;
  exploreHref: string;
  onPay(): void;
  onRelease(): void;
}
