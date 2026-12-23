'use client';
import { type CSSProperties, memo, type ReactNode } from 'react';
import { Poster } from '@/common/components/poster';
import { ActionLink } from '@/common/components/text-button';
import { paletteFor } from '@/common/helpers/poster-seed';
import { backToExplore, useLastExplore } from '@/common/hooks/use-last-explore';

/** While a clock runs the page is drawn every second, and its large drawings need not be. */
const StillPoster = memo(Poster);

interface FrameProps {
  eventId: string;
  /** Unknown while the event loads. Its poster is not: the id is enough to print it. */
  name?: string;
  /** Leaves more of a phone's first screen to what is below the poster. */
  low?: boolean;
  children: ReactNode;
}

/** The event's own light and poster, around everything its page says. */
export function EventFrame({ eventId, name, low = false, children }: FrameProps) {
  const exploreHref = useLastExplore();
  return (
    <div className="ambient" style={{ '--glow': paletteFor(eventId).ground, '--glow-x': '78%' } as CSSProperties}>
      <div className="relative lg:hidden">
        {/* Gone where the words begin: a pale shape behind them would make them hard to read */}
        <StillPoster seed={eventId} className={`${low ? 'h-[13rem]' : 'h-[23rem]'} !rounded-none [mask-image:linear-gradient(#000_calc(100%-9rem),transparent_calc(100%-3.5rem))]`} />
        <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-canvas/90 to-transparent" />
      </div>
      <div className="mx-auto grid max-w-[84rem] px-5 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-20 lg:px-10 lg:pt-32">
        <div className="relative -mt-24 min-w-0 lg:mt-0">
          {exploreHref && (
            <ActionLink href={exploreHref} onClick={backToExplore} className="mb-3 gap-2 lg:-mt-4 lg:mb-6">
              <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M11.5 4l-6 6 6 6M5.5 10H18" />
              </svg>
              Back to Explore
            </ActionLink>
          )}
          {children}
        </div>
        <div className="max-lg:hidden">
          <StillPoster seed={eventId} name={name} className="sticky top-10 aspect-[4/5] rotate-[1.5deg]" />
        </div>
      </div>
    </div>
  );
}

/** What is known of an event at a glance, or the places of it. */
export const EventFacts = ({ category, date, venue }: Record<'category' | 'date' | 'venue', ReactNode>) => (
  <>
    <p className="mt-5 text-lg font-semibold lg:mt-7 lg:text-xl">{category}</p>
    <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
      <div>
        <dt className="label text-mute">Date</dt>
        <dd className="mt-1 text-lg leading-tight font-semibold">{date}</dd>
      </div>
      <div>
        <dt className="label text-mute">Venue</dt>
        <dd className="mt-1 text-lg leading-tight font-semibold">{venue}</dd>
      </div>
    </dl>
  </>
);
