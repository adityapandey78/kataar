import { type EventCategory, type EventType, TYPE_NAMES } from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';

/** A page that somebody opened before a release can be told of a category it does not know. That must not take the page down. */
export const categoryOf = (category: EventCategory) =>
  (CATEGORIES as Partial<typeof CATEGORIES>)[category] ?? CATEGORIES.other;

/** What one event is called: "Trek". Events made before there were types have only their category, and a new type may be younger than this page. */
export const labelOf = ({
  type,
  category,
}: {
  type: EventType | null;
  category: EventCategory;
}): string => {
  const known: { one: string } | undefined = type ? TYPE_NAMES[type] : undefined;
  return (known ?? categoryOf(category)).one;
};
