import type { Order, Show, Team } from '@/common/types/services';

export interface NeedsYouProps {
  ordersWithRefusedRefund: Order[];
  drafts: Show[];
  upcoming: Show[];
  now: string;
  invitations: Team['invitations'];
}
