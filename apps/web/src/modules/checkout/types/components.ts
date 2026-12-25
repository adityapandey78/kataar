import type { ReactNode } from 'react';
import type { Problem } from '@/modules/checkout/types/helpers';

export interface CheckoutFrameProps {
  glow: string;
  /** What hangs from the slot. */
  ticket: ReactNode;
  /** On a phone it is only in the way of the words once there is no ticket to come. */
  hideTicket?: boolean;
  children: ReactNode;
}

export interface CheckoutLoadingProps {
  storeSlug: string;
  /** Why there is no such order for this person. */
  refused: Problem | null;
  /** Why it could not be found out who they are. */
  unknown: string | null;
  onAskWho(): Promise<void>;
  /** The order did not come, and is being asked for again and again. */
  unreachable: boolean;
}
