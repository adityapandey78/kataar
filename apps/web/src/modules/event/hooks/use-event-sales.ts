'use client';
import { useEffect } from 'react';
import { EVENT_STATUS } from '@kataar/shared';
import { useLiveAvailability } from '@/common/hooks/use-live-availability';
import type { EventDetails } from '@/common/types/event';
import { REFETCH_SPREAD_MS, ROOM_STEP } from '@/modules/event/constants/waiting-room';
import { useBatches } from '@/modules/event/hooks/use-batches';
import { useEvent } from '@/modules/event/hooks/use-event';
import { useOpening } from '@/modules/event/hooks/use-opening';
import { useRoom } from '@/modules/event/hooks/use-room';
import type { UseEventSalesOptions } from '@/modules/event/types/hooks';

export const useEventSales = (
  storeSlug: string,
  loaded: EventDetails,
  { viewer, isViewerKnown, onSignedOut, onError, runWithCheck }: UseEventSalesOptions,
) => {
  const { event: latestEvent, refetchEvent, markClosed } = useEvent(storeSlug, loaded);
  const isSelling = latestEvent.status !== EVENT_STATUS.CLOSED;
  const waitingRoom = useRoom(storeSlug, latestEvent, {
    isRunning: isSelling && latestEvent.waitingRoom,
    viewer,
    isViewerKnown,
    onClosed: markClosed,
    refetchEvent,
    onSignedOut,
    onError,
    runWithCheck,
  });
  const room = latestEvent.waitingRoom ? waitingRoom.room : null;
  const isInside = room?.step.name === ROOM_STEP.INSIDE;
  const isAvailabilityKnown = room === null || (waitingRoom.opensAt === null && isInside);
  const { availability, live } = useLiveAvailability(
    storeSlug,
    latestEvent.id,
    isAvailabilityKnown,
  );
  const { event, pricedAt } = useBatches(latestEvent, { availability, live });
  const opening = useOpening(event, {
    isRunning: isSelling && !event.waitingRoom,
    refetchEvent,
  });

  // The gate hears that a batch is gone for good, and tells everybody when the next one opens. The page's prices are from before that
  const isBehindRoom =
    room !== null &&
    event.batches.length > 0 &&
    waitingRoom.opensAt !== null &&
    event.salesOpenAt === null &&
    event.nextTicketsAt === null;
  useEffect(() => {
    if (isBehindRoom) {
      refetchEvent(REFETCH_SPREAD_MS);
    }
  }, [isBehindRoom, refetchEvent]);

  // Whoever is inside while the last tickets of a batch are taken waits for them to come back
  const roomOpensAt = waitingRoom.opensAt ?? (isInside ? event.nextTicketsAt : null);
  const opensAt = event.waitingRoom ? roomOpensAt : opening.opensAt;
  return {
    event,
    pricedAt,
    refetchEvent,
    waitingRoom,
    room,
    opensAt,
    now: event.waitingRoom ? waitingRoom.now : opening.now,
    availability: isAvailabilityKnown ? availability : null,
    isAvailabilityKnown,
    live,
    isTheirTurn: isSelling && opensAt === null && (room === null || isInside),
  };
};
