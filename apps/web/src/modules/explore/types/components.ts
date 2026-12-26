import type { ReactNode, Ref } from 'react';
import type { EventCategory } from '@kataar/shared';
import type { CardShape } from '@/common/constants/looks';
import type { SHELF_TITLES } from '@/common/constants/shelf-titles';
import type { EventLine, ListLayout } from '@/modules/explore/constants/page';
import type { Counts, Filters, Results, ShelvesAnswer } from '@/modules/explore/types/explore';
import type {
  ActiveFilter,
  DayGroup,
  FoundEvent,
  TitlePart,
} from '@/modules/explore/types/helpers';

export interface ListLinkProps {
  to: Filters;
  isChosen: boolean;
  className: string;
  onChange(filters: Filters): void;
  children: ReactNode;
}

export interface MonthListProps {
  filters: Filters;
  groups: DayGroup[];
  now: string;
}

export interface DayListProps extends MonthListProps {
  hiddenEventId?: string;
}

export interface ResultListProps {
  layout: ListLayout;
  filters: Filters;
  query: string;
  firstPage: Results;
  hiddenEventId?: string;
}

export interface CategoryDrawingProps {
  category: EventCategory;
  /** The page that brings the events replaces this one, and the drawing moves only there. */
  isWaiting: boolean;
}

export interface ListControlProps {
  filters: Filters;
  counts: Counts | null;
  onChange(filters: Filters): void;
}

export interface FilterMenuProps extends ListControlProps {
  eventCount: number | null;
}

export interface NothingFoundProps {
  filters: Filters;
  city: string | null;
  counts: Counts;
  now: string;
  onChange(filters: Filters): void;
}

export interface SearchBoxProps {
  filters: Filters;
  city: string | null;
  onSearch(q: string): void;
  onFollow(href: string): void;
}

export interface TitleChoiceProps extends ListControlProps {
  headingRef: Ref<HTMLHeadingElement>;
  /** The chosen city, by the name we know for it. */
  city: string | null;
  now: number;
  isByMonth: boolean;
  canOnlyChangeCity: boolean;
  /** Its entrance plays now, and not again on the page that replaces this one. */
  isLoading: boolean;
}

export interface TitleWordProps extends Omit<TitleChoiceProps, 'headingRef' | 'isLoading'> {
  titlePart: TitlePart;
}

export interface ListHeaderProps extends ListControlProps {
  headingRef: Ref<HTMLHeadingElement>;
  /** The chosen city, by the name we know for it. */
  city: string | null;
  now: number;
  eventCount: number | null;
  hasFewEvents: boolean;
  isLoading: boolean;
  onFollow(href: string): void;
}

export interface ResultSummaryProps {
  countText: string | null;
  hasFewEvents: boolean;
  /** So the whole list begins far below. */
  hasShelvesAbove: boolean;
  isLoading: boolean;
  isSearching: boolean;
  filters: Filters;
  chips: ActiveFilter[];
  onChange(filters: Filters): void;
}

export interface FoundEventsProps {
  filters: Filters;
  query: string;
  results: Results;
  hasFewEvents: boolean;
  hasShelvesAbove: boolean;
  onChange(filters: Filters): void;
}

export interface ShelfProps {
  title: string;
  subtitle: string;
  href: string;
  /** "See all" without one. */
  linkText?: string;
  children: ReactNode;
}

export interface NamedShelfProps {
  name: keyof typeof SHELF_TITLES;
  subtitle: string;
  filters: Filters;
  /** None: no shelf. */
  events: FoundEvent[];
  children: ReactNode;
}

export interface EventRowProps {
  events: FoundEvent[];
  now: string;
}

export interface LineListProps {
  events: FoundEvent[];
  line: EventLine;
}

export interface LineProps {
  event: FoundEvent;
  line: EventLine;
}

export interface TileShelfProps {
  filters: Filters;
  counts: Counts;
}

export interface TopShelvesProps {
  filters: Filters;
  shelves: ShelvesAnswer;
  counts: Counts | null;
}

export interface WeekendShelfProps {
  filters: Filters;
  weekend: NonNullable<ShelvesAnswer['weekend']>;
  now: string;
}

export interface DaySectionProps {
  filters: Filters;
  group: DayGroup;
  events: FoundEvent[];
  now: string;
}

export interface LoadedPagesProps extends Pick<
  ResultListProps,
  'layout' | 'filters' | 'hiddenEventId'
> {
  pages: Results[];
  hasDayLimit: boolean;
  now: string;
}

export interface EventGridProps {
  pages: Results[];
  now: string;
  className: string;
  shape: CardShape;
}

export interface BlankCardsProps {
  cards: readonly (readonly [title: string, venue: string])[];
  className: string;
  shape: CardShape;
}
