import { EVENT_CATEGORY, type EventCategory } from '@kataar/shared';
import {
  Comedy,
  Dance,
  Exhibitions,
  Festivals,
  Food,
  type Icon,
  Music,
  Nightlife,
  Other,
  Outdoors,
  Sports,
  Talks,
  Theatre,
  Workshops,
} from '@/common/components/icons';

/** `many` for a list of them, `one` for a single event that did not say more. */
export const CATEGORIES: Readonly<
  Record<EventCategory, { many: string; one: string; Icon: Icon }>
> = {
  [EVENT_CATEGORY.MUSIC]: { many: 'Music', one: 'Concert', Icon: Music },
  [EVENT_CATEGORY.NIGHTLIFE]: { many: 'Nightlife', one: 'Night out', Icon: Nightlife },
  [EVENT_CATEGORY.COMEDY]: { many: 'Comedy', one: 'Comedy show', Icon: Comedy },
  [EVENT_CATEGORY.THEATRE]: { many: 'Theatre', one: 'Theatre show', Icon: Theatre },
  [EVENT_CATEGORY.DANCE]: { many: 'Dance', one: 'Dance show', Icon: Dance },
  [EVENT_CATEGORY.SPORTS]: { many: 'Sports', one: 'Sports event', Icon: Sports },
  [EVENT_CATEGORY.OUTDOORS]: { many: 'Outdoors', one: 'Outdoor activity', Icon: Outdoors },
  [EVENT_CATEGORY.FESTIVAL]: { many: 'Festivals', one: 'Festival', Icon: Festivals },
  [EVENT_CATEGORY.WORKSHOP]: { many: 'Workshops', one: 'Workshop', Icon: Workshops },
  [EVENT_CATEGORY.FOOD]: { many: 'Food', one: 'Food event', Icon: Food },
  [EVENT_CATEGORY.TALK]: { many: 'Talks', one: 'Talk', Icon: Talks },
  [EVENT_CATEGORY.EXHIBITION]: { many: 'Exhibitions', one: 'Exhibition', Icon: Exhibitions },
  [EVENT_CATEGORY.OTHER]: { many: 'Other events', one: 'Event', Icon: Other },
};
