import { ButtonLink } from '@/common/components/button';
import { Connection } from '@/common/components/connection';
import { Ticket } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { BUTTON_SIZE, NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { prefersReducedMotion } from '@/common/helpers/motion';
import { BatchPrices } from '@/modules/event/components/batch-prices';
import { ActiveHoldPrompt } from '@/modules/event/components/event-prompts';
import { Folded } from '@/modules/event/components/folded';
import { SectionList } from '@/modules/event/components/section-list';
import { VenueMap } from '@/modules/event/components/venue-map';
import { FOLD_SECTIONS_ABOVE } from '@/modules/event/constants/seat-map';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import { formatOpening } from '@/modules/event/helpers/batches';
import { isNotForSale } from '@/modules/event/helpers/event-screen-state';
import type { EventPartProps } from '@/modules/event/types/components';
import type { EventScreenProps } from '@/modules/event/types/event';

export const PLACES_ID = 'sections';

const scrollBehavior = () => (prefersReducedMotion() ? 'auto' : 'smooth');

export const showPlaces = () => {
  const heading = document.getElementById(PLACES_ID);
  heading?.scrollIntoView({ behavior: scrollBehavior() });
  heading?.focus({ preventScroll: true });
};

const showSectionRow = (sectionId: string) => {
  const row = document.getElementById(`section-${sectionId}`);
  const foldedList = row?.closest('details');
  if (foldedList) {
    foldedList.open = true;
  }
  row?.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
};

export const PlacesSection = (props: EventPartProps) => {
  const { event, room, live, activeHold, isHoldRefused, batches, state } = props;
  const { pageState, isClosed, isAvailabilityKnown, hasReachedPersonLimit } = state;
  return (
    <section aria-labelledby="sections" hidden={isNotForSale(pageState)} className="mt-12">
      <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
        <h2
          id={PLACES_ID}
          tabIndex={-1}
          className="scroll-mt-6 text-2xl font-bold tracking-[-0.02em] outline-none lg:text-3xl"
        >
          {headingFor(state, activeHold !== null)}
        </h2>
        {!isClosed && isAvailabilityKnown && <Connection live={live} />}
      </div>
      {!isClosed && room !== null && !hasReachedPersonLimit && (
        <p className="mt-4 text-mute">
          {isAvailabilityKnown
            ? 'Every place shown as free is free right now.'
            : 'Have a look around while you wait. Which places are free shows when it is your turn.'}
        </p>
      )}
      {!isClosed && batches.length > 0 && <BatchPrices lists={batches} />}
      {isHoldRefused && <ActiveHoldPrompt {...props} />}
      {hasReachedPersonLimit && state.isOpen && <PersonLimitNotice {...props} />}
      {event.hasMap && !isClosed && <EventMap {...props} />}
      <FoldedSectionList {...props} />
    </section>
  );
};

const headingFor = (
  { isOpen, isClosed, isSoldOut, hasReachedPersonLimit }: EventPartProps['state'],
  hasActiveHold: boolean,
): string => {
  if (isClosed || isSoldOut) {
    return 'Tickets';
  }
  return isOpen && !hasActiveHold && !hasReachedPersonLimit
    ? 'Choose your place'
    : 'Places and prices';
};

const PersonLimitNotice = ({ error }: EventScreenProps) => (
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
);

const EventMap = (props: EventPartProps) => {
  const { event, map, mapError, onRetryMap, selection, busy, onToggleSeat, state } = props;
  const { maxTicketsPerHold } = event;
  return (
    <VenueMap
      map={map}
      error={mapError}
      onRetry={onRetryMap}
      sections={event.sections}
      isAvailabilityKnown={state.isAvailabilityKnown}
      canChoose={state.canChoose && !busy}
      cannotChooseReason={cannotChooseReason(props)}
      reachedLimit={selection.count >= maxTicketsPerHold ? maxTicketsPerHold : null}
      onToggleSeat={onToggleSeat}
      onStandingSection={showSectionRow}
    />
  );
};

const cannotChooseReason = ({
  event,
  opensAt,
  room,
  activeHold,
  error,
}: EventScreenProps): string | null => {
  if (opensAt !== null) {
    return formatOpening(event, opensAt);
  }
  if (error?.hasReachedPersonLimit) {
    return 'You have the most for one person';
  }
  if (room !== null && room.step.name !== ROOM_STEP.INSIDE) {
    return 'Choose when it is your turn';
  }
  return activeHold !== null ? 'Pay for the tickets you are holding first' : null;
};

const FoldedSectionList = ({ state, ...props }: EventPartProps) => {
  const { hasMap, sections } = props.event;
  const list = (
    <SectionList
      {...props}
      canChoose={state.canChoose}
      isClosed={state.isClosed}
      isAvailabilityKnown={state.isAvailabilityKnown}
    />
  );
  if (!hasMap || sections.length <= FOLD_SECTIONS_ABOVE) {
    return list;
  }
  return (
    <Folded showText={`Show all ${sections.length} sections`} hideText="Hide the sections">
      {list}
    </Folded>
  );
};
