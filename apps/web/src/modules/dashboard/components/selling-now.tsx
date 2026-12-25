import Link from 'next/link';
import { Headline } from '@/common/components/headline';
import { HouseCounts, HouseLine } from '@/common/components/house-line';
import { Poster } from '@/common/components/poster';
import { ShowHero } from '@/common/components/show-hero';
import { ROUTE } from '@/common/constants/routes';
import { SHOW_STATE } from '@/common/constants/show-state';
import { eventDays } from '@/common/helpers/event-days';
import { formatCount } from '@/common/helpers/format';
import { showState, stateLabel } from '@/common/helpers/show-state';
import type { Show } from '@/common/types/services';

const hrefOf = ({ id }: Show) => `${ROUTE.EVENTS}/${id}`;

/** The busiest sale fills the top of the page, the way the lead show does in the store. */
export const LeadSale = ({ show, now }: { show: Show; now: string }) => {
  const state = showState(show, now);
  return (
    <Link href={hrefOf(show)} className="poster-link block">
      <ShowHero
        show={show}
        heading={
          <div>
            <Headline as="h2" max={13}>
              {show.name}
            </Headline>
            <p className="mt-4 text-lg leading-snug">
              <strong>
                {state === SHOW_STATE.ON_SALE ? 'Selling now' : stateLabel(state, show)}
              </strong>
              <span className="block text-mute">
                {eventDays(show, show.venue.timezone, now)}, {show.venue.name}
              </span>
            </p>
          </div>
        }
      />
    </Link>
  );
};

export const AlsoSelling = ({ shows }: { shows: Show[] }) => {
  if (shows.length === 0) {
    return null;
  }
  return (
    <ul className="mt-12 divide-y divide-line border-y border-line lg:mt-16">
      {shows.map((show) => (
        <li key={show.id}>
          <Link
            href={hrefOf(show)}
            className="poster-link row-link grid items-center gap-x-10 gap-y-4 py-6 lg:grid-cols-[13rem_minmax(0,17rem)_minmax(0,1fr)]"
          >
            <Poster seed={show.id} strip className="h-20 w-full lg:h-24" />
            <span>
              <span className="display block text-[2rem]">{show.name}</span>
              <span className="figures mt-2 block font-bold">
                {formatCount(show.sold)} of {formatCount(show.capacity)} sold
              </span>
            </span>
            <div>
              <HouseLine show={show} most={60} className="mb-3 block h-8" />
              <HouseCounts show={show} soldLastHour={show.soldLastHour} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
};
