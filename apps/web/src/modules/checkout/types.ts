import type { CheckoutView, HoldView, Json, RefundStatus } from '@kataar/shared';
import type { EventDetails, EventSummary, TicketLine } from '@/common/types/event';
import type { Problem } from '@/modules/checkout/helpers/says';

export type Hold = Json<HoldView>;
export type Checkout = Json<CheckoutView>;

/** What Razorpay's window last said. `paid` is not proof: the tickets come once its signed message has reached the API. */
export type PaymentWindow = 'closed' | 'open' | 'paid';

export interface CheckoutScreenProps {
  storeSlug: string;
  storeName: string;
  event: EventSummary & Pick<EventDetails, 'cancelled'>;
  /** Its tickets are chosen in turns, so whoever lets some go may have to wait again. */
  inTurns: boolean;
  lines: TicketLine[];
  /** All that they pay, booking fee included. */
  totalMinor: number;
  bookingFeeMinor: number;
  currency: string;
  /** Seconds left to pay. */
  secondsLeft: number;
  /**
   * `ready`: can pay (or claim, when the total is 0). `paying`: the provider's window is open. `confirming`: it says that it was
   * paid, and the API has not heard yet. `confirmed`: tickets issued. `expired`: time ran out. `refunding`: paid too late, money is
   * going back, or already has: `refund` says which. `cancelled`: the organizer refunded the order afterwards, or called off the event.
   */
  state: 'ready' | 'paying' | 'confirming' | 'confirmed' | 'expired' | 'refunding' | 'cancelled';
  refund: RefundStatus;
  /** A payment was begun, so the API does not let these tickets go before the time runs out. */
  started: boolean;
  problem: Problem | null;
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
