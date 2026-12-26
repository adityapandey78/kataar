'use client';
import { useRef, useState } from 'react';
import { announceFailed } from '@/common/helpers/announce-result';
import type { EventDetails } from '@/common/types/event';
import { dateMessages } from '@/modules/event/helpers/event-messages';
import { carryToOtherDate, countTickets, EMPTY_SELECTION } from '@/modules/event/helpers/selection';
import { getEvent, getSeries } from '@/modules/event/services/event-api';
import type { Selection } from '@/modules/event/types/helpers';
import type { CarriedSelection, EventPageProps } from '@/modules/event/types/pages';

const CHOOSING_DATE = {};

/** Another date is another event, which takes the place of this one without a new page. */
export const useChosenDate = (
  storeSlug: string,
  initialEvent: EventDetails,
  initialSeries: EventPageProps['series'],
) => {
  const [event, setEvent] = useState(initialEvent);
  const [series, setSeries] = useState(initialSeries);
  const [loadingDateId, setLoadingDateId] = useState<string | null>(null);
  const [carried, setCarried] = useState<CarriedSelection>({
    selection: EMPTY_SELECTION,
    wasPicked: false,
  });
  const lastPressedId = useRef<string | null>(null);

  const reloadSeries = () => {
    if (event.seriesId) {
      getSeries(storeSlug, event.seriesId).then(setSeries, () => {});
    }
  };

  const chooseDate = async (id: string, selection: Selection): Promise<void> => {
    lastPressedId.current = id;
    if (id === event.id) {
      setLoadingDateId(null);
      return;
    }
    setLoadingDateId(id);
    const hasPressedAnother = () => lastPressedId.current !== id;
    try {
      const chosenEvent = await getEvent(storeSlug, id);
      if (hasPressedAnother()) {
        return;
      }
      setCarried({
        selection: carryToOtherDate(selection, event, chosenEvent),
        wasPicked: countTickets(selection) > 0,
      });
      setEvent(chosenEvent);
      window.history.replaceState(null, '', `/${storeSlug}/events/${id}`);
      reloadSeries();
    } catch (failure) {
      if (hasPressedAnother()) {
        return;
      }
      announceFailed(CHOOSING_DATE, dateMessages(event), failure);
    }
    setLoadingDateId(null);
  };

  const dates = {
    series,
    loadingDateId,
    wasJustChosen: event !== initialEvent,
    onRetry: reloadSeries,
  };
  return { event, carried, dates: event.seriesId ? dates : null, chooseDate };
};
