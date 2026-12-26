'use client';
import { useCallback, useMemo, useState } from 'react';
import { isFreeAt } from '@kataar/shared';
import { placeSections } from '@/common/helpers/seat-geometry';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { getCurrentTotal } from '@/modules/event/helpers/batches';
import { getPlacesLeft } from '@/modules/event/helpers/places-left';
import { removeTakenSeats, summarize, takenPlacesNotice } from '@/modules/event/helpers/selection';
import { seatMapQuery } from '@/modules/event/services/event-api';
import type { Quote } from '@/modules/event/types/helpers';
import type { UseSeatSelectionOptions } from '@/modules/event/types/hooks';

const isAlwaysFree = () => true;

export const useSeatSelection = ({
  storeSlug,
  event,
  availability,
  live,
  isAvailabilityKnown,
  createInitialSelection,
  isPaused,
  onSeatsTaken,
}: UseSeatSelectionOptions) => {
  const {
    data: seatMap = null,
    error: mapError,
    reload: reloadMap,
  } = useApiQuery(seatMapQuery(storeSlug, event.id));
  const [selection, setSelection] = useState(createInitialSelection);
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);

  const isSeatFree = useCallback(
    (index: number) => availability !== null && isFreeAt(availability.seats, index),
    [availability],
  );
  // While a hold is being placed the buyer's own seats turn up as taken, which must not empty their selection.
  const stillFree = availability && !isPaused ? removeTakenSeats(selection, isSeatFree) : null;
  if (stillFree) {
    setSelection(stillFree);
    onSeatsTaken(takenPlacesNotice(selection, stillFree, seatMap));
  }

  const placesLeft = useMemo(
    () =>
      Object.fromEntries(
        event.sections.map((section) => [
          section.id,
          getPlacesLeft(section, {
            availability,
            rows: seatMap?.sections.find(({ id }) => id === section.id)?.rows,
            hasMapFailed: mapError !== null,
            live,
          }),
        ]),
      ),
    [availability, seatMap, mapError, live, event.sections],
  );

  const isFree = isAvailabilityKnown ? isSeatFree : isAlwaysFree;
  const { seats } = selection;
  const isSelected = useCallback((index: number) => seats.has(index), [seats]);
  const placedSections = useMemo(() => seatMap && placeSections(seatMap), [seatMap]);
  const openRows = seatMap?.sections.find(({ id }) => id === openSectionId)?.rows ?? null;
  const summary = summarize(selection, event, seatMap);
  return {
    seatMap,
    map: seatMap &&
      placedSections && { sections: placedSections, stage: seatMap.stage, isFree, isSelected },
    /** The venue's map may be newer than this copy of its seats. */
    isMapUnusable: seatMap !== null && !placedSections,
    mapError,
    reloadMap,
    placesLeft,
    selection,
    setSelection,
    isSelected,
    summary: { ...summary, totalMinor: getCurrentTotal(quote, selection, summary.totalMinor) },
    setQuote,
    openSection: openSectionId ? { id: openSectionId, rows: openRows, isFree, isSelected } : null,
    setOpenSectionId,
  };
};
