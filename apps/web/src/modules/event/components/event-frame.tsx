'use client';
import type { Picture } from '@kataar/shared';
import { type CSSProperties, memo, type ReactNode } from 'react';
import { Calendar, type Icon, Pin } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { PosterPicture } from '@/common/components/poster-picture';
import { BackLink } from '@/common/components/text-button';
import { paletteFor } from '@/common/helpers/poster-seed';
import { backToExplore, useLastExplore } from '@/common/hooks/use-last-explore';

/** While a clock runs the page is drawn every second, and its large drawings need not be. */
const StillPoster = memo(Poster);

interface FrameProps {
  eventId: string;
  /** Unknown while the event loads. Its poster is not: the id is enough to print it. */
  name?: string;
  picture?: Picture | null;
  /** Leaves more of a phone's first screen to what is below the poster. */
  low?: boolean;
  children: ReactNode;
}

/** The event's own light and poster, around everything its page says. */
export const EventFrame = ({ eventId, name, picture, low = false, children }: FrameProps) => {
  const exploreHref = useLastExplore();
  const onBand = low ? null : picture;
  const tall = onBand ? 'h-[31rem]' : 'h-[23rem]';
  return (
    <div
      className="ambient"
      style={{ '--glow': paletteFor(eventId).ground, '--glow-x': '78%' } as CSSProperties}
    >
      <div className="relative lg:hidden">
        {/* Gone where the words begin: a pale shape behind them would make them hard to read */}
        <StillPoster
          seed={eventId}
          className={`${low ? 'h-[13rem]' : tall} !rounded-none [mask-image:linear-gradient(#000_calc(100%-9rem),transparent_calc(100%-3.5rem))]`}
        />
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-canvas/90 to-transparent"
        />
        {onBand && (
          <div className="absolute inset-x-5 top-18 bottom-28">
            <PosterPicture picture={onBand} onBand />
          </div>
        )}
      </div>
      <div className="mx-auto grid max-w-[84rem] px-5 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-20 lg:px-10 lg:pt-32">
        <div className="relative -mt-24 min-w-0 lg:mt-0">
          {exploreHref && (
            <BackLink href={exploreHref} onClick={backToExplore} className="mb-3 lg:-mt-4 lg:mb-6">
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
    </div>
  );
};

/** What is known of an event at a glance, or the places of it. */
export const EventFacts = ({
  icon: Icon,
  category,
  date,
  venue,
  venueTerm = 'Venue',
}: Record<'category' | 'date' | 'venue', ReactNode> & {
  /** Of the category, once it is known. */ icon?: Icon;
  venueTerm?: string;
}) => (
  <>
    <p className="mt-5 flex items-center gap-3 text-lg font-semibold lg:mt-7 lg:text-xl">
      {Icon && <Icon className="size-6" />}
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
  icon: Icon,
  term,
  children,
}: {
  icon: Icon;
  term: string;
  children: ReactNode;
}) => (
  <div className="flex gap-3">
    <dt className="text-mute">
      <Icon className="size-6" />
      <span className="sr-only">{term}</span>
    </dt>
    <dd className="text-lg leading-tight font-semibold">{children}</dd>
  </div>
);
