import type { PaidBy } from '@kataar/shared';
import type { Told } from '@/common/types/components';
import type { EventDetails, SeriesDates } from '@/common/types/event';
import type { DatesOfEvent } from '@/modules/event/types/components';
import type { Held, Selection } from '@/modules/event/types/helpers';

export interface Picked {
  eventId: string;
  seats: number[];
  quantities: Selection['quantities'];
  /** What it cost then, and the batches it was from. */
  totalMinor: number;
  seen: string[];
}

export interface PageProps {
  storeSlug: string;
  storeName: string;
  event: EventDetails;
  /** Null for an event with one date, and when the dates did not come. */
  series: SeriesDates | null;
}

export interface OneDateProps extends Omit<PageProps, 'series'> {
  /** What was picked on the date before. */
  carried: { selection: Selection; wasPicked: boolean };
  dates: Omit<DatesOfEvent, 'onChoose'> | null;
  onChoose(id: string, selection: Selection): void;
}

export type Sold = Held & { paidBy: PaidBy; cancelled?: true };

export interface PaymentProps {
  held: Held;
  timezone: string;
  usual: PaidBy;
  onSold(paidBy: PaidBy): void;
  onLetGo(): void;
  onGone(why: Told): void;
}
