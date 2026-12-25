import type { ReactNode } from 'react';
import type { Show } from '@/common/types/services';

export interface TopProps {
  lead: Show | undefined;
  others: Show[];
  now: string;
  noneYet: boolean;
  /** What did not load. */
  message: ReactNode;
}
