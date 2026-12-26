import { SECTION_KIND } from '@kataar/shared';
import { plural } from '@/common/helpers/format';
import { priceToMinor } from '@/modules/shows/helpers/price';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { EventForm, TicketRow, TicketType, VenueSection } from '@/modules/shows/types/helpers';
import type { Venue } from '@/modules/shows/types/services';

/** Seats have rows and numbers, and which of them to leave out would be a question of its own. */
export const canLimitPlaces = ({ kind }: VenueSection) => kind === SECTION_KIND.GENERAL_ADMISSION;

/** How many places are sold of a section. Null: all it has. */
export const readPlaceLimit = (
  { placeLimits }: Pick<EventForm, 'placeLimits'>,
  section: VenueSection,
): number | null => {
  const typed = placeLimits[section.id];
  if (typed === undefined || !canLimitPlaces(section)) {
    return null;
  }
  const limit = parseWholeNumber(typed, section.capacity);
  return limit === section.capacity ? null : limit;
};

export const toTicketRows = (
  form: Pick<EventForm, 'tickets' | 'placeLimits'>,
  venue: Venue,
): TicketRow[] =>
  venue.sections.map((section) => ({
    section: { ...section, capacity: readPlaceLimit(form, section) ?? section.capacity },
    maxPlaces: section.capacity,
    name: form.tickets[section.id]?.name ?? section.name,
    price: form.tickets[section.id]?.price ?? '',
  }));

/** Sections whose tickets have the same name in this form sell one ticket together. */
export const normalizeName = (name: string) => name.trim().toLowerCase();

export const toTicketTypes = (form: EventForm, venue: Venue): TicketType[] => {
  const rowsByName = Map.groupBy(toTicketRows(form, venue), ({ name }) => normalizeName(name));
  return [...rowsByName.values()].map((rows) => {
    const [first] = rows as [TicketRow];
    return {
      name: first.name.trim(),
      priceMinor: form.free ? 0 : (priceToMinor(first.price) ?? 0),
      sections: rows.map(({ section }) => section),
      batches: form.free ? [] : (form.batches[first.section.id] ?? []),
    };
  });
};

/** Takes "this price for all" back. A price typed since then stays, and so does every name. */
export const restorePrices = (
  tickets: EventForm['tickets'],
  before: EventForm['tickets'],
  priceForAll: string,
): EventForm['tickets'] =>
  Object.fromEntries(
    Object.entries(tickets).map(([id, ticket]) => [
      id,
      ticket.price === priceForAll ? { ...ticket, price: before[id]?.price ?? '' } : ticket,
    ]),
  );

export const countPlaces = (sections: { capacity: number }[]) =>
  sections.reduce((sum, { capacity }) => sum + capacity, 0);

export const calculateMaxRevenue = (types: TicketType[]) =>
  types.reduce((sum, { priceMinor, sections }) => sum + priceMinor * countPlaces(sections), 0);

/** Whoever may take more in one order may have at least as many in all. */
export const changeMaxTickets = (
  { maxPerPerson }: Pick<EventForm, 'maxPerPerson'>,
  maxTickets: number,
) => ({ maxTickets, maxPerPerson: Math.max(maxPerPerson, maxTickets) });

/** `perPerson` null: there is no limit. */
export const ticketLimitText = (inOneOrder: number, perPerson: number | null): string => {
  const limitPerPerson = perPerson === null ? ', with no limit' : ` and ${perPerson}`;
  return `Up to ${plural(inOneOrder, 'ticket')} in one order${limitPerPerson} per person.`;
};
