import type { RefundStatus } from '@kataar/shared';
import type { EventDetails, EventSummary, TicketLine } from '@/common/types/event';
import type { CheckoutState } from '@/modules/checkout/constants/checkout';
import type { Problem } from '@/modules/checkout/types/helpers';

export interface CheckoutLoadingProps {
  storeSlug: string;
  orderProblem: Problem | null;
  signInError: string | null;
  onRetrySignIn(): Promise<void>;
  isUnreachable: boolean;
}

export interface CheckoutScreenProps {
  storeSlug: string;
  storeName: string;
  event: EventSummary & Pick<EventDetails, 'cancelled'>;
  /** Whoever lets some tickets go may have to wait again. */
  hasWaitingRoom: boolean;
  tickets: TicketLine[];
  /** Booking fee included. */
  totalMinor: number;
  bookingFeeMinor: number;
  currency: string;
  secondsLeft: number;
  state: CheckoutState;
  refundStatus: RefundStatus;
  /** The API does not let these tickets go then before the time runs out. */
  hasStartedPayment: boolean;
  problem: Problem | null;
  isUnreachable: boolean;
  release: { busy: boolean; error: string | null };
  ticketHref: string;
  exploreHref: string;
  onPay(): void;
  onRelease(): void;
}
