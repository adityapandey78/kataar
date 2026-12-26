import Link from 'next/link';
import type { ReactNode } from 'react';
import { EVENT_STATUS, EXPLORE_STATE, type ExploreState } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { CapacityBar } from '@/common/components/capacity-bar';
import { Rows } from '@/common/components/panel';
import { BlankPoster, Poster, PosterPile } from '@/common/components/poster';
import { ShowLabel } from '@/common/components/show-label';
import { ROUTE } from '@/common/constants/routes';
import { SHOW_STATE } from '@/common/constants/show-state';
import { eventDatesText } from '@/common/helpers/event-days';
import { formatCount, formatMoney, plural } from '@/common/helpers/format';
import { showState } from '@/common/helpers/show-state';
import type { Show } from '@/common/types/services';

const ROW_GRID =
  'grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3.5 py-5 lg:grid-cols-[5rem_minmax(0,1fr)_minmax(0,1.15fr)_9.5rem] lg:gap-x-7';
const NAME = 'display block text-[1.625rem] !leading-[1.02] lg:text-[1.875rem]';
const CAPACITY_BAR = 'block h-6 max-lg:col-span-3 lg:h-7';

/** What it has brought in is only for those who may know. */
export const ShowRow = ({ show, now, action }: { show: Show; now: string; action?: ReactNode }) => {
  const { id, name, poster, venue, sales } = show;
  const moreDates = show.dates - 1;
  return (
    <li className={action ? 'flex items-center gap-x-1 lg:gap-x-4' : undefined}>
      <Link
        href={`${ROUTE.EVENTS}/${id}`}
        className={`poster-link row-link min-w-0 grow ${ROW_GRID}`}
      >
        <PosterPile seed={id} more={moreDates}>
          <Poster seed={id} name={name} picture={poster} className="aspect-[4/5] w-full" />
        </PosterPile>
        <span className="min-w-0 max-lg:col-span-2">
          <span className={NAME}>{name}</span>
          <span className="mt-1.5 block leading-snug text-mute">
            {eventDatesText(show, venue.timezone, now)}
            {moreDates > 0 && ` and ${plural(moreDates, 'more date')}`}
            <br />
            {venue.name}
          </span>
        </span>
        <ShowCapacity show={show} />
        <span className="figures flex flex-col items-end gap-1 text-right max-lg:-mt-1 max-lg:self-start">
          <ShowLabel show={show} now={now} />
          <ExploreStatus show={show} now={now} />
          {sales && sales.grossMinor > 0 && (
            <span className="text-mute">{formatMoney(sales.grossMinor, sales.currency)}</span>
          )}
        </span>
      </Link>
      {action}
    </li>
  );
};

const ShowCapacity = ({ show }: { show: Show }) => {
  const { capacity, sold, held, status } = show;
  return (
    <span className="max-lg:contents">
      <CapacityBar show={show} maxStrokes={60} className={CAPACITY_BAR} />
      <span className="figures flex max-lg:col-span-2 max-lg:-mt-1 max-lg:self-start lg:mt-2 flex-wrap gap-x-5 font-semibold">
        <span>
          {status === EVENT_STATUS.DRAFT
            ? `${formatCount(capacity)} places`
            : `${formatCount(sold)} of ${formatCount(capacity)} sold`}
        </span>
        {held > 0 && <span className="text-rani">{formatCount(held)} being paid for</span>}
      </span>
    </span>
  );
};

const ExploreStatus = ({ show, now }: { show: Show; now: string }) => {
  switch (showState(show, now)) {
    case SHOW_STATE.DRAFT:
    case SHOW_STATE.CANCELLED:
    case SHOW_STATE.OVER:
    case SHOW_STATE.STARTED:
    case SHOW_STATE.CLOSED:
      return null;
    default: {
      const { state } = show.explore;
      const needsOrganizer = state === EXPLORE_STATE.TAKEN_OFF || state === EXPLORE_STATE.NOT_YET;
      return (
        <span className={needsOrganizer ? 'font-semibold text-alert' : 'text-mute'}>
          {EXPLORE_TEXT[state]}
        </span>
      );
    }
  }
};

const EXPLORE_TEXT: Readonly<Record<ExploreState, string>> = {
  [EXPLORE_STATE.SHOWN]: 'On Explore',
  [EXPLORE_STATE.OFF]: 'By link only',
  [EXPLORE_STATE.WAITING]: 'Being checked',
  [EXPLORE_STATE.NOT_YET]: 'Answer our email',
  [EXPLORE_STATE.TAKEN_OFF]: 'Off Explore',
};

const BLANK_NAME_WIDTHS = ['8em', '5.5em', '7em', '4.5em'];

export const BlankShowRows = ({ rows }: { rows: number }) => (
  <Rows>
    {Array.from({ length: rows }, (_, row) => (
      <li key={row} className={ROW_GRID}>
        <BlankPoster className="aspect-[4/5] w-full" bare />
        <span className="min-w-0 max-lg:col-span-2">
          <span className={NAME}>
            <BlankText width={BLANK_NAME_WIDTHS[row % BLANK_NAME_WIDTHS.length]} />
          </span>
          <span className="mt-1.5 block leading-snug text-mute">
            <BlankText width="21ch" />
            <br />
            <BlankText width="12ch" />
          </span>
        </span>
        <span className="max-lg:contents">
          <span className={`text-[1.5rem] leading-none ${CAPACITY_BAR} lg:text-[1.75rem]`}>
            <BlankText />
          </span>
          <span className="block max-lg:col-span-2 max-lg:-mt-1 max-lg:self-start lg:mt-2">
            <BlankText width="13ch" />
          </span>
        </span>
        <span className="block text-right max-lg:-mt-1 max-lg:self-start">
          <BlankText width="7ch" />
        </span>
      </li>
    ))}
  </Rows>
);
