import type { ReactNode } from 'react';
import type { OrderDetails, ShowName } from '@/common/types/services';
import type { Filters } from '@/modules/orders/helpers/order-filters';

export interface OrderToolsProps {
  filters: Filters;
  shows: ShowName[];
  /** Where the days are that somebody chooses. */
  timeZone: string;
  onChange(change: Partial<Filters>): void;
}

export interface OrderScreenProps {
  order: OrderDetails;
  mayRefund: boolean;
  mayRetry: boolean;
  /** Of an order that was not paid through Kataar. */
  mayCancel: boolean;
  /** Shown when the order could not be read again. */
  outdated: ReactNode;
  onRefund(): Promise<unknown>;
  /** Sends what was refused once more. */
  onRetry(): Promise<unknown>;
  onCancelled(): unknown;
}
