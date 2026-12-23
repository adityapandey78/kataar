import type { EventCategory } from '@kataar/shared';
import { Comedy, Dance, Festivals, type Icon, Music, Other, Sports, Talks, Theatre, Workshops } from '@/common/components/icons';

/** `many` for a list of them, `one` for a single event. */
export const CATEGORIES: Readonly<Record<EventCategory, { many: string; one: string; Icon: Icon }>> = {
  music: { many: 'Music', one: 'Music', Icon: Music },
  comedy: { many: 'Comedy', one: 'Comedy', Icon: Comedy },
  theatre: { many: 'Theatre', one: 'Theatre', Icon: Theatre },
  dance: { many: 'Dance', one: 'Dance', Icon: Dance },
  sports: { many: 'Sports', one: 'Sports', Icon: Sports },
  festival: { many: 'Festivals', one: 'Festival', Icon: Festivals },
  workshop: { many: 'Workshops', one: 'Workshop', Icon: Workshops },
  talk: { many: 'Talks', one: 'Talk', Icon: Talks },
  other: { many: 'Other', one: 'Other', Icon: Other },
};
