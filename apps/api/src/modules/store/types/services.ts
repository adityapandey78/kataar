import type { ListedEvent, SeriesDate } from '@kataar/shared';
import type { ComingDate } from '@/modules/discover/types/domain.js';

export interface Store {
  orgId: string;
  name: string;
  slug: string;
}

/** Published and not over, with all that a card or a list of dates says about it. */
export type ComingEvent = Omit<ListedEvent, 'series'> &
  SeriesDate &
  ComingDate & { isPass: boolean };
