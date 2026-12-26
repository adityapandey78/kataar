import type { OtherDates } from '@kataar/shared';
import type { ComingDate } from '@/modules/discover/types/domain.js';

/** About the dates that one could still go to, and about all of them only when nothing is left. */
export const summarizeOtherDates = (
  shown: Pick<ComingDate, 'id' | 'day'>,
  dates: ComingDate[],
): Omit<OtherDates, 'id'> => {
  const withPlaces = dates.filter(({ hasPlaces }) => hasPlaces);
  const others = (withPlaces.length > 0 ? withPlaces : dates).filter(({ id }) => id !== shown.id);
  const otherDays = new Set(others.map(({ day }) => day));
  otherDays.delete(shown.day);
  return { dates: otherDays.size, times: otherDays.size > 0 ? 0 : others.length };
};

/** One of each series, the first with places or else the first, and whatever stands alone. By when they start, as they came. */
export const pickOnePerSeries = <T extends ComingDate>(events: T[]): T[] => {
  const shown = new Set(
    [...Map.groupBy(events, ({ id, seriesId }) => seriesId ?? id).values()].map(
      (dates) => dates.find(({ hasPlaces }) => hasPlaces) ?? dates[0]!,
    ),
  );
  return events.filter((event) => shown.has(event));
};
