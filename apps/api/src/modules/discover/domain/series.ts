import type { OtherDates } from '@kataar/shared';

/** A coming date of a series. */
export interface ComingDate {
  id: string;
  seriesId: string | null;
  startsAt: Date;
  /** 'YYYY-MM-DD' at its venue. */
  day: string;
  hasPlaces: boolean;
}

/** What a card says about a series besides the date it shows: what else one could go to. Only when nothing is left it is about all of them. */
export const othersOf = (
  shown: Pick<ComingDate, 'id' | 'day'>,
  dates: ComingDate[],
): Omit<OtherDates, 'id'> => {
  const open = dates.filter(({ hasPlaces }) => hasPlaces);
  const others = (open.length > 0 ? open : dates).filter(({ id }) => id !== shown.id);
  const days = new Set(others.map(({ day }) => day));
  days.delete(shown.day);
  return { dates: days.size, times: days.size > 0 ? 0 : others.length };
};

/** One of each series, the first with places or else the first, and whatever stands alone. By when they start, as they came. */
export const folded = <T extends ComingDate>(events: T[]): T[] => {
  const shown = new Set(
    [...Map.groupBy(events, ({ id, seriesId }) => seriesId ?? id).values()].map(
      (dates) => dates.find(({ hasPlaces }) => hasPlaces) ?? dates[0]!,
    ),
  );
  return events.filter((event) => shown.has(event));
};
