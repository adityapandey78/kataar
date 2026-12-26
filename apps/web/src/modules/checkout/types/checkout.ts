import type { CheckoutView, HoldView, Json } from '@kataar/shared';
import type { EventDetails } from '@/common/types/event';

export type Hold = Json<HoldView>;

export type Checkout = Json<CheckoutView>;

export interface Order {
  hold: Hold;
  checkout: Checkout | null;
  event: EventDetails;
  clockOffsetMs: number;
}
