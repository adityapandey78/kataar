import type { ListedEvent, SeriesDate } from '@kataar/shared';
import type { ComingDate } from '@/modules/discover/types/domain.js';

export interface Store {
  orgId: string;
  name: string;
  slug: string;
}

export type ComingEvent = Omit<ListedEvent, 'series'> &
  SeriesDate &
  ComingDate & { isPass: boolean };
