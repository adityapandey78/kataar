'use client';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { formatDay } from '@/common/helpers/format';
import { isEventOver } from '@/common/helpers/show-state';
import { signInPath } from '@/common/helpers/sign-in-path';
import { useBotCheck } from '@/common/hooks/use-bot-check';
import { useViewer } from '@/common/services/auth-client';
import { EventScreen } from '@/modules/event/components/event-screen';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import { toBatchLists } from '@/modules/event/helpers/batches';
import { countTickets, otherVenueNotice } from '@/modules/event/helpers/selection';
import { useBuyerSelection } from '@/modules/event/hooks/use-buyer-selection';
import { useChosenDate } from '@/modules/event/hooks/use-chosen-date';
import { useEventSales } from '@/modules/event/hooks/use-event-sales';
import { useHoldTickets } from '@/modules/event/hooks/use-hold-tickets';
import { useOwnTickets } from '@/modules/event/hooks/use-own-tickets';
import { useTurnSignal } from '@/modules/event/hooks/use-turn-signal';
import { reportEvent } from '@/modules/event/services/event-api';
import type { Problem } from '@/modules/event/types/event';
import type { EventDatePageProps, EventPageProps } from '@/modules/event/types/pages';

export const EventPage = ({
  storeSlug,
  storeName,
  event: initialEvent,
  series,
}: EventPageProps) => {
  const { event, carried, dates, chooseDate } = useChosenDate(storeSlug, initialEvent, series);
  return (
    <EventDatePage
      key={event.id}
      storeSlug={storeSlug}
      storeName={storeName}
      event={event}
      carried={carried}
      dates={dates}
      onChoose={(id, selection) => void chooseDate(id, selection)}
    />
  );
};

const EventDatePage = ({
  storeSlug,
  storeName,
  event: loadedEvent,
  carried,
  dates,
  onChoose,
}: EventDatePageProps) => {
  const router = useRouter();
  const { viewer, signedOut } = useViewer();
  const { runWithCheck, check } = useBotCheck();
  const [isHolding, setIsHolding] = useState(false);
  const [error, setError] = useState<Problem | null>(() =>
    carried.wasPicked && countTickets(carried.selection) === 0
      ? otherVenueNotice(formatDay(loadedEvent.startsAt, loadedEvent.venue.timezone))
      : null,
  );
  const signInHref = signInPath(storeSlug, `/${storeSlug}/events/${loadedEvent.id}`);

  const sales = useEventSales(storeSlug, loadedEvent, {
    viewer,
    isViewerKnown: viewer !== null || signedOut,
    onSignedOut: () => router.push(signInHref),
    onError: setError,
    runWithCheck,
  });
  const { event, pricedAt, now, room } = sales;
  const step = room?.step.name;
  // A crowd that waits must not be a crowd at the API, so only those who had their turn ask it anything
  const isWaitingOutside = room !== null && step !== ROOM_STEP.INSIDE && step !== ROOM_STEP.OVER;
  const ownTickets = useOwnTickets(event.id, viewer !== null && !isWaitingOutside);
  useTurnSignal(step === ROOM_STEP.CALLED, event.name);
  const buyerSelection = useBuyerSelection({
    storeSlug,
    sales,
    carried,
    isHolding,
    mayHoldTickets: ownTickets.mayHoldTickets,
    onNotice: setError,
  });
  const { seats } = buyerSelection;
  const { selection } = seats;
  const holdTickets = useHoldTickets({
    storeSlug,
    sales,
    buyerSelection,
    ownTickets,
    runWithCheck,
    signedOut,
    setIsHolding,
    setError,
  });

  // The clock stands still while nothing is counted down, and the event may have been asked for since
  const hasEnded = isEventOver(event, Math.max(now, Date.parse(event.now)));
  const { hold, holdRefusal } = ownTickets;
  const [firstTicket] = ownTickets.tickets;
  const batches = useMemo(() => toBatchLists(event, pricedAt), [event, pricedAt]);
  // Whether they have bought is known a moment after their turn, and "Your turn is over" should not blink first
  const isPurchaseUnknown = step === ROOM_STEP.OVER && viewer !== null && !ownTickets.hasAnswer;
  return (
    <>
      <EventScreen
        storeSlug={storeSlug}
        storeName={storeName}
        event={seats.isMapUnusable ? { ...event, hasMap: false } : event}
        dates={dates && { ...dates, onChoose: (id) => onChoose(id, selection) }}
        signedOut={signedOut}
        signInHref={signInHref}
        opensAt={sales.opensAt}
        now={now}
        room={room && isPurchaseUnknown ? { ...room, step: { name: ROOM_STEP.ASKING } } : room}
        hasEnded={hasEnded}
        ownedTicketCount={ownTickets.tickets.length}
        email={viewer?.email ?? null}
        ownedTickets={
          !hasEnded && firstTicket
            ? { lines: ownTickets.tickets, href: `/${storeSlug}/tickets/${firstTicket.id}` }
            : null
        }
        live={sales.live}
        batches={batches}
        availability={seats.placesLeft}
        map={seats.map}
        mapError={seats.mapError}
        onRetryMap={seats.reloadMap}
        openSection={seats.openSection}
        quantities={selection.quantities}
        selection={seats.summary}
        busy={isHolding}
        // Said at once, and by the way to those tickets as soon as that is known
        error={error ?? (hold || !holdRefusal ? null : { text: holdRefusal })}
        activeHold={hold && { href: `/${storeSlug}/checkout/${hold.id}`, until: hold.expiresAt }}
        // Also when they picked signed out, and only signing in showed that they hold some already
        isHoldRefused={holdRefusal !== null || (!isHolding && countTickets(selection) > 0)}
        onOpenSection={seats.setOpenSectionId}
        onToggleSeat={buyerSelection.toggleSeatAt}
        onQuantity={buyerSelection.changeQuantity}
        onHold={() => void holdTickets()}
        onReport={(report) => reportEvent(storeSlug, event.id, report)}
      />
      {check}
    </>
  );
};
