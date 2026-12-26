import { toBuyerPrice, EVENT_STATUS, MAX_AGE, outingLevelOf, PLACES_LEFT } from '@kataar/shared';
import { wallClock } from '@/common/helpers/wall-clock';
import type { ListedEvent } from '@/common/types/event';
import type { Sales, Show } from '@/common/types/services';
import { TIMES_SHAPE } from '@/modules/shows/constants/form';
import { eventKindOf, openingOf, ticketTypes } from '@/modules/shows/helpers/event-form';
import { timesToSend } from '@/modules/shows/helpers/form-times';
import { CURRENCY, priceToMinor } from '@/modules/shows/helpers/price';
import { datesOf, dayOf } from '@/modules/shows/helpers/series-form';
import { wholeNumber } from '@/modules/shows/helpers/whole-number';
import type { EventForm } from '@/modules/shows/types/helpers';
import type { Venue } from '@/modules/shows/types/services';

/** Of the organizer's prices, as a buyer sees it: with the booking fee. */
const cheapestOf = (
  tickets: { priceMinor: number; currency: string }[],
): ListedEvent['cheapest'] => {
  const { priceMinor, currency } = tickets.reduce((lowest, ticket) =>
    ticket.priceMinor < lowest.priceMinor ? ticket : lowest,
  );
  return { priceMinor: toBuyerPrice(priceMinor).priceMinor, currency };
};

/** An event as Explore will show it on its card. `id` is what its poster is drawn from. Only for a form without errors. */
export const cardOfForm = (form: EventForm, venue: Venue, id: string): ListedEvent => {
  const kind = eventKindOf(form);
  const { startsAt, endsAt } = timesToSend(form, venue.timezone);
  const opening = openingOf(form, venue.timezone);
  return {
    id,
    name: form.name.trim(),
    poster: form.poster,
    startsAt,
    endsAt,
    status: EVENT_STATUS.ON_SALE,
    ...kind,
    level: outingLevelOf({ ...kind, level: form.visit.level }),
    minAge: wholeNumber(form.minAge, MAX_AGE),
    salesOpenAt: opening === null ? null : new Date(opening).toISOString(),
    nextTicketsAt: null,
    venue,
    cheapest: cheapestOf(
      ticketTypes(form, venue).map(({ priceMinor, batches }) => ({
        priceMinor: batches[0] ? priceToMinor(batches[0].price)! : priceMinor,
        currency: CURRENCY,
      })),
    ),
    left: PLACES_LEFT.MANY,
    // Which one of a series it is, only a real one knows
    series:
      form.shape === TIMES_SHAPE.SERIES ? { id, ...othersOf(datesOf(form).map(dayOf)) } : null,
  };
};

/** Besides the first: how many days, or how many times on the only day. */
const othersOf = (all: string[]) => {
  const days = new Set(all).size - 1;
  return { dates: days, times: days > 0 ? 0 : all.length - 1 };
};

/** How much is left is on the same page in numbers, so the card always has places. `coming`: all dates of its series that are still to come. */
export const cardOfSales = (
  { now, show, category, type, level, minAge, sections, place }: Sales,
  coming: Pick<Show, 'startsAt'>[],
): ListedEvent => ({
  id: show.id,
  name: show.name,
  poster: show.poster,
  startsAt: show.startsAt,
  endsAt: show.endsAt,
  status: EVENT_STATUS.ON_SALE,
  category,
  type,
  level: outingLevelOf({ category, type, level }),
  minAge,
  salesOpenAt: show.salesOpenAt && show.salesOpenAt > now ? show.salesOpenAt : null,
  nextTicketsAt: null,
  venue: { ...show.venue, city: place.city },
  cheapest: cheapestOf(sections),
  left: PLACES_LEFT.MANY,
  series:
    show.seriesId !== null && coming.length > 1
      ? {
          id: show.seriesId,
          ...othersOf(coming.map(({ startsAt }) => wallClock(startsAt, show.venue.timezone).date)),
        }
      : null,
});
