import { outingLevelOf } from '@kataar/shared';
import { EventTimes } from '@/common/components/event-times';
import { Headline } from '@/common/components/headline';
import { SaveEvent } from '@/common/components/save-event';
import { TextLink } from '@/common/components/text-link';
import { ROUTE } from '@/common/constants/routes';
import { findCategory, eventTypeLabel } from '@/common/helpers/event-label';
import { venueTerm } from '@/common/helpers/visit-text';
import type { EventDetails } from '@/common/types/event';
import { DateTickets } from '@/modules/event/components/date-tickets';
import { EventFacts } from '@/modules/event/components/event-frame';
import { ShareEvent } from '@/modules/event/components/share-event';
import { VisitSummary } from '@/modules/event/components/visit-facts';
import { formatAgeAndLanguages } from '@/modules/event/helpers/good-to-know';
import type { EventPartProps } from '@/modules/event/types/components';

export const EventHeader = ({ storeSlug, event, dates, hasEnded, state }: EventPartProps) => {
  // An outing says its age beside how hard it is
  const ageAndLanguages = formatAgeAndLanguages(
    outingLevelOf(event) ? { ...event, minAge: null } : event,
  );
  return (
    <>
      <Headline max={18}>{event.name}</Headline>
      {/* Before the facts: without a date there is nothing to decide */}
      {dates && <DateTickets storeSlug={storeSlug} event={event} dates={dates} />}
      <EventFacts
        icon={findCategory(event.category).Icon}
        category={eventTypeLabel(event)}
        venueTerm={venueTerm(event)}
        date={<EventTimes event={event} timezone={event.venue.timezone} night />}
        venue={<VenueLines venue={event.venue} />}
      />
      {!event.cancelled && <VisitSummary event={event} />}
      {ageAndLanguages && <p className="mt-4 text-lg font-semibold">{ageAndLanguages}</p>}
      <div className="mt-3 flex flex-wrap gap-x-7">
        {!hasEnded && !event.cancelled && (
          <SaveEvent event={event} storeSlug={storeSlug} isQuiet={!state.isAvailabilityKnown} />
        )}
        <ShareEvent name={event.name} path={`/${storeSlug}/events/${event.id}`} />
      </div>
    </>
  );
};

const VenueLines = ({ venue: { name, city } }: Pick<EventDetails, 'venue'>) => (
  <>
    <TextLink href={`${ROUTE.EXPLORE}?${new URLSearchParams({ q: name })}`}>{name}</TextLink>
    {city && (
      <>
        <br />
        {city}
      </>
    )}
  </>
);
