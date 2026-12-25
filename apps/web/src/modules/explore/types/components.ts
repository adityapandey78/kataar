import type { ReactNode, Ref } from 'react';
import type { EventCategory } from '@kataar/shared';
import type { ListLayout } from '@/modules/explore/constants/page';
import type { Counts, Filters, Results } from '@/modules/explore/types/explore';
import type { DayGroup } from '@/modules/explore/types/helpers';

export interface ListLinkProps {
  to: Filters;
  isChosen: boolean;
  className: string;
  onChange(next: Filters): void;
  children: ReactNode;
}

export interface DayListProps {
  filters: Filters;
  groups: DayGroup[];
  now: string;
  without?: string;
}

export interface ResultListProps {
  view: ListLayout;
  filters: Filters;
  query: string;
  first: Results;
  /** This one stands above the list already. */
  without?: string;
}

export interface CategoryDrawingProps {
  category: EventCategory;
  /** The page that brings the events replaces this one, and only there it moves. */
  waiting: boolean;
}

export interface CategoryRowProps {
  filters: Filters;
  counts: Counts | null;
  onChange(next: Filters): void;
}

export interface FilterMenuProps {
  filters: Filters;
  /** What there is to choose from. Null while nobody knows. */
  counts: Counts | null;
  /** How many events there are now. Null while nobody knows. */
  total: number | null;
  onChange(next: Filters): void;
}

export interface NothingFoundProps {
  filters: Filters;
  city: string | null;
  counts: Counts;
  now: string;
  onChange(next: Filters): void;
}

export interface SearchBoxProps {
  filters: Filters;
  /** The chosen one, by the name it has in the title. */
  city: string | null;
  onSearch(q: string): void;
  onFollow(href: string): void;
}

export interface TitleChoiceProps {
  heading?: Ref<HTMLHeadingElement>;
  filters: Filters;
  /** The name we know for the chosen city. */
  city: string | null;
  counts: Counts | null;
  now: number;
  /** Its days are chosen by the month. */
  byMonth?: boolean;
  /** With a handful of events only another city is worth a press. */
  onlyCity?: boolean;
  /** The page is on its way. The one that replaces it must not do this again. */
  arriving?: boolean;
  onChange(next: Filters): void;
}

export interface TypeWordsProps {
  filters: Filters;
  counts: Counts | null;
  onChange(next: Filters): void;
}
