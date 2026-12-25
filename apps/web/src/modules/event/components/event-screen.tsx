'use client';
import { useEffect, useState } from 'react';
import { EVENT_STATUS, outingLevelOf } from '@kataar/shared';
import { AddToCalendar } from '@/common/components/add-to-calendar';
import { ButtonLink } from '@/common/components/button';
import { Connection } from '@/common/components/connection';
import { Headline } from '@/common/components/headline';
import { Rupee, Ticket } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { SaveEvent } from '@/common/components/save-event';
import { TextLink } from '@/common/components/text-link';
import { WhenLines } from '@/common/components/when-lines';
import { BUTTON_SIZE, BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { wasWhen } from '@/common/helpers/event-days';
import { categoryOf, labelOf } from '@/common/helpers/event-label';
import { eventDate, formatDay, plural } from '@/common/helpers/format';
import { linesInWords } from '@/common/helpers/seat-words';
import { venueTerm } from '@/common/helpers/visit-words';
import { About } from '@/modules/event/components/about';
import { BatchPrices } from '@/modules/event/components/batch-prices';
import { DateTickets } from '@/modules/event/components/date-tickets';
import { EventFacts, EventFrame } from '@/modules/event/components/event-frame';
import { EventVideos } from '@/modules/event/components/event-videos';
import { GoodToKnow } from '@/modules/event/components/good-to-know';
import { OnStage, SupportedBy } from '@/modules/event/components/on-stage';
import { Opening } from '@/modules/event/components/opening';
import { Prompt } from '@/modules/event/components/prompt';
import { ReportEvent } from '@/modules/event/components/report-event';
import { SeatSheet } from '@/modules/event/components/seat-sheet';
import { SectionList } from '@/modules/event/components/section-list';
import { SelectionBar } from '@/modules/event/components/selection-bar';
import { Seller } from '@/modules/event/components/seller';
import { ShareEvent } from '@/modules/event/components/share-event';
import { TellMe } from '@/modules/event/components/tell-me';
import { VenueMap } from '@/modules/event/components/venue-map';
import { VisitGlance } from '@/modules/event/components/visit-facts';
import { WaitingRoom } from '@/modules/event/components/waiting-room';
import { LONG_LIST } from '@/modules/event/constants/seat-map';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import { opensInWords } from '@/modules/event/helpers/batches';
import { atAGlance } from '@/modules/event/helpers/know';
import type { EventScreenProps } from '@/modules/event/types/event';

/** Links lead here with `#`. */
const SECTIONS_ID = 'sections';

const scrolling = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

/** Brings a standing section's row into view, where its places are chosen. */
const showInList = (sectionId: string) => {
  const row = document.getElementById(`section-${sectionId}`);
  const folded = row?.closest('details');
  if (folded) {
    folded.open = true;
  }
  row?.scrollIntoView({ block: 'center', behavior: scrolling() });
};

/** To the seats, with the keyboard as well. */
const lookAtSeats = () => {
  const heading = document.getElementById(SECTIONS_ID);
  heading?.scrollIntoView({ behavior: scrolling() });
  heading?.focus({ preventScroll: true });
};

/** What the map answers when a free seat is tapped too early. */
const whyNotYet = ({
  event,
  opensAt,
  room,
  activeHold,
  error,
}: EventScreenProps): string | null => {
  if (opensAt !== null) {
    return opensInWords(event, opensAt);
  }
  if (error?.hasMost) {
    return 'You have the most for one person';
  }
  if (room !== null && room.step.name !== ROOM_STEP.INSIDE) {
    return 'Choose when it is your turn';
  }
  return activeHold !== null ? 'Pay for the tickets you are holding first' : null;
};

export const EventScreen = (props: EventScreenProps) => {
  const {
    storeSlug,
    storeName,
    event,
    dates,
    live,
    availability,
    map,
    mapError,
    openSection,
    activeHold,
    holdRefused,
    selection,
    busy,
    error,
    opensAt,
    room,
    going,
    email,
    onToggleSeat,
    onRetryMap,
    onReport,
  } = props;
  const closed = event.status === EVENT_STATUS.CLOSED;
  const off = event.cancelled;
  // Nobody has been to one that was called off, or has to wait for us to settle something about it
  const over = off ? null : props.over;
  const stopped = event.stopped && !off && over === null;
  const soldOut =
    event.sections.length > 0 &&
    event.sections.every((section) => availability[section.id]?.left === 0);
  const inside = room?.step.name === ROOM_STEP.INSIDE;
  const open = !closed && opensAt === null && (room === null || inside);
  const known = room === null || inside;
  const hasMost = error?.hasMost ?? false;
  const canChoose = open && !soldOut && activeHold === null && !hasMost;
  // Someone who saw the countdown sees it turn into the opening. Whoever comes later finds the usual page.
  const [sawCountdown, setSawCountdown] = useState(opensAt !== null);
  if (opensAt !== null && !sawCountdown) {
    setSawCountdown(true);
  }
  const showsOpening = !closed && room === null && (sawCountdown || opensAt !== null);
  const waits = !closed && (room !== null || showsOpening);
  // Which places are free is not known outside, but the room says when none are
  const nothingLeft =
    soldOut ||
    room?.step.name === ROOM_STEP.SOLD_OUT ||
    (room?.step.name === ROOM_STEP.OUTSIDE && room.step.soldOut);
  useEffect(() => {
    // The router looks for this place while the page still loads, does not find it, and stays at the top. Whoever is further down has moved
    // there before this code came, and may be pressing something
    if (location.hash === `#${SECTIONS_ID}` && window.scrollY === 0) {
      document.getElementById(SECTIONS_ID)?.scrollIntoView();
    }
  }, []);
  // Said where someone is looking: at the top while they wait, at the seats once they choose
  const whileWaiting = open || closed ? null : error;
  // An outing says its age beside how hard it is
  const glance = atAGlance(outingLevelOf(event) ? { ...event, minAge: null } : event);
  const about = (
    <>
      {event.description && <About text={event.description} />}
      <OnStage performers={event.performers} />
    </>
  );
  const holding = activeHold && (
    <Prompt
      text={
        <>
          <strong className="block text-lg font-bold">You already hold tickets here</strong>
          <span className="text-mute">
            They stay held until {eventDate(activeHold.until, event.venue.timezone).time}. Pay for
            them first. If you do not, they go back on sale then, and you can choose again.
          </span>
        </>
      }
    >
      <ButtonLink href={activeHold.href} tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
        <Rupee />
        Finish paying
      </ButtonLink>
    </Prompt>
  );

  return (
    <>
      <EventFrame eventId={event.id} name={event.name} picture={event.poster} low={waits}>
        <Headline max={18}>{event.name}</Headline>
        {/* Before the facts: without a date there is nothing to decide */}
        {dates && <DateTickets storeSlug={storeSlug} event={event} dates={dates} />}
        <EventFacts
          icon={categoryOf(event.category).Icon}
          category={labelOf(event)}
          venueTerm={venueTerm(event)}
          date={<WhenLines event={event} timezone={event.venue.timezone} night />}
          venue={
            <>
              <TextLink href={`${ROUTE.EXPLORE}?${new URLSearchParams({ q: event.venue.name })}`}>
                {event.venue.name}
              </TextLink>
              {event.venue.city && (
                <>
                  <br />
                  {event.venue.city}
                </>
              )}
            </>
          }
        />
        {!off && <VisitGlance event={event} />}
        {glance && <p className="mt-4 text-lg font-semibold">{glance}</p>}
        <div className="mt-3 flex flex-wrap gap-x-7">
          {!over && !off && <SaveEvent event={event} storeSlug={storeSlug} quiet={!known} />}
          <ShareEvent name={event.name} path={`/${storeSlug}/events/${event.id}`} />
        </div>

        {!holdRefused && !stopped && holding}
        {/* Once their turn is over, the waiting room says it in large letters */}
        {going && !stopped && !off && room?.step.name !== ROOM_STEP.OVER && (
          <Prompt
            text={
              <>
                <strong className="block text-lg font-bold">You are going</strong>
                <span className="text-mute">
                  {plural(going.lines.length, 'ticket')}, {linesInWords(going.lines)}
                </span>
              </>
            }
          >
            <ButtonLink href={going.href} className="max-lg:w-full">
              <Ticket />
              Show ticket
            </ButtonLink>
            {!event.isPass && (
              <AddToCalendar
                event={{
                  ...event,
                  venue: event.venue.name,
                  address: event.venue.address,
                  city: event.venue.city,
                }}
                path={`/${storeSlug}/events/${event.id}`}
                className="lg:col-span-2"
              />
            )}
          </Prompt>
        )}
        {!closed && room !== null && (
          <WaitingRoom
            {...props}
            room={room}
            soldOut={soldOut || event.nextTicketsAt !== null}
            error={whileWaiting}
          />
        )}
        {showsOpening && (
          <Opening
            {...props}
            error={whileWaiting}
            soldOut={soldOut}
            choosing={selection.count > 0 || hasMost}
            onLook={lookAtSeats}
          />
        )}
        {/* Nobody whose turn has come should have to get past it to the seats */}
        {room === null && about}
        {room === null && <EventVideos event={event} />}

        {off && <Cancelled {...props} />}
        {over && <Over {...props} had={over.had} />}
        {stopped && <Stopped {...props} />}
        {closed && !stopped && !over && !off && (
          <Verdict
            title="Sales have closed"
            body="No more tickets are sold for this event. One you already have stays valid, and is in My tickets. If you are paying right now, you can still finish."
          />
        )}
        {!waits && !closed && soldOut && (
          <Verdict
            title="Sold out"
            body="Every place is taken. If one comes back, it shows here by itself, so there is no need to refresh."
          />
        )}
        {nothingLeft &&
          !closed &&
          over === null &&
          opensAt === null &&
          event.nextTicketsAt === null &&
          !going &&
          activeHold === null && (
            <TellMe event={event} storeSlug={storeSlug} email={email} quiet={!known} />
          )}

        <section
          aria-labelledby="sections"
          hidden={over !== null || stopped || off}
          className="mt-12"
        >
          <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
            <h2
              id={SECTIONS_ID}
              tabIndex={-1}
              className="scroll-mt-6 text-2xl font-bold tracking-[-0.02em] outline-none lg:text-3xl"
            >
              {headingFor(open && activeHold === null && !hasMost, closed || soldOut)}
            </h2>
            {!closed && known && <Connection live={live} />}
          </div>
          {!closed && room !== null && !hasMost && (
            <p className="mt-4 text-mute">
              {known
                ? 'Every place shown as free is free right now.'
                : 'Have a look around while you wait. Which places are free shows when it is your turn.'}
            </p>
          )}
          {!closed && props.batches.length > 0 && <BatchPrices lists={props.batches} />}
          {holdRefused && holding}
          {hasMost && open && (
            <div className="mt-6">
              <Notice
                tone={NOTICE_TONE.FAILED}
                {...error}
                action={
                  <ButtonLink href={ROUTE.MY_TICKETS} size={BUTTON_SIZE.SMALL}>
                    <Ticket />
                    My tickets
                  </ButtonLink>
                }
              />
            </div>
          )}
          {event.hasMap && !closed && (
            <VenueMap
              map={map}
              error={mapError}
              onRetry={onRetryMap}
              sections={event.sections}
              known={known}
              canChoose={canChoose && !busy}
              whyNot={whyNotYet(props)}
              limit={selection.count >= event.maxTicketsPerHold ? event.maxTicketsPerHold : null}
              onToggleSeat={onToggleSeat}
              onStandingSection={showInList}
            />
          )}
          {event.hasMap && event.sections.length > LONG_LIST ? (
            <details className="group mt-6">
              <summary className="btn w-full list-none" data-size="small">
                <span className="group-open:hidden">Show all {event.sections.length} sections</span>
                <span className="hidden group-open:inline">Hide the sections</span>
              </summary>
              <SectionList {...props} canChoose={canChoose} closed={closed} known={known} />
            </details>
          ) : (
            <SectionList {...props} canChoose={canChoose} closed={closed} known={known} />
          )}
        </section>

        {error &&
          !over &&
          !stopped &&
          !off &&
          !(hasMost && open) &&
          (open || closed) &&
          openSection === null && (
            <div className="mt-6">
              <Notice tone={NOTICE_TONE.FAILED} {...error} />
            </div>
          )}
        {room !== null && about}
        {room !== null && <EventVideos event={event} />}
        <GoodToKnow event={event} />
        <SupportedBy sponsors={event.sponsors} />
        <Seller store={{ name: storeName, slug: storeSlug }} seller={event.seller} />
        <div className="mt-4">
          <ReportEvent onSend={onReport} />
        </div>

        {canChoose && (inside || selection.count > 0) && openSection === null && (
          <div className="sticky bottom-4 z-20 mt-10 lg:bottom-6">
            <SelectionBar {...props} onLook={lookAtSeats} />
          </div>
        )}
      </EventFrame>
      {canChoose && openSection && <SeatSheet {...props} openSection={openSection} />}
    </>
  );
};

const headingFor = (open: boolean, over: boolean): string => {
  if (over) {
    return 'Tickets';
  }
  return open ? 'Choose your place' : 'Places and prices';
};

const Over = ({ storeSlug, storeName, event, had }: EventScreenProps & { had: number }) =>
  had > 0 ? (
    <Verdict
      title="This one is over"
      body={`You had ${plural(had, 'ticket')}. We hope it was a good one. Your order is under My tickets.`}
    >
      <ButtonLink href={ROUTE.MY_TICKETS}>
        <Ticket />
        My tickets
      </ButtonLink>
    </Verdict>
  ) : (
    <Verdict
      title="This one is over"
      body={`It was ${wasWhen(event, event.venue.timezone)}, at ${event.venue.name}.`}
    >
      <ButtonLink href={`/${storeSlug}`}>What {storeName} has on</ButtonLink>
    </Verdict>
  );

/** Whoever had tickets is no longer known here as going, so the way to the money stands there for everybody. */
const Cancelled = ({ storeSlug, storeName, event, dates }: EventScreenProps) => {
  const others =
    dates?.series?.dates.some(({ id, cancelled }) => id !== event.id && !cancelled) ?? false;
  const isFree = event.sections.every(({ priceMinor }) => priceMinor === 0);
  const body = [
    'The organizer called it off.',
    !isFree && 'Everyone with a ticket gets all their money back.',
    others && 'The other dates go ahead.',
  ];
  return (
    <Verdict
      title={
        event.seriesId !== null && !event.isPass
          ? `${formatDay(event.startsAt, event.venue.timezone)} is cancelled`
          : 'This event is cancelled'
      }
      body={body.filter(Boolean).join(' ')}
    >
      {others ? (
        <ButtonLink href={`/${storeSlug}/series/${event.seriesId}`}>See the other dates</ButtonLink>
      ) : (
        <ButtonLink href={`/${storeSlug}`}>What {storeName} has on</ButtonLink>
      )}
      {!isFree && (
        <p className="mt-6 text-mute">
          Had a ticket? <TextLink href={ROUTE.MY_TICKETS}>See where your money is</TextLink>
        </p>
      )}
    </Verdict>
  );
};

/** Neither why nor who is to blame: while we are not sure, we accuse nobody. */
const Stopped = ({ event, going, email }: EventScreenProps) => {
  if (going) {
    const { length } = going.lines;
    return (
      <Verdict
        title="We are checking this event"
        body={`You have ${plural(length, 'ticket')}. ${length === 1 ? 'It stays' : 'They stay'} in My tickets, and the money of this event is not paid to the organizer until this is settled. Please do not set out before you hear from us. We write to ${email}.`}
      >
        <ButtonLink href={ROUTE.MY_TICKETS}>
          <Ticket />
          My tickets
        </ButtonLink>
      </Verdict>
    );
  }
  const { city } = event.venue;
  return (
    <Verdict
      title="You cannot buy tickets here right now"
      body="Kataar has stopped the sales of this event while we check something with the organizer."
    >
      <ButtonLink href={city ? `${ROUTE.EXPLORE}?${new URLSearchParams({ city })}` : ROUTE.EXPLORE}>
        See what&apos;s on{city && ` in ${city}`}
      </ButtonLink>
    </Verdict>
  );
};

const Verdict = ({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children?: React.ReactNode;
}) => {
  return (
    <div className="mt-12">
      <h2 className="display text-5xl lg:text-6xl">{title}</h2>
      <output className="mt-4 block max-w-lg text-lg text-mute">{body}</output>
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
};
