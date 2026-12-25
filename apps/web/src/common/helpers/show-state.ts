import { endOf, EVENT_STATUS, FEW_LEFT, salesEndOf, SHOW_OVER_AFTER_HOURS } from '@kataar/shared';
import { SHOW_STATE, type ShowState } from '@/common/constants/show-state';
import { formatCount, formatDateTime } from '@/common/helpers/format';
import type { Show } from '@/common/services/sales';

const OVER_AFTER_MS = SHOW_OVER_AFTER_HOURS * 3_600_000;

export const isOver = (event: { startsAt: string; endsAt: string | null }, now: number) =>
  now >= Date.parse(endOf(event)) + OVER_AFTER_MS;

/** Nothing more is sold, and nobody goes there any more. */
export const hasEnded = (state: ShowState) =>
  state === SHOW_STATE.CANCELLED || state === SHOW_STATE.OVER;

type Told = Pick<
  Show,
  | 'status'
  | 'cancelledAt'
  | 'startsAt'
  | 'endsAt'
  | 'salesOpenAt'
  | 'salesEndAt'
  | 'capacity'
  | 'held'
  | 'available'
>;

/** How a show is doing, in one word. The first rule that fits wins. */
export const showState = (show: Told, now: string): ShowState => {
  const { status, cancelledAt, startsAt, salesOpenAt, capacity, held, available } = show;
  const moment = Date.parse(now);
  if (status === EVENT_STATUS.DRAFT) {
    return SHOW_STATE.DRAFT;
  }
  if (cancelledAt !== null) {
    return SHOW_STATE.CANCELLED;
  }
  if (isOver(show, moment)) {
    return SHOW_STATE.OVER;
  }
  // An event of several days can sell on after its start, and any event can stop before it
  if (moment >= Date.parse(salesEndOf(show))) {
    return moment >= Date.parse(startsAt) ? SHOW_STATE.STARTED : SHOW_STATE.CLOSED;
  }
  if (status === EVENT_STATUS.CLOSED) {
    return SHOW_STATE.CLOSED;
  }
  if (salesOpenAt && moment < Date.parse(salesOpenAt)) {
    return SHOW_STATE.OPENS_LATER;
  }
  if (available === 0) {
    return held > 0 ? SHOW_STATE.ALL_TAKEN : SHOW_STATE.SOLD_OUT;
  }
  return available <= capacity * FEW_LEFT ? SHOW_STATE.NEARLY_GONE : SHOW_STATE.ON_SALE;
};

export const stateLabel = (
  state: ShowState,
  {
    held,
    available,
    salesOpenAt,
    stoppedBecause,
    venue,
  }: Pick<Show, 'held' | 'available' | 'salesOpenAt' | 'stoppedBecause' | 'venue'>,
): string => {
  switch (state) {
    case SHOW_STATE.DRAFT:
      return 'Draft';
    case SHOW_STATE.CANCELLED:
      return 'Cancelled';
    case SHOW_STATE.OVER:
      return 'Over';
    case SHOW_STATE.STARTED:
      return 'Started';
    case SHOW_STATE.CLOSED:
      return stoppedBecause === null ? 'Sales closed' : 'Sales stopped';
    case SHOW_STATE.OPENS_LATER:
      return `Opens ${formatDateTime(salesOpenAt!, venue.timezone)}`;
    case SHOW_STATE.SOLD_OUT:
      return 'Sold out';
    case SHOW_STATE.ALL_TAKEN:
      return `All taken, ${formatCount(held)} being paid for`;
    case SHOW_STATE.NEARLY_GONE:
      return `${formatCount(available)} left`;
    case SHOW_STATE.ON_SALE:
      return 'On sale';
  }
};

/** Shows with a sale going on at this moment, the busiest first. */
export const sellingNow = <T extends Told & Pick<Show, 'soldLastHour'>>(
  shows: T[],
  now: string,
): T[] =>
  shows
    .filter(
      (show) =>
        show.status !== EVENT_STATUS.DRAFT &&
        show.cancelledAt === null &&
        !isOver(show, Date.parse(now)) &&
        (show.held > 0 || show.soldLastHour > 0),
    )
    .toSorted((a, b) => b.soldLastHour - a.soldLastHour || b.held - a.held);
