import { endOf, FEW_LEFT, salesEndOf, SHOW_OVER_AFTER_HOURS } from '@kataar/shared';
import { formatCount, formatDateTime } from '@/common/helpers/format';
import type { Show } from '@/common/services/sales';

export type ShowState =
  | 'draft'
  | 'cancelled'
  | 'over'
  | 'started'
  | 'closed'
  | 'opens_later'
  | 'sold_out'
  | 'all_taken'
  | 'nearly_gone'
  | 'on_sale';

const OVER_AFTER_MS = SHOW_OVER_AFTER_HOURS * 3_600_000;

export const isOver = (event: { startsAt: string; endsAt: string | null }, now: number) =>
  now >= Date.parse(endOf(event)) + OVER_AFTER_MS;

/** Nothing more is sold, and nobody goes there any more. */
export const hasEnded = (state: ShowState) => state === 'cancelled' || state === 'over';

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
  if (status === 'draft') {
    return 'draft';
  }
  if (cancelledAt !== null) {
    return 'cancelled';
  }
  if (isOver(show, moment)) {
    return 'over';
  }
  // An event of several days can sell on after its start, and any event can stop before it
  if (moment >= Date.parse(salesEndOf(show))) {
    return moment >= Date.parse(startsAt) ? 'started' : 'closed';
  }
  if (status === 'closed') {
    return 'closed';
  }
  if (salesOpenAt && moment < Date.parse(salesOpenAt)) {
    return 'opens_later';
  }
  if (available === 0) {
    return held > 0 ? 'all_taken' : 'sold_out';
  }
  return available <= capacity * FEW_LEFT ? 'nearly_gone' : 'on_sale';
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
    case 'draft':
      return 'Draft';
    case 'cancelled':
      return 'Cancelled';
    case 'over':
      return 'Over';
    case 'started':
      return 'Started';
    case 'closed':
      return stoppedBecause === null ? 'Sales closed' : 'Sales stopped';
    case 'opens_later':
      return `Opens ${formatDateTime(salesOpenAt!, venue.timezone)}`;
    case 'sold_out':
      return 'Sold out';
    case 'all_taken':
      return `All taken, ${formatCount(held)} being paid for`;
    case 'nearly_gone':
      return `${formatCount(available)} left`;
    case 'on_sale':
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
        show.status !== 'draft' &&
        show.cancelledAt === null &&
        !isOver(show, Date.parse(now)) &&
        (show.held > 0 || show.soldLastHour > 0),
    )
    .toSorted((a, b) => b.soldLastHour - a.soldLastHour || b.held - a.held);
