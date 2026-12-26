'use client';
import { useEffect, useState } from 'react';
import { isFreeAt } from '@kataar/shared';
import { SOUND } from '@/common/constants/sounds';
import { savePendingAction, takePendingAction } from '@/common/helpers/after-sign-in';
import { formatDay } from '@/common/helpers/format';
import { playSound } from '@/common/helpers/sound';
import { PICKED_BEFORE, type PickedBefore } from '@/modules/event/constants/seats';
import {
  countTickets,
  EMPTY_SELECTION,
  fewerPlacesNotice,
  limitToAvailable,
  selectionLostNotice,
  setQuantity,
  takenPlacesNotice,
  toggleSeat,
} from '@/modules/event/helpers/selection';
import { useSeatSelection } from '@/modules/event/hooks/use-seat-selection';
import { useSeenPrice } from '@/modules/event/hooks/use-seen-price';
import type { Selection } from '@/modules/event/types/helpers';
import type { UseBuyerSelectionOptions } from '@/modules/event/types/hooks';
import type { PendingSelection } from '@/modules/event/types/pages';

const PENDING_SELECTION = 'picked';

export const useBuyerSelection = ({
  storeSlug,
  sales,
  carried,
  isHolding,
  mayHoldTickets,
  onNotice,
}: UseBuyerSelectionOptions) => {
  const { event, availability, room, waitingRoom } = sales;
  const [pickedBefore, setPickedBefore] = useState<PickedBefore | null>(
    countTickets(carried.selection) > 0 ? PICKED_BEFORE.ON_OTHER_DATE : null,
  );
  const [isHoldUncertain, setIsHoldUncertain] = useState(false);
  const isPaused = isHolding || isHoldUncertain || pickedBefore !== null;
  const seats = useSeatSelection({
    storeSlug,
    event,
    availability,
    live: sales.live,
    isAvailabilityKnown: sales.isAvailabilityKnown,
    createInitialSelection: () => carried.selection,
    isPaused,
    onSeatsTaken: onNotice,
  });
  const { selection, setSelection, openSection, setOpenSectionId, seatMap, placesLeft } = seats;
  const { maxTicketsPerHold } = event;
  const clear = () => {
    setSelection(EMPTY_SELECTION);
    setOpenSectionId(null);
  };
  const change = (next: Selection) => {
    onNotice(null);
    setIsHoldUncertain(false);
    setSelection(next);
  };
  const toggleSeatAt = (index: number) => {
    playSound(seats.isSelected(index) ? SOUND.DROP : SOUND.SEAT);
    change(toggleSeat(selection, index, maxTicketsPerHold));
  };
  const changeQuantity = (sectionId: string, quantity: number) =>
    change(setQuantity(selection, sectionId, quantity, maxTicketsPerHold));

  // Whoever comes back from signing in may still have their turn, and the room says so in a moment
  const mayStillBeTheirTurn = pickedBefore !== null && room !== null && waitingRoom.mayBeInside;
  const hasSomethingToLose = selection !== EMPTY_SELECTION || openSection !== null;
  if (!sales.isTheirTurn && !mayStillBeTheirTurn && !isHolding && hasSomethingToLose) {
    const lostCount = countTickets(selection);
    if (lostCount > 0) {
      onNotice(selectionLostNotice(lostCount));
    }
    clear();
  }

  if (pickedBefore && availability && (seatMap || seats.mapError)) {
    const available = limitToAvailable(selection, {
      isFree: (index) => isFreeAt(availability.seats, index),
      left: Object.fromEntries(
        Object.entries(placesLeft).map(([id, section]) => [id, section.left ?? 0]),
      ),
    });
    setPickedBefore(null);
    if (available) {
      setSelection(available);
      onNotice(
        pickedBefore === PICKED_BEFORE.ON_OTHER_DATE
          ? fewerPlacesNotice(
              countTickets(selection),
              countTickets(available),
              formatDay(event.startsAt, event.venue.timezone),
            )
          : takenPlacesNotice(selection, available, seatMap),
      );
    }
  }

  const price = useSeenPrice({
    sales,
    seats,
    isPaused: isHolding || mayHoldTickets || pickedBefore !== null,
    onPriceIncrease: onNotice,
  });
  const { batchIds, setSeenPrice } = price;

  useEffect(() => {
    // Of another date it stays, until that one is looked at
    const pending = takePendingAction<PendingSelection>(
      PENDING_SELECTION,
      ({ eventId }) => eventId === event.id,
    );
    if (!pending || carried.wasPicked) {
      return;
    }
    const restored = { seats: new Set(pending.seats), quantities: pending.quantities };
    setSelection(restored);
    setSeenPrice({
      selection: restored,
      count: countTickets(restored),
      totalMinor: pending.totalMinor,
      batchIds: new Set(pending.seen),
    });
    // oxlint-disable-next-line react/set-state-in-effect -- only this tab knows it, and the server has drawn the page without
    setPickedBefore(PICKED_BEFORE.BEFORE_SIGN_IN);
  }, [event.id, carried.wasPicked, setSelection, setSeenPrice]);

  const saveForSignIn = () =>
    savePendingAction(PENDING_SELECTION, {
      eventId: event.id,
      seats: [...selection.seats],
      quantities: selection.quantities,
      totalMinor: seats.summary.totalMinor,
      seen: [...batchIds],
    } satisfies PendingSelection);

  return { seats, price, clear, toggleSeatAt, changeQuantity, saveForSignIn, setIsHoldUncertain };
};
