import type { EventDetails } from '@/common/types/event';
import type { Checkout, Hold } from '@/modules/checkout/types/checkout';

export interface Order {
  hold: Hold;
  checkout: Checkout | null;
  event: EventDetails;
  clockOffsetMs: number;
}
