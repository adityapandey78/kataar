import type { EventCategory, EventType, Language } from '@kataar/shared';
import type { openLocalDatabase } from '../../api/test/fakes/local-database.ts';
import type { Person } from './client.ts';

type Database = ReturnType<typeof openLocalDatabase>;

/** Spoken there, before English. Everywhere else Hindi is. */
const SPOKEN: [Language, string[]][] = [
  ['mr', ['Mumbai', 'Thane', 'Navi Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Kolhapur']],
  ['kn', ['Bengaluru', 'Bangalore', 'Mysuru', 'Mangaluru', 'Hubballi', 'Hampi']],
  ['ta', ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Puducherry']],
  ['te', ['Hyderabad', 'Visakhapatnam', 'Vijayawada', 'Tirupati', 'Warangal']],
  ['ml', ['Kochi', 'Thiruvananthapuram', 'Kozhikode', 'Thrissur']],
  ['bn', ['Kolkata', 'Siliguri', 'Agartala']],
  ['gu', ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Bhuj']],
  ['pa', ['Amritsar', 'Ludhiana', 'Chandigarh']],
  ['or', ['Bhubaneswar', 'Puri', 'Cuttack']],
  ['as', ['Guwahati']],
  ['ne', ['Gangtok', 'Darjeeling']],
];
/** Nobody has to understand a word of these. */
const WORDLESS: EventCategory[] = [
  'music',
  'nightlife',
  'dance',
  'sports',
  'festival',
  'exhibition',
  'food',
];
const STREETS = [
  'MG Road',
  'Station Road',
  'Church Street',
  'Lake Road',
  'Fort Road',
  'Gandhi Chowk',
  'Temple Street',
  'Ring Road',
];

interface Told {
  id: string;
  city: string | null;
  category: EventCategory;
  type: EventType | null;
}

const languagesOf = ({ city, category }: Told, nth: number): Language[] => {
  if (WORDLESS.includes(category)) {
    return [];
  }
  const local = SPOKEN.find(([, cities]) => cities.includes(city ?? ''))?.[0] ?? 'hi';
  if (nth % 3 === 0) {
    return ['en'];
  }
  return nth % 3 === 1 ? [local, 'en'] : [local];
};

const minAgeOf = ({ category, type }: Told): number | null => {
  if (type === 'electronic' || type === 'tastings' || category === 'nightlife') {
    return 21;
  }
  if (category === 'comedy') {
    return 16;
  }
  return category === 'outdoors' ? 12 : null;
};

const termsOf = ({ category }: Told): string | null => {
  switch (category) {
    case 'music':
    case 'festival':
    case 'nightlife':
      return 'Bags are checked at the door. No food or drink from outside, no cameras with a lens that comes off.\nWhoever leaves cannot come back in.';
    case 'sports':
      return 'No bottles, power banks or flags on sticks. If it rains, play begins again when it stops, and your ticket stays valid.';
    case 'outdoors':
      return 'Come fifteen minutes early, with closed shoes, a litre of water and something against rain.\nThe guide decides on the day whether the weather is good enough. If not, you get your money back.';
    case 'theatre':
    case 'comedy':
      return 'Once it has begun, latecomers wait for the interval. Phones on silent, and no filming.';
    default:
      return null;
  }
};

/** A shelf of a large city has room for events that say enough about themselves. Only for the demo's own words, never for what somebody typed. */
export const sayMore = async (db: Database, descriptions: string[]): Promise<void> => {
  await db.query(
    'update events set description = description || $2 where description = any($1) and length(description) < 100',
    [
      [...new Set(descriptions)],
      ' Come alone or bring everyone you know. The way there, the times and what to bring stand on this page and on your ticket.',
    ],
  );
};

/** What buyers of the demo's events have to know. At every start, for whatever does not have it yet, so that older databases get it as well. */
export const tellBuyers = async (db: Database, slugs: string[]): Promise<void> => {
  const { rows: events } = await db.query<Told>(
    `select events.id, venues.city, events.category, events.type from events join venues on venues.id = events.venue_id join organization on organization.id = events.org_id
     where slug = any($1) and min_age is null and terms is null and languages = '{}' order by events.id`,
    [slugs],
  );
  const told = events.map((event, nth) => ({
    id: event.id,
    min_age: minAgeOf(event),
    languages: languagesOf(event, nth),
    terms: termsOf(event),
  }));
  await db.query(
    `update events set min_age = told.min_age, languages = told.languages, terms = told.terms
     from jsonb_to_recordset($1::jsonb) as told(id uuid, min_age int, languages text[], terms text) where events.id = told.id`,
    [JSON.stringify(told)],
  );
  // Three of four have said it, and the listing check asks the others
  await db.query(
    `update events set all_ages = true from organization where organization.id = events.org_id and slug = any($1)
     and min_age is null and not all_ages and abs(hashtext(events.id::text)) % 4 > 0`,
    [slugs],
  );
  // One buyer of three had been on Explore first
  await db.query(
    `update holds set from_explore = true from organization where organization.id = holds.org_id and slug = any($1)
     and buyer_id is not null and not from_explore and abs(hashtext(holds.id::text)) % 3 = 0`,
    [slugs],
  );
  await db.query(
    `update venues set address = 1 + abs(hashtext(venues.name)) % 180 || ', ' || ($2::text[])[1 + abs(hashtext(venues.name || venues.city)) % 8] || ', ' || venues.city
     from organization where organization.id = venues.org_id and slug = any($1) and address is null and venues.city is not null`,
    [slugs, STREETS],
  );
  // All of it made up
  await db.query(
    `insert into organizer_profiles (org_id, legal_name, address, email, phone, gstin, updated_at)
     select id, name || ' Private Limited', '4, Lamp Street, Mumbai 400001', 'hello@' || slug || '.test', '+91 22 5550 0100', '27ABCDE1234F1Z5', now() from organization where slug = any($1)
     on conflict do nothing`,
    [slugs],
  );
  // Kataar has said yes to them, or Explore would be empty. Your own stores still wait: `pnpm operator list`
  await db.query(
    `insert into organizer_checks (org_id, state, asked_at, decided_at) select id, 'approved', now(), now() from organization where slug = any($1)
     on conflict (org_id) do update set state = 'approved', decided_at = now() where organizer_checks.state = 'waiting'`,
    [slugs],
  );
};

const GROUND = { latitude: 18.94252, longitude: 72.82341 };
/** A block belongs to the gate on its side of the ground. */
const GATES = [
  {
    name: 'Gate 1',
    note: 'Station side, next to the ticket office',
    latitude: 18.94391,
    longitude: 72.82344,
  },
  { name: 'Gate 2', note: 'Sea side', latitude: 18.94248, longitude: 72.82187 },
  { name: 'Gate 3', note: 'Where the buses stop', latitude: 18.94117, longitude: 72.82338 },
  { name: 'Gate 4', note: 'Car park, step free', latitude: 18.94256, longitude: 72.82496 },
];

/** The cricket ground of the demo has four gates, and every ticket leads to its own. */
export const openGates = async (owner: Person): Promise<void> => {
  const { venues } = await owner.call<{ venues: { id: string; name: string }[] }>('/v1/venues');
  for (const { id } of venues.filter(({ name }) => name === 'Harbour Ground')) {
    const { address, gates, sections } = await owner.call<{
      address: string | null;
      gates: unknown[];
      sections: { id: string; name: string }[];
    }>(`/v1/venues/${id}`);
    if (gates.length > 0) {
      continue;
    }
    const tiers = Map.groupBy(sections, ({ name }) => name.split(' ')[0]);
    const gateOf = new Map(
      [...tiers.values()].flatMap((blocks) =>
        blocks.map(
          (block, nth) => [block.id, Math.floor((nth * GATES.length) / blocks.length)] as const,
        ),
      ),
    );
    await owner.call(
      `/v1/venues/${id}/place`,
      {
        address,
        coordinates: GROUND,
        gates: GATES.map(({ name, note, latitude, longitude }, gate) => ({
          name,
          note,
          coordinates: { latitude, longitude },
          sectionIds: sections
            .filter((section) => gateOf.get(section.id) === gate)
            .map((section) => section.id),
        })),
      },
      'PUT',
    );
  }
};
