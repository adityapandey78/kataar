'use client';
import { useState } from 'react';
import { SECTION_KIND } from '@kataar/shared';
import { useAction } from '@/common/hooks/use-action';
import { useLiveAvailability } from '@/common/hooks/use-live-availability';
import type { NoticeContent } from '@/common/types/components';
import { createInitialSelection } from '@/modules/event/helpers/box-office';
import { EMPTY_SELECTION, setQuantity, toggleSeat } from '@/modules/event/helpers/selection';
import { useBatches } from '@/modules/event/hooks/use-batches';
import { useDoorHold } from '@/modules/event/hooks/use-door-hold';
import { useNumberKeys } from '@/modules/event/hooks/use-number-keys';
import { useSeatSelection } from '@/modules/event/hooks/use-seat-selection';
import type { Selection } from '@/modules/event/types/helpers';
import type { HoldAttempt, UseCounterPlacesOptions } from '@/modules/event/types/hooks';

export const useCounterPlaces = ({
  storeSlug,
  event: loadedEvent,
  onHeld,
  onPricesChanged,
}: UseCounterPlacesOptions) => {
  const { availability, live } = useLiveAvailability(storeSlug, loadedEvent.id);
  // A counter stands open all evening, while batches end and sell out
  const { event, pricedAt } = useBatches(loadedEvent, { availability, live });
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const [countedSectionId, setCountedSectionId] = useState(
    () => event.sections.find(({ kind }) => kind === SECTION_KIND.GENERAL_ADMISSION)?.id,
  );
  const { busy, run } = useAction();
  const [attempt, setAttempt] = useState<HoldAttempt | null>(null);
  const seats = useSeatSelection({
    storeSlug,
    event,
    availability,
    live,
    isAvailabilityKnown: true,
    createInitialSelection: () => createInitialSelection(event),
    // Places whose answer got lost may be theirs already, and then turn up as taken
    isPaused: attempt !== null,
    onSeatsTaken: setNotice,
  });
  const { selection, placesLeft } = seats;

  const hold = useDoorHold({
    run,
    storeSlug,
    event,
    pricedAt,
    seats,
    onNotice: setNotice,
    onHeld: (held) => {
      onHeld(held);
      changeSelection(EMPTY_SELECTION);
      seats.setOpenSectionId(null);
    },
    onPricesChanged,
    attempt,
    setAttempt,
  });
  const changeSelection = (next: Selection) => {
    // Other places are another attempt, and must not get the answer of the one before
    setAttempt(null);
    setNotice(null);
    seats.setSelection(next);
  };
  const maxTickets = event.maxTicketsPerHold;
  const changeQuantity = (sectionId: string, quantity: number) => {
    const available = Math.min(maxTickets, placesLeft[sectionId]?.left ?? maxTickets);
    setCountedSectionId(sectionId);
    changeSelection(setQuantity(selection, sectionId, quantity, available));
  };
  const { handleKeyDown, forgetDigits } = useNumberKeys({
    maxTickets,
    isActive: !busy && seats.openSection === null && countedSectionId !== undefined,
    onNumber: (count) => countedSectionId && changeQuantity(countedSectionId, count),
  });

  return {
    event,
    pricedAt,
    live,
    busy,
    notice,
    setNotice,
    seats,
    countedSectionId,
    toggleSeatAt: (index: number) => changeSelection(toggleSeat(selection, index, maxTickets)),
    changeQuantity,
    startOver: () => changeSelection(createInitialSelection(event)),
    hold,
    handleKeyDown,
    forgetDigits,
  };
};
