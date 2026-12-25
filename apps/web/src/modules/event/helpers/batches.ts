import {
  atPriceNow,
  BATCH_OVER_REASON,
  batchNow,
  isBatchOpen,
  isBatchOver,
  type Json,
  type PriceChange,
} from '@kataar/shared';
import type { Told } from '@/common/components/notice';
import { type BatchLine, batchLines } from '@/common/helpers/batch-words';
import { formatCount, formatDayTime, formatPrice, plural } from '@/common/helpers/format';
import type { EventDetails } from '@/common/types/event';
import type { Selection } from '@/modules/event/helpers/selection';

type Batch = EventDetails['batches'][number];

/** The batches of each ticket type that has some. */
const byType = (batches: Batch[]) => Map.groupBy(batches, ({ ticketTypeId }) => ticketTypeId);

/**
 * The event with the prices of this moment. Batches end and open by the clock, and sell out while the page stands open, so it works that out itself
 * and asks nobody. `full` are the batches without a ticket left, or null while the page has not heard of that. While it hears of nothing (not `isLive`), the event may
 * have been asked for since, so a batch is gone when either says so.
 */
export const atThisMoment = (
  event: EventDetails,
  now: number,
  full: readonly string[] | null,
  isLive = true,
): EventDetails => {
  if (event.batches.length === 0) {
    return event;
  }
  const at = new Date(now);
  const batches = full
    ? event.batches.map((batch) => ({
        ...batch,
        soldOut: full.includes(batch.id) || (!isLive && batch.soldOut),
      }))
    : event.batches;
  const types = byType(batches);
  const sells = event.sections.map(({ ticketTypeId }) =>
    batchNow(types.get(ticketTypeId) ?? [], at),
  );
  const openings = sells.flatMap((batch) =>
    batch && !isBatchOpen(batch, at) ? batch.opensAt! : [],
  );
  const isClosed =
    openings.length === sells.length && !(event.salesOpenAt && Date.parse(event.salesOpenAt) > now);
  return {
    ...event,
    batches,
    sections: event.sections.map((section) =>
      atPriceNow(section, types.get(section.ticketTypeId) ?? [], at),
    ),
    nextTicketsAt: isClosed ? openings.toSorted((a, b) => Date.parse(a) - Date.parse(b))[0]! : null,
  };
};

/** When the prices change next by the clock. */
export const nextChange = (
  { batches, salesOpenAt }: Pick<EventDetails, 'batches' | 'salesOpenAt'>,
  now: number,
): number | null => {
  if (batches.length === 0) {
    return null;
  }
  const ahead = [
    salesOpenAt,
    ...batches.flatMap(({ opensAt, endsAt }) => [opensAt, endsAt]),
  ].flatMap((time) => (time && Date.parse(time) > now ? Date.parse(time) : []));
  return ahead.length === 0 ? null : Math.min(...ahead);
};

export interface BatchList {
  ticketTypeId: string;
  ticketType: string;
  /** In the order they sell. */
  lines: BatchLine[];
}

/** For each ticket type with batches, what each of them costs and when. */
export const batchLists = (
  { batches, sections, venue, salesOpenAt }: EventDetails,
  now: number,
): BatchList[] =>
  [...byType(batches)].flatMap(([ticketTypeId, own]) => {
    const section = sections.find((candidate) => candidate.ticketTypeId === ticketTypeId);
    return section
      ? [
          {
            ticketTypeId,
            ticketType: section.ticketType,
            lines: batchLines(
              own,
              { currency: section.currency, timezone: venue.timezone, salesOpenAt },
              now,
            ),
          },
        ]
      : [];
  });

/** What opens at `opensAt`: the sales, or the next batch after a time in which nothing was on sale. */
const isFirstOpening = (
  { batches, salesOpenAt }: Pick<EventDetails, 'batches' | 'salesOpenAt'>,
  opensAt: string,
) =>
  batches.length === 0 || (salesOpenAt !== null && Date.parse(salesOpenAt) === Date.parse(opensAt));

export const opensInWords = (
  event: Pick<EventDetails, 'batches' | 'salesOpenAt' | 'venue'>,
  opensAt: string,
): string =>
  `${isFirstOpening(event, opensAt) ? 'Sales open' : 'Next tickets'} ${formatDayTime(opensAt, event.venue.timezone)}`;

/** "The next 500 tickets open then." Nothing for the first opening, which its title says all of. */
export const nextTicketsWords = (
  event: Pick<EventDetails, 'batches' | 'salesOpenAt'>,
  opensAt: string,
  now: number,
): string => {
  if (isFirstOpening(event, opensAt)) {
    return '';
  }
  const next = [...byType(event.batches).values()]
    .flatMap((own) => batchNow(own, new Date(now)) ?? [])
    .filter((batch) => batch.opensAt && Date.parse(batch.opensAt) === Date.parse(opensAt));
  const count =
    next.length > 0 && next.every(({ quantity }) => quantity !== null)
      ? next.reduce((sum, { quantity }) => sum + quantity!, 0)
      : null;
  return `The next ${count === null ? 'tickets' : plural(count, 'ticket')} open then. `;
};

/** What the API said that exactly these places cost, when that was more than what stood on the page. */
export interface Quote {
  selection: Selection;
  totalMinor: number;
}
/** The higher of what stands on the page and what the API has said. */
export const totalNow = (quote: Quote | null, selection: Selection, totalMinor: number): number =>
  quote?.selection === selection ? Math.max(quote.totalMinor, totalMinor) : totalMinor;

/** What the tickets cost now, for somebody who has seen less. `seen` are the batches whose price stood on their page. */
export const dearerInWords = (
  { totalMinor, currency, over }: Pick<Json<PriceChange>, 'totalMinor' | 'currency' | 'over'>,
  { count, wasMinor, seen }: { count: number; wasMinor: number; seen: ReadonlySet<string> },
): Told => {
  const [why] = over.filter(({ id }) => seen.has(id));
  const text = `${plural(count, 'ticket')} ${count === 1 ? 'is' : 'are'} ${formatPrice(totalMinor, currency)} now, not ${formatPrice(wasMinor, currency)}. Nothing is held yet.`;
  switch (why?.because) {
    case BATCH_OVER_REASON.SOLD_OUT:
      return { title: `${why.name} has just sold out`, text };
    case BATCH_OVER_REASON.ENDED:
      return { title: `${why.name} has just ended`, text };
    case BATCH_OVER_REASON.TOO_FEW:
      return {
        title: `${why.name} has only ${formatCount(why.left)} left for one order`,
        text: `${text} Choose ${why.left === 1 ? 'one' : `${formatCount(why.left)} or fewer`} for the old price.`,
      };
    case undefined:
      return { title: 'The price has changed', text };
  }
};

/** The same for a page that sees it happen, while something is picked on it. `seen` are the batches whose price stood there before. */
export const overSince = (
  { batches }: Pick<EventDetails, 'batches'>,
  seen: ReadonlySet<string>,
  now: number,
): PriceChange['over'] =>
  batches
    .filter((batch) => seen.has(batch.id) && isBatchOver(batch, new Date(now)))
    .map(({ id, name, soldOut }) => ({
      id,
      name,
      because: soldOut ? BATCH_OVER_REASON.SOLD_OUT : BATCH_OVER_REASON.ENDED,
      left: 0,
    }));

/** The batches whose prices the page shows: of each ticket type the one that sells now or opens next. */
export const batchesShown = (
  { batches }: Pick<EventDetails, 'batches'>,
  now: number,
): ReadonlySet<string> =>
  new Set([...byType(batches).values()].flatMap((own) => batchNow(own, new Date(now))?.id ?? []));
