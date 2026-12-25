import { TYPES_BY_CATEGORY } from '@kataar/shared';
import type { Venue } from '../e2e/venues.ts';
import { CITIES, type Kind, KINDS, ORGANIZERS, type Place, venueIn } from './india-events.ts';
import { around, type DemoShow, inDays, INDIA_MS, nextWeekend, rowsOf } from './shows.ts';

/** Of every type. 62 types make 558 events. */
const EVENTS_PER_TYPE = 9;
/** How far ahead the last one is. */
const DAYS_AHEAD = 120;

export interface DemoStore {
  person: string;
  name: string;
  slug: string;
  shows: DemoShow[];
}

/** Hundreds of events in every corner of India, so that lists, filters and search have something to do. The same ones on every computer. */
export const indiaStores = (): DemoStore[] => {
  const taken = new Set<string>();
  const nextCity = citiesInTurn();
  let count = 0;
  return ORGANIZERS.map(({ category, ...store }) => ({
    ...store,
    shows: TYPES_BY_CATEGORY[category].flatMap((type) =>
      Array.from({ length: EVENTS_PER_TYPE }, (_, nth): DemoShow => {
        const kind = KINDS[type];
        const name = kind.names[nth % kind.names.length]!;
        const city = nextCity(
          (candidate) =>
            (!kind.near || kind.near.includes(candidate)) && !taken.has(`${name}, ${candidate}`),
        );
        taken.add(`${name}, ${city}`);
        return {
          ...detailsOf(kind, nth, count++),
          name,
          type,
          city,
          venueName: venueIn(city, kind.place, nth),
        };
      }),
    ),
  }));
};

/** Goes round all cities, the big ones more often, and never the same one twice in a row. */
const citiesInTurn = () => {
  const round = Object.entries(CITIES)
    .flatMap(([city, times], i) =>
      Array.from({ length: times }, (_, k) => ({ city, at: (k + ((i * 0.618) % 1)) / times })),
    )
    .toSorted((a, b) => a.at - b.at)
    .map(({ city }) => city);
  let next = 0;
  return (fits: (city: string) => boolean): string => {
    for (let tried = 0; tried < round.length; tried++) {
      const city = round[next++ % round.length]!;
      if (fits(city)) {
        return city;
      }
    }
    throw new Error('No city is left for this event');
  };
};

/** 0 to 1, evenly spread, always the same for the same number. */
const spread = (n: number, step = 0.618) => (n * step) % 1;

const detailsOf = (
  kind: Kind,
  nth: number,
  count: number,
): Pick<
  DemoShow,
  | 'description'
  | 'startsAt'
  | 'hours'
  | 'days'
  | 'doorsHours'
  | 'venue'
  | 'groupsSold'
  | 'boxOffice'
  | 'opensInDays'
  | 'perPerson'
> => {
  const startsIn = Math.floor(spread(count) ** 1.5 * DAYS_AHEAD) + 1;
  const venue = venueFor(kind.place, priceOf(kind, nth), count);
  const places = Number(venue.sections[0]!.capacity ?? 0);
  return {
    description: kind.about[nth % 2]!,
    startsAt: startOf(kind, nth, startsIn),
    hours: kind.hours,
    days: kind.days,
    doorsHours: ['trail', 'cafe', 'studio', 'kitchen', 'water'].includes(kind.place) ? 0.25 : 1,
    venue,
    groupsSold: 0,
    // Small ones nearly full, and some of them full
    boxOffice:
      places > 0 && places <= 40 && count % 2 === 0 ? places - (count % 4 === 0 ? 0 : 3) : 0,
    // Not on sale yet
    opensInDays: startsIn > 40 && count % 8 === 0 && !kind.on ? 1 + (count % 9) : undefined,
    perPerson: count % 5 === 0 ? 10 : undefined,
  };
};

const startOf = ({ hour, on }: Kind, nth: number, startsIn: number): string => {
  if (on) {
    return onDay(on[(nth % 5) % on.length]!, hour);
  }
  // Two of three on a weekend, like in life
  if (nth % 3 === 0) {
    return inDays(startsIn, hour);
  }
  return nextWeekend(nth % 3 === 1 ? 6 : 7, hour, Math.floor(startsIn / 7));
};

/** The next time this day of the year comes. */
const onDay = (day: string, hour: number): string => {
  const today = new Date(Date.now() + INDIA_MS).toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4)) + (`${today.slice(0, 4)}-${day}` > today ? 0 : 1);
  return inDays((Date.parse(`${year}-${day}`) - Date.parse(today)) / 86_400_000, hour);
};

/** In paise. What can be free is free every third time. */
const priceOf = ({ rupees: [lowest, highest] }: Kind, nth: number): number => {
  if (lowest === 0 && nth % 3 === 0) {
    return 0;
  }
  const rupees = lowest + (highest - lowest) * spread(nth + 1);
  return (Math.max(1, Math.round(rupees / 50)) * 50 - 1) * 100;
};

const venueFor = (place: Place, price: number, count: number): Venue => {
  const standing = (name: string, capacity: number, times = 1) => ({
    name,
    kind: 'general_admission',
    priceMinor: Math.round((price * times) / 5000) * 5000 - (price * times > 0 ? 100 : 0),
    capacity,
  });
  const size = 1 + (count % 4);
  switch (place) {
    case 'hall':
      return {
        stage: { label: 'Stage', shape: 'rectangle', x: 0, y: -4, width: 16, depth: 4 },
        sections: [
          {
            name: 'Stalls',
            kind: 'reserved',
            priceMinor: standing('', 0, 1.8).priceMinor,
            rows: rowsOf(6, 12, 1),
            placement: around(28, 0),
          },
          {
            name: 'Balcony',
            kind: 'reserved',
            priceMinor: price,
            rows: rowsOf(4 + size, 18, 1),
            placement: around(38, 0),
          },
        ],
      };
    case 'club':
      return { sections: [standing('Floor', 150 * size), standing('Balcony', 40 * size, 1.7)] };
    case 'lawn':
      return {
        sections: [
          standing('General', 900 * size),
          standing('Front', 200 * size, 1.8),
          standing('Lounge', 40 * size, 3.2),
        ],
      };
    case 'ground':
      return {
        sections: [standing('General', 2_000 * size), standing('Pavilion', 300 * size, 2.5)],
      };
    case 'centre':
      return { sections: [standing('Visitor', 800 * size), standing('Student', 200 * size, 0.6)] };
    case 'gallery':
      return { sections: [standing('Entry', 500 * size)] };
    case 'cafe':
      return { sections: [standing('Entry', 30 * size)] };
    case 'studio':
    case 'kitchen':
    case 'trail':
    case 'water':
      return { sections: [standing('Entry', 10 * size)] };
  }
};
