import {
  withCurrentPrice,
  BATCH_OVER_REASON,
  currentBatch,
  isBatchOpen,
  isBatchOver,
  type Json,
  type PriceChange,
} from '@kataar/shared';
import { batchLines } from '@/common/helpers/batch-text';
import { formatCount, formatDayTime, formatPrice, plural } from '@/common/helpers/format';
import type { NoticeContent } from '@/common/types/components';
import type { EventDetails } from '@/common/types/event';
import type { Batch, BatchList, Quote, Selection } from '@/modules/event/types/helpers';

const groupByTicketType = (batches: Batch[]) =>
  Map.groupBy(batches, ({ ticketTypeId }) => ticketTypeId);

/**
 * The event with the prices of this moment. Batches end and open by the clock, and sell out while the page stands open, so it works that out itself
 * and asks nobody. `fullBatches` have no ticket left, and are null while the page has not heard of that. While it hears of nothing (not `isLive`), the event may
 * have been asked for since, so a batch is gone when either says so.
 */
export const withCurrentBatches = (
  event: EventDetails,
  now: number,
  fullBatches: readonly string[] | null,
  isLive = true,
): EventDetails => {
  if (event.batches.length === 0) {
    return event;
  }
  const at = new Date(now);
  const batches = fullBatches
    ? event.batches.map((batch) => ({
        ...batch,
        soldOut: fullBatches.includes(batch.id) || (!isLive && batch.soldOut),
      }))
    : event.batches;
  const batchesByType = groupByTicketType(batches);
  const batchesOnSale = event.sections.map(({ ticketTypeId }) =>
    currentBatch(batchesByType.get(ticketTypeId) ?? [], at),
  );
  const nextOpenings = batchesOnSale.flatMap((batch) =>
    batch && !isBatchOpen(batch, at) ? batch.opensAt! : [],
  );
  const isBeforeSales = event.salesOpenAt !== null && Date.parse(event.salesOpenAt) > now;
  const isNothingOpen = nextOpenings.length === batchesOnSale.length;
  return {
    ...event,
    batches,
    sections: event.sections.map((section) =>
      withCurrentPrice(section, batchesByType.get(section.ticketTypeId) ?? [], at),
    ),
    nextTicketsAt: isNothingOpen && !isBeforeSales ? findEarliest(nextOpenings) : null,
  };
};

const findEarliest = (times: string[]): string =>
  times.toSorted((a, b) => Date.parse(a) - Date.parse(b))[0]!;

export const findNextPriceChange = (
  { batches, salesOpenAt }: Pick<EventDetails, 'batches' | 'salesOpenAt'>,
  now: number,
): number | null => {
  if (batches.length === 0) {
    return null;
  }
  const upcomingTimes = [
    salesOpenAt,
    ...batches.flatMap(({ opensAt, endsAt }) => [opensAt, endsAt]),
  ].flatMap((time) => (time && Date.parse(time) > now ? Date.parse(time) : []));
  return upcomingTimes.length === 0 ? null : Math.min(...upcomingTimes);
};

export const toBatchLists = (
  { batches, sections, venue, salesOpenAt }: EventDetails,
  now: number,
): BatchList[] =>
  [...groupByTicketType(batches)].flatMap(([ticketTypeId, ownBatches]) => {
    const section = sections.find((candidate) => candidate.ticketTypeId === ticketTypeId);
    return section
      ? [
          {
            ticketTypeId,
            ticketType: section.ticketType,
            lines: batchLines(
              ownBatches,
              { currency: section.currency, timezone: venue.timezone, salesOpenAt },
              now,
            ),
          },
        ]
      : [];
  });

const isFirstOpening = (
  { batches, salesOpenAt }: Pick<EventDetails, 'batches' | 'salesOpenAt'>,
  opensAt: string,
) =>
  batches.length === 0 || (salesOpenAt !== null && Date.parse(salesOpenAt) === Date.parse(opensAt));

export const formatOpening = (
  event: Pick<EventDetails, 'batches' | 'salesOpenAt' | 'venue'>,
  opensAt: string,
): string =>
  `${isFirstOpening(event, opensAt) ? 'Sales open' : 'Next tickets'} ${formatDayTime(opensAt, event.venue.timezone)}`;

export const describeNextTickets = (
  event: Pick<EventDetails, 'batches' | 'salesOpenAt'>,
  opensAt: string,
  now: number,
): string => {
  if (isFirstOpening(event, opensAt)) {
    return '';
  }
  const openingBatches = [...groupByTicketType(event.batches).values()]
    .flatMap((ownBatches) => currentBatch(ownBatches, new Date(now)) ?? [])
    .filter((batch) => batch.opensAt && Date.parse(batch.opensAt) === Date.parse(opensAt));
  const count =
    openingBatches.length > 0 && openingBatches.every(({ quantity }) => quantity !== null)
      ? openingBatches.reduce((sum, { quantity }) => sum + quantity!, 0)
      : null;
  return `The next ${count === null ? 'tickets' : plural(count, 'ticket')} open then. `;
};

/** The higher of what stands on the page and what the API has said. */
export const getCurrentTotal = (
  quote: Quote | null,
  selection: Selection,
  totalMinor: number,
): number => (quote?.selection === selection ? Math.max(quote.totalMinor, totalMinor) : totalMinor);

/** What the tickets cost now, for somebody who has seen less. `seenBatchIds` are those whose price stood on their page. */
export const priceIncreaseNotice = (
  { totalMinor, currency, over }: Pick<Json<PriceChange>, 'totalMinor' | 'currency' | 'over'>,
  {
    count,
    previousTotalMinor,
    seenBatchIds,
  }: { count: number; previousTotalMinor: number; seenBatchIds: ReadonlySet<string> },
): NoticeContent => {
  const endedBatch = over.find(({ id }) => seenBatchIds.has(id));
  const text = `${plural(count, 'ticket')} ${count === 1 ? 'is' : 'are'} ${formatPrice(totalMinor, currency)} now, not ${formatPrice(previousTotalMinor, currency)}. Nothing is held yet.`;
  switch (endedBatch?.because) {
    case BATCH_OVER_REASON.SOLD_OUT:
      return { title: `${endedBatch.name} has just sold out`, text };
    case BATCH_OVER_REASON.ENDED:
      return { title: `${endedBatch.name} has just ended`, text };
    case BATCH_OVER_REASON.TOO_FEW:
      return {
        title: `${endedBatch.name} has only ${formatCount(endedBatch.left)} left for one order`,
        text: `${text} Choose ${endedBatch.left === 1 ? 'one' : `${formatCount(endedBatch.left)} or fewer`} for the old price.`,
      };
    case undefined:
      return { title: 'The price has changed', text };
  }
};

export const findEndedBatches = (
  { batches }: Pick<EventDetails, 'batches'>,
  seenBatchIds: ReadonlySet<string>,
  now: number,
): PriceChange['over'] =>
  batches
    .filter((batch) => seenBatchIds.has(batch.id) && isBatchOver(batch, new Date(now)))
    .map(({ id, name, soldOut }) => ({
      id,
      name,
      because: soldOut ? BATCH_OVER_REASON.SOLD_OUT : BATCH_OVER_REASON.ENDED,
      left: 0,
    }));

export const getShownBatchIds = (
  { batches }: Pick<EventDetails, 'batches'>,
  now: number,
): ReadonlySet<string> =>
  new Set(
    [...groupByTicketType(batches).values()].flatMap(
      (ownBatches) => currentBatch(ownBatches, new Date(now))?.id ?? [],
    ),
  );
