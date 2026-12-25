import type { EventCategory } from '@kataar/shared';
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
  music: { many: 'Music', one: 'Concert', Icon: Music },
  nightlife: { many: 'Nightlife', one: 'Night out', Icon: Nightlife },
  comedy: { many: 'Comedy', one: 'Comedy show', Icon: Comedy },
  theatre: { many: 'Theatre', one: 'Theatre show', Icon: Theatre },
  dance: { many: 'Dance', one: 'Dance show', Icon: Dance },
  sports: { many: 'Sports', one: 'Sports event', Icon: Sports },
  outdoors: { many: 'Outdoors', one: 'Outdoor activity', Icon: Outdoors },
  festival: { many: 'Festivals', one: 'Festival', Icon: Festivals },
  workshop: { many: 'Workshops', one: 'Workshop', Icon: Workshops },
  food: { many: 'Food', one: 'Food event', Icon: Food },
  talk: { many: 'Talks', one: 'Talk', Icon: Talks },
  exhibition: { many: 'Exhibitions', one: 'Exhibition', Icon: Exhibitions },
  other: { many: 'Other events', one: 'Event', Icon: Other },
};
