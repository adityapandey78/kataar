import { MAX_TICKET_NAME, MAX_TICKET_TYPES } from '@kataar/shared';
import { formatCount } from '@/common/helpers/format';
import { validateBatches } from '@/modules/shows/helpers/batch-errors';
import { getStartMoment, getSalesEndMoment } from '@/modules/shows/helpers/form-times';
import { getOpeningMoment, validateOpening } from '@/modules/shows/helpers/opening-form';
import { PRICE_RULE, priceToMinor } from '@/modules/shows/helpers/price';
import {
  canLimitPlaces,
  countPlaces,
  normalizeName,
  toTicketRows,
  toTicketTypes,
} from '@/modules/shows/helpers/ticket-form';
import { validateSalesEnd } from '@/modules/shows/helpers/time-errors';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { Errors, EventForm, TicketType, VenueSection } from '@/modules/shows/types/helpers';
import type { Venue } from '@/modules/shows/types/services';

export const validateTickets = (form: EventForm, venue: Venue, now: number): Errors => {
  const { timezone } = venue;
  const opening = getOpeningMoment(form, timezone);
  const types = toTicketTypes(form, venue);
  const errors = {
    ...validateOpening(form, getStartMoment(form, timezone), timezone, now),
    ...validateSalesEnd(form, timezone, opening, now),
    ...validateTicketRows(form, venue),
  };
  for (const type of types) {
    for (const [field, text] of Object.entries(validateTicketBatches(form, type, timezone, now))) {
      errors[field] ??= text;
    }
  }
  if (types.length > MAX_TICKET_TYPES) {
    errors.tickets = `Use at most ${MAX_TICKET_TYPES} different tickets. Give sections with one price the same ticket name.`;
  }
  return errors;
};

const validateTicketRows = (form: EventForm, venue: Venue): Errors => {
  const errors: Errors = {};
  const priceByName = new Map<string, number>();
  for (const { section, maxPlaces, name, price } of toTicketRows(form, venue)) {
    const placeLimit = canLimitPlaces(section) && form.placeLimits[section.id]?.trim();
    if (placeLimit && parseWholeNumber(placeLimit, maxPlaces) === null) {
      errors[`places:${section.id}`] = `Type a number from 1 to ${formatCount(maxPlaces)}.`;
    }
    const normalizedName = normalizeName(name);
    if (!normalizedName || name.trim().length > MAX_TICKET_NAME) {
      errors[`ticket:${section.id}`] = 'Name this ticket.';
    }
    if (form.free) {
      continue;
    }

    const priceMinor = priceToMinor(price);
    const otherPrice = normalizedName ? priceByName.get(normalizedName) : undefined;
    if (!price.trim()) {
      errors[`price:${section.id}`] = 'Type a price, or 0 for free.';
    } else if (priceMinor === null) {
      errors[`price:${section.id}`] = PRICE_RULE;
    } else if (otherPrice !== undefined && otherPrice !== priceMinor) {
      errors[`price:${section.id}`] =
        `"${name.trim()}" has two prices. Give them different names, or the same price.`;
    } else {
      priceByName.set(normalizedName, priceMinor);
    }
  }
  return errors;
};

const validateTicketBatches = (
  form: EventForm,
  { batches, sections }: TicketType,
  timezone: string,
  now: number,
): Errors => {
  const [{ id }] = sections as [VenueSection];
  const errors = validateBatches(batches, {
    lastPriceMinor: priceToMinor(form.tickets[id]?.price ?? ''),
    places: countPlaces(sections),
    timezone,
    salesOpen: getOpeningMoment(form, timezone),
    salesEnd: getSalesEndMoment(form, timezone) ?? getStartMoment(form, timezone),
    now,
  });
  // The last batch has no field for its price: it is the price of the ticket
  const lastPriceField = `${batches.at(-1)?.key}.price`;
  return Object.fromEntries(
    Object.entries(errors).map(([field, text]) => [
      field === lastPriceField ? `price:${id}` : `batch:${id}:${field}`,
      text,
    ]),
  );
};
