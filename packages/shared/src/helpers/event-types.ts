import type { EventCategory } from '../constants/event.ts';
import {
  EVENT_TYPES,
  type EventType,
  SECOND_CATEGORY,
  TYPES_BY_CATEGORY,
} from '../constants/event-types.ts';

const CATEGORY_OF = new Map(
  Object.entries(TYPES_BY_CATEGORY).flatMap(([category, types]) =>
    types.map((type) => [type, category as EventCategory] as const),
  ),
);

export const categoryOfType = (type: EventType): EventCategory => CATEGORY_OF.get(type)!;

/** The types that show in this category without being of it. */
export const alsoShownIn = (category: EventCategory): EventType[] =>
  EVENT_TYPES.filter((type) => SECOND_CATEGORY[type] === category);
