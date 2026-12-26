import type {
  AskedSetting,
  DiscoverSort,
  EventCategory,
  EventType,
  Language,
  OutingLevel,
  ShelfCandidate,
} from '@kataar/shared';
import type { RecordedEvent } from './recording.ts';

/** With its dates moved, and closed when it has begun. */
export interface DemoEvent extends RecordedEvent {
  id: string;
  /** In the recording. A visit remembers it in place of the id. */
  place: number;
  startsAt: Date;
  storeSlug: string;
}

/** What Explore shows always has a card. */
export interface ShownEvent extends DemoEvent {
  card: NonNullable<RecordedEvent['card']>;
  isPicked: boolean;
  /** 0 went on sale last. */
  newness: number;
}

export interface DiscoverQuestion {
  q: string | null;
  category: EventCategory | null;
  type: EventType | null;
  city: string | null;
  from: Date | null;
  to: Date | null;
  maxPriceMinor: number | null;
  language: Language | null;
  setting: AskedSetting | null;
  isForChildren: boolean;
  level: OutingLevel | null;
  isPicked: boolean;
  perDay: number;
  sort: DiscoverSort;
  limit: number;
  /** How many of the list were on the pages before. */
  cursor: number;
}

export type Filters = Record<
  'inCity' | 'ofKind' | 'inLanguage' | 'inSetting' | 'forTheYoung' | 'ofLevel' | 'forPrice',
  (event: ShownEvent) => boolean
>;

export interface ListedEvent extends ShownEvent {
  /** Null: it runs already, or the list does not stand by day. */
  day: string | null;
  /** How many match on that day. */
  ofDay: number;
}

export type Choice = keyof Filters;

export type CardCandidate = ShelfCandidate & Pick<ShownEvent, 'card'>;
