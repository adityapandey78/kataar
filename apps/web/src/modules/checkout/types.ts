import type { CheckoutView, HoldView, Json } from '@kataar/shared';
import type { EventSummary, TicketLine } from '@/common/types/event';

export type Hold = Json<HoldView>;
export type Checkout = Json<CheckoutView>;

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
  /** Letting the hold go: under way, or why it was refused. */
  release: { busy: boolean; error: string | null };
  /** The first new ticket, once it is known which one that is. */
  ticketHref: string;
  exploreHref: string;
  onPay(): void;
  onRelease(): void;
}
