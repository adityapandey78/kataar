import {
  alsoShownIn,
  type EventCategory,
  type EventType,
  type OutingLevel,
  TYPES_BY_CATEGORY,
  type Visit,
  WEATHER_PLANS,
} from '@kataar/shared';
import type { openLocalDatabase } from '../../api/test/fakes/local-database.ts';
import { LARGE_CITIES } from './india-events.ts';

const OF_WALKS: OutingLevel[] = ['everyone'];
const LEVELS: Partial<Record<EventType, OutingLevel[]>> = {
  treks: ['easy', 'fitness', 'fitness', 'experience'],
  camping: ['everyone', 'easy'],
  'water-sports': ['easy', 'fitness'],
  'adventure-sports': ['fitness', 'experience'],
  'nature-walks': OF_WALKS,
  'walks-and-day-trips': OF_WALKS,
  'runs-and-rides': ['easy', 'fitness'],
};
const DROPPED_IN: EventType[] = [...TYPES_BY_CATEGORY.exhibition, ...alsoShownIn('exhibition')];
const HOURS = [
  'Every day 11 am to 7 pm. Closed on Mondays.',
  'Tuesday to Sunday, 10 am to 8 pm. Last entry at 7 pm.',
  'Every day 10 am to 9 pm.',
];
/** Some of these are made for children as well. */
const OF_FAMILIES: EventType[] = [
  'magic-and-circus',
  'folk-theatre',
  'art-and-craft',
  'cooking',
  'fairs-and-markets',
  'art-and-book-festivals',
  'poetry-and-storytelling',
  'immersive-shows',
];
const SILENT = 6;

interface Told {
  id: string;
  category: EventCategory;
  type: EventType;
}

const visitOf = ({ type }: Told, nth: number): Partial<Visit> => {
  if (DROPPED_IN.includes(type)) {
    return { openingHours: HOURS[nth % HOURS.length]! };
  }
  const levels = LEVELS[type]!;
  return {
    level: levels[nth % levels.length]!,
    weather: WEATHER_PLANS[nth % WEATHER_PLANS.length]!,
    included:
      type === 'camping'
        ? ['tent and sleeping bag', 'dinner and breakfast', 'guide']
        : ['guide', 'breakfast'],
    notIncluded: ['the way to the meeting point'],
    bring: ['1 litre of water', 'closed shoes', 'a light rain jacket'],
    ...(type === 'nature-walks' && nth % 2 === 0 ? { forChildren: true } : {}),
  };
};

/** For whatever does not have it yet, so that older databases get it as well. */
export const tellVisitors = async (
  db: ReturnType<typeof openLocalDatabase>,
  slugs: string[],
): Promise<void> => {
  const { rows } = await db.query<Told>(
    `select events.id, events.category, events.type from events join organization on organization.id = events.org_id
     where slug = any($1) and type = any($2) and level is null and weather is null and opening_hours is null order by coalesce(series_id, events.id), events.id`,
    [slugs, [...Object.keys(LEVELS), ...DROPPED_IN]],
  );
  const told = rows.flatMap((event, nth) =>
    nth % SILENT === SILENT - 1 ? [] : [{ id: event.id, ...visitOf(event, nth) }],
  );
  await db.query(
    `update events set level = told.level, weather = told.weather, included = coalesce(told.included, '{}'), not_included = coalesce(told."notIncluded", '{}'), bring = coalesce(told.bring, '{}'),
       opening_hours = told."openingHours", for_children = told."forChildren"
     from jsonb_to_recordset($1::jsonb) as told(id uuid, level text, weather text, included text[], "notIncluded" text[], bring text[], "openingHours" text, "forChildren" boolean) where events.id = told.id`,
    [JSON.stringify(told)],
  );
  await db.query(
    `update events set for_children = true from organization where organization.id = events.org_id and slug = any($1) and type = any($2)
     and for_children is null and min_age is null and abs(hashtext(events.id::text)) % 2 = 0`,
    [slugs, OF_FAMILIES],
  );
};

/** What a person at Kataar would choose: one of each organizer in a city, in the large ones. Once, so that what you change with \`pnpm operator\` stays. */
export const pickSome = async (
  db: ReturnType<typeof openLocalDatabase>,
  slugs: string[],
): Promise<void> => {
  await db.query(
    `update events set picked_at = now() where id in (
       select distinct on (events.org_id, venues.city) events.id from events join venues on venues.id = events.venue_id join organization on organization.id = events.org_id
       where slug = any($1) and venues.city = any($2) and events.status = 'on_sale' and events.cancelled_at is null and events.series_id is null and events.poster_id is not null
         and events.starts_at > now() and abs(hashtext(slug || venues.city)) % 4 = 0
       order by events.org_id, venues.city, events.starts_at)
     and not exists (select 1 from events picked join organization on organization.id = picked.org_id where slug = any($1) and picked.picked_at is not null)`,
    [slugs, LARGE_CITIES],
  );
};
