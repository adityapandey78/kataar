import { type EventCategory, type EventType, TYPE_NAMES } from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';

/** A page that somebody opened before a release can be told of a category it does not know. That must not take the page down. */
export const findCategory = (category: EventCategory) =>
  (CATEGORIES as Partial<typeof CATEGORIES>)[category] ?? CATEGORIES.other;

/** Events made before there were types have only their category, and a new type may be younger than this page. */
export const eventTypeLabel = ({
  type,
  category,
}: {
  type: EventType | null;
  category: EventCategory;
}): string => {
  const known: { one: string } | undefined = type ? TYPE_NAMES[type] : undefined;
  return (known ?? findCategory(category)).one;
};
