import type { PaidBy } from '@kataar/shared';
import type { NoticeContent } from '@/common/types/components';
import type { EventDetails, SeriesDates } from '@/common/types/event';
import type { SeriesDatesProps } from '@/modules/event/types/components';
import type { HeldTickets, Selection } from '@/modules/event/types/helpers';

export interface PendingSelection {
  eventId: string;
  seats: number[];
  quantities: Selection['quantities'];
  totalMinor: number;
  seen: string[];
}

export interface EventPageProps {
  storeSlug: string;
  storeName: string;
  event: EventDetails;
  /** Null for an event with one date, and when the dates did not come. */
  series: SeriesDates | null;
}

export interface CarriedSelection {
  selection: Selection;
  wasPicked: boolean;
}

export interface EventDatePageProps extends Omit<EventPageProps, 'series'> {
  carried: CarriedSelection;
  dates: Omit<SeriesDatesProps, 'onChoose'> | null;
  onChoose(id: string, selection: Selection): void;
}

export type CompletedSale = HeldTickets & { paidBy: PaidBy; isCancelled?: true };

export interface PaymentProps {
  held: HeldTickets;
  timezone: string;
  lastPaymentMethod: PaidBy;
  onSold(paidBy: PaidBy): void;
  onReleased(): void;
  onExpired(reason: NoticeContent): void;
}
