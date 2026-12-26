import type { OrderDetails, ShowName } from '@/common/types/services';
import type { OrderFilters } from '@/modules/orders/helpers/order-filters';

export interface OrderFilterBarProps {
  filters: OrderFilters;
  shows: ShowName[];
  timeZone: string;
  onChange(change: Partial<OrderFilters>): void;
}

export interface OrderActionsProps {
  order: OrderDetails;
  canRefund: boolean;
  canCancel: boolean;
  onRefund(): Promise<unknown>;
  onCancelled(): unknown;
}
