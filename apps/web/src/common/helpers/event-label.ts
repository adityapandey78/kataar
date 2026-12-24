import type { EventCategory, EventType } from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { TYPES } from '@/common/constants/event-types';

/** A page that somebody opened before a release can be told of a category it does not know. That must not take the page down. */
export const categoryOf = (category: EventCategory) => (CATEGORIES as Partial<typeof CATEGORIES>)[category] ?? CATEGORIES.other;

/** What one event is called: "Trek". Events made before there were types have only their category, and a new type may be younger than this page. */
export function labelOf({ type, category }: { type: EventType | null; category: EventCategory }): string {
  const known: { one: string } | undefined = type ? TYPES[type] : undefined;
  return (known ?? categoryOf(category)).one;
}
