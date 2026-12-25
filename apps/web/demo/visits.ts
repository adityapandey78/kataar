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

const OF_WALKS: OutingLevel[] = ['everyone'];
/** How hard these can be. An event takes the one its place in the list gives it. */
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
/** One in so many says nothing, and the listing check asks for it. */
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

/** What visitors of the demo's outings and exhibitions have to know. For whatever does not have it yet, so that older databases get it as well. */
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
};
