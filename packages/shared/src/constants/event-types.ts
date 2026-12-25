import type { EventCategory } from './event.ts';

/**
 * What an event can be, by the category it stands in. An organizer picks one of them, and everything else follows from it.
 * The word is also an address and stands in the database, so one that is merged is never renamed. What people read is up to each app.
 */
export const TYPES_BY_CATEGORY = {
  music: [
    'film-and-pop',
    'indie-and-rock',
    'hip-hop',
    'electronic',
    'indian-classical',
    'ghazal-and-sufi',
    'folk-music',
    'jazz-and-blues',
    'devotional',
    'jams-and-karaoke',
  ],
  nightlife: ['club-nights', 'themed-parties', 'quiz-and-game-nights', 'social-mixers'],
  comedy: ['stand-up', 'comedy-open-mics', 'improv-and-sketch'],
  theatre: ['plays', 'musicals', 'childrens-theatre', 'magic-and-circus', 'folk-theatre'],
  dance: ['classical-and-folk-dance', 'contemporary-dance', 'social-dance'],
  sports: ['matches', 'match-screenings', 'runs-and-rides', 'tournaments'],
  outdoors: [
    'treks',
    'camping',
    'water-sports',
    'adventure-sports',
    'nature-walks',
    'walks-and-day-trips',
  ],
  festival: [
    'garba',
    'holi',
    'new-year',
    'christmas',
    'celebrations',
    'music-festivals',
    'food-festivals',
    'fairs-and-markets',
    'fan-events',
    'art-and-book-festivals',
  ],
  workshop: [
    'art-and-craft',
    'cooking',
    'photo-film-and-writing',
    'music-and-dance-classes',
    'yoga-and-wellness',
    'business-and-tech',
    'childrens-camps',
  ],
  food: ['supper-clubs', 'tastings', 'feasts'],
  talk: ['lectures', 'poetry-and-storytelling', 'conferences', 'meetups'],
  exhibition: ['art-and-photography', 'immersive-shows', 'trade-fairs'],
} as const satisfies Partial<Record<EventCategory, readonly string[]>>;

export type EventType = (typeof TYPES_BY_CATEGORY)[keyof typeof TYPES_BY_CATEGORY][number];
export const EVENT_TYPES: readonly EventType[] = Object.values(TYPES_BY_CATEGORY).flat();

/** People look for these in a second category too. Ours to decide: an organizer would pick the busiest one. */
export const SECOND_CATEGORY: Partial<Record<EventType, EventCategory>> = {
  'runs-and-rides': 'outdoors',
  garba: 'dance',
  'new-year': 'nightlife',
  'music-festivals': 'music',
  'food-festivals': 'food',
  'fairs-and-markets': 'exhibition',
  cooking: 'food',
};
