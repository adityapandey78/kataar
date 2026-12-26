'use client';
import { useEffect, useState } from 'react';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import type { EventDetails } from '@/common/types/event';
import { About } from '@/modules/event/components/about';
import { EventFrame } from '@/modules/event/components/event-frame';
import { EventHeader } from '@/modules/event/components/event-header';
import { ActiveHoldPrompt, OwnedTicketsPrompt } from '@/modules/event/components/event-prompts';
import { EventVerdict } from '@/modules/event/components/event-verdict';
import { EventVideos } from '@/modules/event/components/event-videos';
import { GoodToKnow } from '@/modules/event/components/good-to-know';
import { NotifyWhenAvailable } from '@/modules/event/components/notify-when-available';
import { OnStage, SupportedBy } from '@/modules/event/components/on-stage';
import { Opening } from '@/modules/event/components/opening';
import { PLACES_ID, PlacesSection, showPlaces } from '@/modules/event/components/places-section';
import { ReportEvent } from '@/modules/event/components/report-event';
import { SeatSheet } from '@/modules/event/components/seat-sheet';
import { SelectionBar } from '@/modules/event/components/selection-bar';
import { Seller } from '@/modules/event/components/seller';
import { WaitingRoom } from '@/modules/event/components/waiting-room';
import { PAGE_STATE } from '@/modules/event/constants/page-state';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import { eventScreenState, isNotForSale } from '@/modules/event/helpers/event-screen-state';
import type { EventPartProps } from '@/modules/event/types/components';
import type { EventScreenProps } from '@/modules/event/types/event';

export const EventScreen = (props: EventScreenProps) => {
  const { storeSlug, storeName, event, room, openSection, selection } = props;
  const state = eventScreenState(props, useHasSeenCountdown(props.opensAt));
  const { pageState, hasWaitingRoom, hasOpening, canChoose } = state;
  const parts = { ...props, state };
  const isStopped = pageState === PAGE_STATE.STOPPED;
  const isInside = room?.step.name === ROOM_STEP.INSIDE;
  // Once their turn is over, the waiting room says it in large letters
  const showsOwnedTickets = !isStopped && !event.cancelled && room?.step.name !== ROOM_STEP.OVER;
  useScrollToPlacesFromLink();

  return (
    <>
      <EventFrame
        eventId={event.id}
        name={event.name}
        picture={event.poster}
        isCompact={hasWaitingRoom || hasOpening}
      >
        <EventHeader {...parts} />
        {!props.isHoldRefused && !isStopped && <ActiveHoldPrompt {...props} />}
        {showsOwnedTickets && <OwnedTicketsPrompt {...props} />}
        <WaitingPart {...parts} />
        {/* Nobody whose turn has come should have to get past it to the seats */}
        {room === null && <EventStory event={event} />}

        <EventVerdict {...props} pageState={pageState} />
        <ReturnedTicketsPrompt {...parts} />
        <PlacesSection {...parts} />
        <ChoosingError {...parts} />

        {room !== null && <EventStory event={event} />}
        <GoodToKnow event={event} />
        <SupportedBy sponsors={event.sponsors} />
        <Seller store={{ name: storeName, slug: storeSlug }} seller={event.seller} />
        <div className="mt-4">
          <ReportEvent onSend={props.onReport} />
        </div>

        {canChoose && (isInside || selection.count > 0) && openSection === null && (
          <div className="sticky bottom-4 z-20 mt-10 lg:bottom-6">
            <SelectionBar {...props} onShowSeats={showPlaces} />
          </div>
        )}
      </EventFrame>
      {canChoose && openSection && <SeatSheet {...props} openSection={openSection} />}
    </>
  );
};

/** Someone who saw the countdown sees it turn into the opening. Whoever comes later finds the usual page. */
const useHasSeenCountdown = (opensAt: string | null): boolean => {
  const [hasSeenCountdown, setHasSeenCountdown] = useState(opensAt !== null);
  if (opensAt !== null && !hasSeenCountdown) {
    setHasSeenCountdown(true);
  }
  return hasSeenCountdown;
};

/**
 * The router looks for this place while the page still loads, does not find it, and stays at the top. Whoever is further down has moved
 * there before this code came, and may be pressing something.
 */
const useScrollToPlacesFromLink = () => {
  useEffect(() => {
    if (location.hash === `#${PLACES_ID}` && window.scrollY === 0) {
      document.getElementById(PLACES_ID)?.scrollIntoView();
    }
  }, []);
};

const WaitingPart = ({ state, ...props }: EventPartProps) => {
  const { event, room, selection } = props;
  const { isOpen, isClosed, isSoldOut, hasReachedPersonLimit } = state;
  // Said where someone is looking: here while they wait, at the seats once they choose
  const error = isOpen || isClosed ? null : props.error;
  if (state.hasWaitingRoom && room !== null) {
    return (
      <WaitingRoom
        {...props}
        room={room}
        isSoldOut={isSoldOut || event.nextTicketsAt !== null}
        error={error}
      />
    );
  }
  return (
    state.hasOpening && (
      <Opening
        {...props}
        error={error}
        isSoldOut={isSoldOut}
        hasChosen={selection.count > 0 || hasReachedPersonLimit}
        onShowSeats={showPlaces}
      />
    )
  );
};

const EventStory = ({ event }: { event: EventDetails }) => (
  <>
    {event.description && <About text={event.description} />}
    <OnStage performers={event.performers} />
    <EventVideos event={event} />
  </>
);

const ReturnedTicketsPrompt = (props: EventPartProps) => {
  const { storeSlug, event, email, state } = props;
  const isWaitingForTickets =
    state.isNothingLeft &&
    !state.isClosed &&
    !props.hasEnded &&
    props.opensAt === null &&
    event.nextTicketsAt === null;
  const hasTickets = props.ownedTickets !== null || props.activeHold !== null;
  if (!isWaitingForTickets || hasTickets) {
    return null;
  }
  return (
    <NotifyWhenAvailable
      event={event}
      storeSlug={storeSlug}
      email={email}
      isQuiet={!state.isAvailabilityKnown}
    />
  );
};

const ChoosingError = ({ error, openSection, state }: EventPartProps) => {
  const { pageState, isOpen, isClosed, hasReachedPersonLimit } = state;
  const isSaidElsewhere = openSection !== null || (hasReachedPersonLimit && isOpen);
  if (!error || isSaidElsewhere || isNotForSale(pageState) || !(isOpen || isClosed)) {
    return null;
  }
  return (
    <div className="mt-6">
      <Notice tone={NOTICE_TONE.FAILED} {...error} />
    </div>
  );
};
