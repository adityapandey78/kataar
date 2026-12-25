import type { Level, Setting, WeatherPlan } from '@kataar/shared';

/** The word for a card, and what it asks of somebody. Who reads it decides by it whether to come, so a trek leader has to agree to every change of the first four. */
export const LEVEL_WORDS: Readonly<Record<Level, { name: string; means: string }>> = {
  everyone: {
    name: 'For everyone',
    means:
      'Flat and short, up to 2 hours with rests: if you can stroll through a market for an evening, you can do this.',
  },
  easy: {
    name: 'Easy',
    means:
      'Up to 4 hours on your feet, partly uphill: you should manage 10 floors of stairs with one short rest.',
  },
  fitness: {
    name: 'Needs fitness',
    means:
      'More than 4 hours, with long steep climbs and no quick way out: come only if you exercise every week and can climb 25 floors without feeling ill.',
  },
  experience: {
    name: 'Needs experience',
    means:
      'You handle steep rock, ropes or deep water yourself, where a mistake can injure or kill: come only if you have done this before.',
  },
  beginners: { name: 'Beginners welcome', means: 'You need nothing but time.' },
  practice: { name: 'Some practice', means: 'You have done it a few times and know the basics.' },
  advanced: { name: 'Advanced', means: 'You do this regularly, and nobody explains the basics.' },
};

/** What an organizer chooses, and what buyers read for it. */
export const WEATHER_WORDS: Readonly<Record<WeatherPlan, { name: string; means: string }>> = {
  goes_ahead: { name: 'It goes ahead', means: 'Goes ahead in rain. Dress for it.' },
  may_move: {
    name: 'It may move',
    means:
      'May move to another date if the weather is dangerous. You hear from the organizer by email.',
  },
  may_be_off: {
    name: 'It may be called off',
    means:
      'May be called off if the weather is dangerous. Then whoever has paid gets all their money back.',
  },
};

export const SETTING_NAMES: Readonly<Record<Setting, string>> = {
  indoors: 'Indoors',
  outdoors: 'Outdoors',
  both: 'Both',
};
