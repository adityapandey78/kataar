'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isFreeAt } from '@kataar/shared';
import { placeSections } from '@/common/helpers/seat-geometry';
import { signInPath } from '@/common/helpers/sign-in-path';
import { ApiError, messageOf } from '@/common/services/api';
import { useViewer } from '@/common/services/auth-client';
import type { EventDetails, SeatMap } from '@/common/types/event';
import { EventScreen } from '@/modules/event/components/event-screen';
import { countFree } from '@/common/helpers/availability';
import { EMPTY_SELECTION, findSeat, setQuantity, summarize, toggleSeat, withoutTakenSeats } from '@/modules/event/helpers/selection';
import { useLastExplore } from '@/common/hooks/use-last-explore';
import { useLiveAvailability } from '@/common/hooks/use-live-availability';
import { useEvent } from '@/modules/event/hooks/use-event';
import { useOpening } from '@/modules/event/hooks/use-opening';
import { useRoom } from '@/modules/event/hooks/use-room';
import { getSeatMap, getSectionSeats, placeHold } from '@/modules/event/services/event-api';

/** The event has changed since this page asked for it. */
const CHANGED: ReadonlySet<string> = new Set(['hold.event_not_on_sale', 'hold.event_started', 'hold.sales_not_open']);
/** Their turn in the waiting room does not count any more, or there was no waiting room when this page was opened. */
const TURN_OVER: ReadonlySet<string> = new Set(['hold.not_admitted', 'hold.admission_used']);
const anySeat = () => true;

