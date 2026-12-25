import { categoryOfType } from '@kataar/shared';
import type { Sales } from '@/common/services/sales';
import type { ListedEvent } from '@/common/types/event';
import { CURRENCY, type EventForm, kindOf, openingOf, ticketTypes } from '@/modules/shows/helpers/event-form';
import { timesToSend } from '@/modules/shows/helpers/form-times';
import type { Venue } from '@/modules/shows/services/shows-api';

const cheapestOf = (tickets: { priceMinor: number; currency: string }[]) => tickets.reduce((lowest, ticket) => (ticket.priceMinor < lowest.priceMinor ? ticket : lowest));

/** An event as Explore will show it on its card. `id` is what its poster is drawn from. Only for a form without errors. */
export function cardOfForm(form: EventForm, venue: Venue, id: string): ListedEvent {
  const { type } = { type: undefined, ...kindOf(form) };
  const { startsAt, endsAt } = timesToSend(form, venue.timezone);
  const opening = openingOf(form, venue.timezone);
  return {
    id,
    name: form.name.trim(),
    poster: form.poster,
    startsAt,
    endsAt,
    status: 'on_sale',
    category: type ? categoryOfType(type) : 'other',
    type: type ?? null,
    salesOpenAt: opening === null ? null : new Date(opening).toISOString(),
    venue,
    cheapest: cheapestOf(ticketTypes(form, venue).map(({ priceMinor }) => ({ priceMinor, currency: CURRENCY }))),
    left: 'many',
    series: null,
  };
}

/** How much is left is on the same page in numbers, so the card always has places. */
export const cardOfSales = ({ now, show, category, type, sections, place }: Sales): ListedEvent => ({
  id: show.id,
  name: show.name,
  poster: show.poster,
  startsAt: show.startsAt,
  endsAt: show.endsAt,
  status: 'on_sale',
  category,
  type,
  salesOpenAt: show.salesOpenAt && show.salesOpenAt > now ? show.salesOpenAt : null,
  venue: { ...show.venue, city: place.city },
  cheapest: cheapestOf(sections),
  left: 'many',
  series: null,
});
