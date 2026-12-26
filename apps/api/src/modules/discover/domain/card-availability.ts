import { PLACES_LEFT, type PlacesLeft } from '@kataar/shared';
import { summarizeOtherDates } from '@/modules/discover/domain/series.js';
import type { ComingDate } from '@/modules/discover/types/domain.js';
import type { CardAvailability } from '@/modules/discover/types/helpers.js';

/** What the card of each event says about its places and the other dates of its series. `dates`: all coming ones of these series. */
export const describeAvailability = (
  shown: { id: string; seriesId: string | null }[],
  dates: Omit<ComingDate, 'hasPlaces'>[],
  placesLeft: Map<string, PlacesLeft>,
): Map<string, CardAvailability> => {
  const comingDates = dates.map((date) => ({
    ...date,
    hasPlaces: placesLeft.get(date.id) !== PLACES_LEFT.NONE,
  }));
  const datesBySeries = Map.groupBy(comingDates, ({ seriesId }) => seriesId);
  return new Map(
    shown.map(({ id, seriesId }) => {
      const ofSeries = datesBySeries.get(seriesId) ?? [];
      const shownDate = ofSeries.find((date) => date.id === id);
      const availability: CardAvailability = {
        left: placesLeft.get(id)!,
        series:
          seriesId && shownDate
            ? { id: seriesId, ...summarizeOtherDates(shownDate, ofSeries) }
            : null,
        days: [...new Set(ofSeries.map(({ day }) => day))],
      };
      return [id, availability];
    }),
  );
};