export function EventPage({ storeSlug, storeName, event: loaded }: { storeSlug: string; storeName: string; event: EventDetails }) {
  const router = useRouter();
  const { viewer, loading } = useViewer();
  const exploreHref = useLastExplore();
  const [seatMap, setSeatMap] = useState<SeatMap | null>(null);
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [selection, setSelection] = useState(EMPTY_SELECTION);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeHoldId, setActiveHoldId] = useState<string | null>(null);

  const { event, lookAgain, close } = useEvent(storeSlug, loaded);
  const signInHref = signInPath(storeSlug, `/${storeSlug}/events/${event.id}`);
  const askToSignIn = useCallback(() => router.push(signInHref), [router, signInHref]);
  const selling = event.status !== 'closed';
  const waitingRoom = useRoom(storeSlug, event, { running: selling && event.waitingRoom, viewer, asked: !loading, onClosed: close, lookAgain, onSignedOut: askToSignIn, onError: setError });
  const opening = useOpening(event, { running: selling && !event.waitingRoom, lookAgain });
  const room = event.waitingRoom ? waitingRoom.room : null;
  const { opensAt, now } = event.waitingRoom ? waitingRoom : opening;
  const mayChoose = opensAt === null && (room === null || room.step.name === 'inside');
  // A crowd that waits must not be a crowd at the API, so only those inside follow the seats
  const follows = room === null || mayChoose;
  const { availability: latest, live } = useLiveAvailability(storeSlug, event.id, follows);
  const availability = follows ? latest : null;

  const isCalled = room?.step.name === 'called';
  useEffect(() => {
    if (!isCalled) return;
    const { title } = document;
    document.title = `Your turn: ${event.name}`; // for someone who waits in another tab
    return () => {
      document.title = title;
    };
  }, [isCalled, event.name]);

  useEffect(() => {
    let current = true;
    getSeatMap(storeSlug, event.id).then(
      (map) => current && setSeatMap(map),
      (failure: unknown) => current && setError(messageOf(failure)),
    );
    return () => {
      current = false;
    };
  }, [storeSlug, event.id]);

  // While a hold is being placed the buyer's own seats turn up as taken, which must not empty their selection.
  const stillFree = availability && !busy ? withoutTakenSeats(selection, (index) => isFreeAt(availability.seats, index)) : null;
  if (stillFree) {
    setSelection(stillFree);
    setError('Someone just took a seat you picked. Choose another.');
  }
  if (!mayChoose && !busy && (selection !== EMPTY_SELECTION || openSectionId !== null)) {
    setSelection(EMPTY_SELECTION);
    setOpenSectionId(null);
  }

  const left = useMemo(
    () =>
      Object.fromEntries(
        event.sections.map(({ id, kind }) => {
          if (!availability) return [id, { left: null }];
          if (kind === 'general_admission') return [id, { left: availability.places[id] ?? null }];
          const rows = seatMap?.sections.find((section) => section.id === id)?.rows;
          return [id, { left: rows ? countFree(availability.seats, rows) : null }];
        }),
      ),
    [availability, seatMap, event.sections],
  );

  const seatIsFree = useCallback((index: number) => availability !== null && isFreeAt(availability.seats, index), [availability]);
  // Which seats are free is not known from the queue, so the map shows none as taken
  const isFree = follows ? seatIsFree : anySeat;
  const { seats: picked } = selection;
  const isSelected = useCallback((index: number) => picked.has(index), [picked]);
  const placed = useMemo(() => seatMap && placeSections(seatMap), [seatMap]);

  const openRows = seatMap?.sections.find((section) => section.id === openSectionId)?.rows;
  const openSection = openSectionId && openRows ? { id: openSectionId, rows: openRows, isFree, isSelected } : null;

  const seatIdsOf = async (indexes: number[]): Promise<string[]> => {
    const sectionIds = new Set(indexes.flatMap((index) => (seatMap && findSeat(seatMap, index))?.sectionId ?? []));
    const sections = await Promise.all([...sectionIds].map((id) => getSectionSeats(storeSlug, event.id, id)));
    return indexes.flatMap((index) => sections.map(({ firstIndex, seatIds }) => seatIds[index - firstIndex]).filter((id) => id !== undefined));
  };

  const hold = async () => {
    setBusy(true);
    setError(null);
    try {
      const generalAdmission = Object.entries(selection.quantities)
        .filter(([, quantity]) => quantity > 0)
        .map(([sectionId, quantity]) => ({ sectionId, quantity }));
      const seatIds = await seatIdsOf([...selection.seats]);
      const { id } = await placeHold(storeSlug, event.id, { seatIds, generalAdmission }, waitingRoom.admission);
      router.push(`/${storeSlug}/checkout/${id}`); // stays busy until the page changes
    } catch (failure) {
      setBusy(false);
      if (failure instanceof ApiError && failure.status === 401) return askToSignIn();
      const code = (failure instanceof ApiError && failure.code) || '';
      if (TURN_OVER.has(code) && room !== null) waitingRoom.endTurn();
      if (code === 'hold.sales_not_open') waitingRoom.leaveTurn();
      // The event as it is now says so itself
      if (CHANGED.has(code) || TURN_OVER.has(code)) return lookAgain();
      const { holdId } = failure instanceof ApiError ? failure.details : {};
      if (typeof holdId === 'string') setActiveHoldId(holdId);
      else setError(messageOf(failure));
    }
  };

  const change = (next: typeof selection) => {
    setError(null);
    setSelection(next);
  };

  return (
    <EventScreen
      storeSlug={storeSlug}
      storeName={storeName}
      exploreHref={exploreHref}
      event={event}
      viewer={viewer}
      signInHref={signInHref}
      opensAt={opensAt}
      now={now}
      room={room}
      live={live}
      availability={left}
      map={seatMap && placed && { sections: placed, stage: seatMap.stage, isFree, isSelected }}
      openSection={openSection}
      quantities={selection.quantities}
      selection={summarize(selection, event, seatMap)}
      busy={busy}
      error={error}
      activeHoldHref={activeHoldId && `/${storeSlug}/checkout/${activeHoldId}`}
      onOpenSection={setOpenSectionId}
      onToggleSeat={(index) => change(toggleSeat(selection, index, event.maxTicketsPerHold))}
      onQuantity={(sectionId, quantity) => change(setQuantity(selection, sectionId, quantity, event.maxTicketsPerHold))}
      onHold={() => void hold()}
    />
  );
}
