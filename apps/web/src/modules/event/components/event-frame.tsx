'use client';
import { memo, type ReactNode } from 'react';
import { EventGlow } from '@/common/components/event-glow';
import { Calendar, type Icon, Pin } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { PosterPicture } from '@/common/components/poster-picture';
import { BackLink } from '@/common/components/text-button';
import { returnToExplore, useLastExplore } from '@/common/hooks/use-last-explore';
import type { EventFrameProps } from '@/modules/event/types/components';

/** While a clock runs the page is drawn every second, and its large drawings need not be. */
const StillPoster = memo(Poster);

export const EventFrame = ({
  eventId,
  name,
  picture,
  isCompact = false,
  children,
}: EventFrameProps) => {
  const exploreHref = useLastExplore();
  const bandPicture = isCompact ? null : picture;
  const fullHeight = bandPicture ? 'h-[31rem]' : 'h-[23rem]';
  return (
    <EventGlow eventId={eventId} x="78%">
      <div className="relative lg:hidden">
        {/* Gone where the words begin: a pale shape behind them would make them hard to read */}
        <StillPoster
          seed={eventId}
          className={`${isCompact ? 'h-[13rem]' : fullHeight} !rounded-none [mask-image:linear-gradient(#000_calc(100%-9rem),transparent_calc(100%-3.5rem))]`}
        />
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-canvas/90 to-transparent"
        />
        {bandPicture && (
          <div className="absolute inset-x-5 top-18 bottom-28">
            <PosterPicture picture={bandPicture} onBand />
          </div>
        )}
      </div>
      <div className="mx-auto grid max-w-[84rem] px-5 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-20 lg:px-10 lg:pt-32">
        <div className="relative -mt-24 min-w-0 lg:mt-0">
          {exploreHref && (
            <BackLink
              href={exploreHref}
              onClick={returnToExplore}
              className="mb-3 lg:-mt-4 lg:mb-6"
            >
              Back to Explore
            </BackLink>
          )}
          {children}
        </div>
        <div className="max-lg:hidden">
          <StillPoster
            seed={eventId}
            name={name}
            picture={picture}
            className="sticky top-10 aspect-[4/5] rotate-[1.5deg]"
          />
        </div>
      </div>
    </EventGlow>
  );
};

export const EventFacts = ({
  icon: CategoryIcon,
  category,
  date,
  venue,
  venueTerm = 'Venue',
}: Record<'category' | 'date' | 'venue', ReactNode> & {
  icon?: Icon;
  venueTerm?: string;
}) => (
  <>
    <p className="mt-5 flex items-center gap-3 text-lg font-semibold lg:mt-7 lg:text-xl">
      {CategoryIcon && <CategoryIcon className="size-6" />}
      {category}
    </p>
    <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
      <Fact icon={Calendar} term="Date">
        {date}
      </Fact>
      <Fact icon={Pin} term={venueTerm}>
        {venue}
      </Fact>
    </dl>
  </>
);

const Fact = ({
  icon: TermIcon,
  term,
  children,
}: {
  icon: Icon;
  term: string;
  children: ReactNode;
}) => (
  <div className="flex gap-3">
    <dt className="text-mute">
      <TermIcon className="size-6" />
      <span className="sr-only">{term}</span>
    </dt>
    <dd className="text-lg leading-tight font-semibold">{children}</dd>
  </div>
);
