import type { ReactNode } from 'react';
import type { MyTickets } from '@/common/types/services';

export interface HomePageProps {
  email: string | null;
  mine: MyTickets;
  offset: number;
  reload(): Promise<unknown>;
  /** Said above them when they could not be asked for again. */
  outdated: ReactNode;
}
