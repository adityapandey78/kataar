import {
  LEVELS,
  MAX_OPENING_HOURS,
  MAX_THING,
  MAX_THINGS,
  SETTINGS,
  type Visit,
  WEATHER_PLANS,
} from '@kataar/shared';
import { VisitDto } from '@/modules/catalog/dto/visit.dto.js';
import {
  about,
  list,
  object,
  oneOf,
  optional,
  orNull,
  short,
  text,
  yesNo,
} from '@/openapi/schema.js';
import type { Schema } from '@/openapi/types/openapi.js';

const level = oneOf(LEVELS);
const weather = oneOf(WEATHER_PLANS);
const setting = oneOf(SETTINGS);
const things = list(short(MAX_THING), { maxItems: MAX_THINGS });

/** Questions for events that people take part in or drop in to, as they are sent. */
export const visitFields = {
  level: optional(
    about(
      orNull(level),
      'How hard it is. `everyone`, `easy`, `fitness` and `experience` are for outings, the other three for classes; buyers read only a word that fits the type. An outing stands under Outdoor activities once this and `weather` are said.',
    ),
  ),
  included: optional(things),
  notIncluded: optional(things),
  bring: optional(about(things, 'What people should bring. It stands on their tickets too.')),
  weather: optional(about(orNull(weather), 'What happens in bad weather.')),
  openingHours: optional(
    about(
      orNull(short(MAX_OPENING_HOURS)),
      'In your own words, closed days too: "Tue to Sun, 11:00 am to 7:00 pm. Closed on Mondays."',
    ),
  ),
  setting: optional(about(orNull(setting), 'Null: as usual for its type.')),
  forChildren: optional(
    about(orNull(yesNo), 'Made for them, not only allowed. Null: as usual for its type.'),
  ),
};
export const newVisit = {
  dto: VisitDto,
  schema: about(
    object<VisitDto>(visitFields),
    'What is left out stays as it is. Null, or an empty list, takes an answer back.',
  ),
};

/** The same, as they are answered. */
export const visit: { [K in keyof Visit]: Schema<Visit[K]> } = {
  level: orNull(level),
  included: list(text),
  notIncluded: list(text),
  bring: list(text),
  weather: orNull(weather),
  openingHours: orNull(text),
  setting: about(orNull(setting), 'Null: nobody said.'),
  forChildren: about(orNull(yesNo), 'Null: nobody said.'),
};
