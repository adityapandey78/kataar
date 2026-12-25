import { DISCOVER_SORT, type DiscoverSort } from '@kataar/shared';

/** The last event of a page, by everything that puts it in its place. */
export interface Place {
  /** Of the first page. All pages of a list are ordered as at that moment. */
  now: Date;
  /** What the list is sorted by: a price in the smallest unit, or a moment in milliseconds. */
  value: number;
  startsAt: Date;
  id: string;
}

/** The largest whole number that JavaScript counts exactly has 16 digits. */
const NUMBER = String.raw`\d{1,15}`;
const SHAPE = new RegExp(
  String.raw`^(${NUMBER})\.(${NUMBER})\.(${NUMBER})\.([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$`,
);

/** An event can begin until then, and Postgres reads no later year as we write it. */
const END_OF_TIME = Date.UTC(10_000, 0);

/** The values and not only the event's id: a price that changed between two pages would lead somewhere else. */
export const writeCursor = (sort: DiscoverSort, { now, value, startsAt, id }: Place): string =>
  [sort, now.getTime(), value, startsAt.getTime(), id].join('.');

/** Null for anything we did not write for this order, such as one from tomorrow. */
export const readCursor = (text: string, sort: DiscoverSort, today: Date): Place | null => {
  const [, now, value, startsAt, id] =
    (text.startsWith(`${sort}.`) && SHAPE.exec(text.slice(sort.length + 1))) || [];
  const moments = sort === DISCOVER_SORT.PRICE ? [now, startsAt] : [now, startsAt, value];
  if (
    !id ||
    moments.some((moment) => Number(moment) >= END_OF_TIME) ||
    Number(now) > today.getTime()
  ) {
    return null;
  }
  return {
    now: new Date(Number(now)),
    value: Number(value),
    startsAt: new Date(Number(startsAt)),
    id,
  };
};
