import type { ReactNode } from 'react';
import type { MyTickets } from '@/common/types/services';

export interface TicketsOverviewProps {
  email: string | null;
  myTickets: MyTickets;
  /** How far this device's clock is behind the server's. */
  clockOffsetMs: number;
  reloadError: ReactNode;
  onReload(): Promise<unknown>;
}
