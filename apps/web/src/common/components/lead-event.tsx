import Link from 'next/link';
import { PLACES_LEFT } from '@kataar/shared';
import { Headline } from '@/common/components/headline';
import { Poster, PosterPile } from '@/common/components/poster';
import { BUTTON_TONE } from '@/common/constants/looks';
import { countMoreDates, headlineDate, moreDatesText } from '@/common/helpers/event-days';
import { eventButtonText } from '@/common/helpers/featured-event';
import type { ListedEvent } from '@/common/types/event';

export const LeadEvent = ({
  slug,
  event,
  now,
}: {
  slug: string;
  event: ListedEvent;
  now: string;
}) => {
  const { day, month, line } = headlineDate(event, event.venue.timezone, now);
  const isSoldOut = event.left === PLACES_LEFT.NONE;
  const buttonTone = isSoldOut ? undefined : BUTTON_TONE.PRIMARY;
  const buttonText = eventButtonText(event);
  return (
    <Link
      href={`/${slug}/events/${event.id}`}
      className="poster-link group grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_29rem] lg:gap-14"
    >
      <PosterPile
        seed={event.id}
        more={countMoreDates(event)}
        className={`w-full lg:order-2 ${isSoldOut ? 'opacity-55 grayscale' : ''}`}
      >
        <Poster seed={event.id} name={event.name} picture={event.poster} className="aspect-[4/5]" />
      </PosterPile>
      <div className="lg:pb-2">
        <Headline as="h2" className="max-lg:sr-only">
          {event.name}
        </Headline>
        <div className="flex items-end justify-between gap-5 lg:mt-12 lg:justify-start lg:gap-12">
          <p className="flex items-center gap-3.5">
            <span className="display text-[3.5rem] lg:text-[4.5rem]">{day}</span>
            <span className="leading-tight font-semibold">
              {month}
              <br />
              <span className="text-mute">
                {line}
                {moreDatesText(event)}
              </span>
              <br />
              <span className="text-mute">{event.venue.name}</span>
            </span>
          </p>
          <span className="btn max-lg:hidden" data-tone={buttonTone}>
            {buttonText}
          </span>
        </div>
        <span className="btn mt-5 w-full lg:hidden" data-tone={buttonTone}>
          {buttonText}
        </span>
      </div>
    </Link>
  );
};
