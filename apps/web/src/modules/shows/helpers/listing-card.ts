import { toBuyerPrice, EVENT_STATUS, MAX_AGE, outingLevelOf, PLACES_LEFT } from '@kataar/shared';
import { CURRENCY } from '@/common/constants/currency';
import { wallClock } from '@/common/helpers/wall-clock';
import type { ListedEvent } from '@/common/types/event';
import type { Sales, Show } from '@/common/types/services';
import { TIMES_SHAPE } from '@/modules/shows/constants/form';
import { toIso, toTimesBody } from '@/modules/shows/helpers/form-times';
import { getOpeningMoment } from '@/modules/shows/helpers/opening-form';
import { priceToMinor } from '@/modules/shows/helpers/price';
import { getSeriesDates, getSlotDay } from '@/modules/shows/helpers/series-form';
import { toTicketTypes } from '@/modules/shows/helpers/ticket-form';
import { getEventKind } from '@/modules/shows/helpers/type-form';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { EventForm } from '@/modules/shows/types/helpers';
import type { Venue } from '@/modules/shows/types/services';

/** Of the organizer's prices, as a buyer sees it: with the booking fee. */
const findCheapest = (
  tickets: { priceMinor: number; currency: string }[],
): ListedEvent['cheapest'] => {
  const { priceMinor, currency } = tickets.reduce((lowest, ticket) =>
    ticket.priceMinor < lowest.priceMinor ? ticket : lowest,
  );
  return { priceMinor: toBuyerPrice(priceMinor).priceMinor, currency };
};

/** Only for a form without errors. */
export const createCardFromForm = (form: EventForm, venue: Venue, id: string): ListedEvent => {
  const kind = getEventKind(form);
  const { startsAt, endsAt } = toTimesBody(form, venue.timezone);
  return {
    id,
    name: form.name.trim(),
    poster: form.poster,
    startsAt,
    endsAt,
    status: EVENT_STATUS.ON_SALE,
    ...kind,
    level: outingLevelOf({ ...kind, level: form.visit.level }),
    minAge: parseWholeNumber(form.minAge, MAX_AGE),
    salesOpenAt: toIso(getOpeningMoment(form, venue.timezone)),
    nextTicketsAt: null,
    venue,
    cheapest: findCheapest(
      toTicketTypes(form, venue).map(({ priceMinor, batches }) => ({
        priceMinor: batches[0] ? priceToMinor(batches[0].price)! : priceMinor,
        currency: CURRENCY,
      })),
    ),
    left: PLACES_LEFT.MANY,
    // Which one of a series it is, only a real one knows
    series:
      form.shape === TIMES_SHAPE.SERIES
        ? { id, ...countOtherDates(getSeriesDates(form).map(getSlotDay)) }
        : null,
  };
};

const countOtherDates = (days: string[]) => {
  const otherDays = new Set(days).size - 1;
  return { dates: otherDays, times: otherDays > 0 ? 0 : days.length - 1 };
};

/** How much is left is on the same page in numbers, so the card always has places. `comingDates`: all dates of its series that are still to come. */
export const createCardFromSales = (
  { now, show, category, type, level, minAge, sections, place }: Sales,
  comingDates: Pick<Show, 'startsAt'>[],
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
  cheapest: findCheapest(sections),
  left: PLACES_LEFT.MANY,
  series:
    show.seriesId !== null && comingDates.length > 1
      ? {
          id: show.seriesId,
          ...countOtherDates(
            comingDates.map(({ startsAt }) => wallClock(startsAt, show.venue.timezone).date),
          ),
        }
      : null,
});
