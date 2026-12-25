import type { OtherDates } from '@kataar/shared';
import type { ComingDate } from '@/modules/discover/types/domain.js';

/** What a card says about a series besides the date it shows: what else one could go to. Only when nothing is left it is about all of them. */
export const summarizeOtherDates = (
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
export const onePerSeries = <T extends ComingDate>(events: T[]): T[] => {
  const shown = new Set(
    [...Map.groupBy(events, ({ id, seriesId }) => seriesId ?? id).values()].map(
      (dates) => dates.find(({ hasPlaces }) => hasPlaces) ?? dates[0]!,
    ),
  );
  return events.filter((event) => shown.has(event));
};
