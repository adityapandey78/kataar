import type { EventCategory } from '@kataar/shared';

/** `many` for a list of them, `one` for a single event. */
export const CATEGORIES: Readonly<Record<EventCategory, { many: string; one: string }>> = {
  music: { many: 'Music', one: 'Music' },
  comedy: { many: 'Comedy', one: 'Comedy' },
  theatre: { many: 'Theatre', one: 'Theatre' },
  dance: { many: 'Dance', one: 'Dance' },
  sports: { many: 'Sports', one: 'Sports' },
  festival: { many: 'Festivals', one: 'Festival' },
  workshop: { many: 'Workshops', one: 'Workshop' },
  talk: { many: 'Talks', one: 'Talk' },
  other: { many: 'Other', one: 'Other' },
};
