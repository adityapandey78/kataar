import { FEW_LEFT, SHOW_OVER_AFTER_HOURS } from '@kataar/shared';
import { formatCount, formatDateTime } from '@/common/helpers/format';
import type { Show } from '@/common/services/sales';

export type ShowState = 'draft' | 'over' | 'started' | 'closed' | 'opens_later' | 'sold_out' | 'all_taken' | 'nearly_gone' | 'on_sale';

const OVER_AFTER_MS = SHOW_OVER_AFTER_HOURS * 3_600_000;

export const isOver = (startsAt: string, now: number) => now >= Date.parse(startsAt) + OVER_AFTER_MS;

type Told = Pick<Show, 'status' | 'startsAt' | 'salesOpenAt' | 'capacity' | 'held' | 'available'>;

/** How a show is doing, in one word. The first rule that fits wins. */
export function showState({ status, startsAt, salesOpenAt, capacity, held, available }: Told, now: string): ShowState {
  if (status === 'draft') return 'draft';
  if (isOver(startsAt, Date.parse(now))) return 'over';
  if (Date.parse(now) >= Date.parse(startsAt)) return 'started';
  if (status === 'closed') return 'closed';
  if (salesOpenAt && Date.parse(now) < Date.parse(salesOpenAt)) return 'opens_later';
  if (available === 0) return held > 0 ? 'all_taken' : 'sold_out';
  return available <= capacity * FEW_LEFT ? 'nearly_gone' : 'on_sale';
}

export function stateLabel(state: ShowState, { held, available, salesOpenAt, venue }: Pick<Show, 'held' | 'available' | 'salesOpenAt' | 'venue'>): string {
  switch (state) {
    case 'draft':
      return 'Draft';
    case 'over':
      return 'Over';
    case 'started':
      return 'Started';
    case 'closed':
      return 'Sales closed';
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
}

/** Shows with a sale going on at this moment, the busiest first. */
export const sellingNow = <T extends Told & Pick<Show, 'soldLastHour'>>(shows: T[], now: string): T[] =>
  shows
    .filter((show) => show.status !== 'draft' && !isOver(show.startsAt, Date.parse(now)) && (show.held > 0 || show.soldLastHour > 0))
    .toSorted((a, b) => b.soldLastHour - a.soldLastHour || b.held - a.held);
