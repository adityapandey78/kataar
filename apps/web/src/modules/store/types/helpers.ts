import type { ListedEvent } from '@/common/types/event';

export interface Shelves {
  /** The one event the page is about: the first that still has tickets, or else the first on sale. */
  lead: ListedEvent | undefined;
  more: ListedEvent[];
  closed: ListedEvent[];
}
