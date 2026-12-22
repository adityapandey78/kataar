'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { EventScreen } from '@/components/screens/event-screen';
import { api, ApiError, messageOf } from '@/lib/api';
import { useViewer } from '@/lib/auth-client';
import { countFree, isSeatFree } from '@/lib/availability';
import { placeSections } from '@/lib/seat-geometry';
import { EMPTY_SELECTION, findSeat, setQuantity, summarize, toggleSeat, withoutTakenSeats } from '@/lib/selection';
import { signInPath } from '@/lib/sign-in-path';
import type { EventDetails, SeatMap } from '@/lib/types';
import { useLiveAvailability } from '@/lib/use-live-availability';

interface SectionSeats {
  firstIndex: number;
  seatIds: string[];
}

export function EventPicker({ storeSlug, event }: { storeSlug: string; event: EventDetails }) {
  const router = useRouter();
  const { viewer } = useViewer();
  const { availability, live } = useLiveAvailability(storeSlug, event.id);
  const [seatMap, setSeatMap] = useState<SeatMap | null>(null);
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [selection, setSelection] = useState(EMPTY_SELECTION);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeHoldId, setActiveHoldId] = useState<string | null>(null);

  const eventPath = `/v1/store/${storeSlug}/events/${event.id}`;
  const signInHref = signInPath(storeSlug, `/${storeSlug}/events/${event.id}`);

  useEffect(() => {
    let current = true;
    api<SeatMap>('GET', `${eventPath}/seatmap`).then(
      (map) => current && setSeatMap(map),
      (failure: unknown) => current && setError(messageOf(failure)),
    );
    return () => {
      current = false;
    };
  }, [eventPath]);

  // While a hold is being placed the buyer's own seats turn up as taken, which must not empty their selection.
  const stillFree = availability && !busy ? withoutTakenSeats(selection, (index) => isSeatFree(availability, index)) : null;
  if (stillFree) {
    setSelection(stillFree);
    setError('Someone just took a seat you picked. Choose another.');
  }

  const left = useMemo(
    () =>
      Object.fromEntries(
        event.sections.map(({ id, kind }) => {
          if (!availability) return [id, { left: null }];
          if (kind === 'general_admission') return [id, { left: availability.places[id] ?? null }];
          const rows = seatMap?.sections.find((section) => section.id === id)?.rows;
          return [id, { left: rows ? countFree(availability, rows) : null }];
        }),
      ),
    [availability, seatMap, event.sections],
  );

  const isFree = useCallback((index: number) => availability !== null && isSeatFree(availability, index), [availability]);
  const { seats: picked } = selection;
  const isSelected = useCallback((index: number) => picked.has(index), [picked]);
  const placed = useMemo(() => seatMap && placeSections(seatMap), [seatMap]);

  const openRows = seatMap?.sections.find((section) => section.id === openSectionId)?.rows;
  const openSection = openSectionId && openRows ? { id: openSectionId, rows: openRows, isFree, isSelected } : null;

  const seatIdsOf = async (indexes: number[]): Promise<string[]> => {
    const sectionIds = new Set(indexes.map((index) => (seatMap && findSeat(seatMap, index))?.sectionId));
    const sections = await Promise.all([...sectionIds].map((id) => api<SectionSeats>('GET', `${eventPath}/sections/${id}/seats`)));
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
      const { id } = await api<{ id: string }>('POST', `${eventPath}/holds`, { seatIds, generalAdmission });
      router.push(`/${storeSlug}/checkout/${id}`); // stays busy until the page changes
    } catch (failure) {
      setBusy(false);
      if (failure instanceof ApiError && failure.status === 401) return router.push(signInHref);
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
      event={event}
      viewer={viewer}
      signInHref={signInHref}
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
