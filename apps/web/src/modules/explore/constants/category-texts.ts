import { EVENT_CATEGORY, type EventCategory } from '@kataar/shared';

interface Texts {
  /** Over its list. Longer than the word for a choice, where that would say too little. */
  title: string;
  about: string;
  none: string;
}

export const CATEGORY_TEXTS: Readonly<Record<EventCategory, Texts>> = {
  [EVENT_CATEGORY.MUSIC]: {
    title: 'Music',
    about: 'Songs you know by heart, and bands you can say you saw first.',
    none: 'The stage is quiet. The next concert shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.NIGHTLIFE]: {
    title: 'Parties and nightlife',
    about: 'Floors to dance on, quizzes to win, and people you have not met yet.',
    none: 'An early night, then. The next party shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.COMEDY]: {
    title: 'Comedy',
    about: 'Solo shows, open mics and improv, for a week that could use a laugh.',
    none: 'No jokes to announce. The next show is listed here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.THEATRE]: {
    title: 'Theatre',
    about: 'Plays, musicals, magic and folk theatre, live, with no pause button.',
    none: 'The curtain is down between two plays. The next one shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.DANCE]: {
    title: 'Dance',
    about: 'Sit back for Kathak, or get up for salsa.',
    none: 'The floor is free. The next show or dance night is listed here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.FESTIVAL]: {
    title: 'Festivals',
    about: 'Garba, Holi, music, food and markets: the days worth planning a month around.',
    none: 'We are between two festivals. The next one shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.SPORTS]: {
    title: 'Sports',
    about: 'Shout from the stands, or pin on a number and play.',
    none: 'No match and no run at the moment. The next one shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.OUTDOORS]: {
    title: 'Outdoor activities',
    about: 'Treks, camps, rafting and walks: turn up at the meeting point, come back with a story.',
    none: 'Nobody is setting out just now. The next trek or walk shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.WORKSHOP]: {
    title: 'Workshops',
    about: 'Go in curious, come out able to do something.',
    none: 'No class has a date right now. The next one shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.FOOD]: {
    title: 'Food and drinks',
    about: 'Long tables, small tastings and feasts, cooked for one date and not for every day.',
    none: 'The table is not set yet. The next one shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.TALK]: {
    title: 'Talks and poetry',
    about: 'Poets, authors and people who know their subject, in the same room as you.',
    none: 'The microphone is off. The next talk or poetry evening shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.EXHIBITION]: {
    title: 'Exhibitions',
    about: 'Art, light and big ideas, to walk through at your own pace.',
    none: 'The walls are bare at the moment. The next exhibition shows here as soon as it goes on sale.',
  },
  [EVENT_CATEGORY.OTHER]: {
    title: 'Other events',
    about: 'Good things that fit no box.',
    none: 'Everything we have right now fits a category.',
  },
};
