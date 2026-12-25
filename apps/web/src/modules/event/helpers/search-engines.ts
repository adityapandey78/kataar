import { parseAbsolute } from '@internationalized/date';
import type { EventDetails, Json } from '@kataar/shared';
import { WEB_URL } from '@/common/constants/web-url';
import { eventDays } from '@/common/helpers/event-days';
import { formatFrom } from '@/common/helpers/format';

type Details = Json<EventDetails>;

/** Under the name, where somebody sends the link to a friend: when, where and from what price. */
export function eventInOneLine(event: Details): string {
  const { timezone, name, city } = event.venue;
  const [cheapest] = byPrice(event);
  const parts = [eventDays(event, timezone, event.now), city ? `${name}, ${city}` : name, event.cancelled && 'Cancelled', event.status === 'on_sale' && cheapest && formatFrom(cheapest)];
  return parts.filter(Boolean).join('. ');
}

const byPrice = ({ sections }: Details) => sections.toSorted((a, b) => a.priceMinor - b.priceMinor);

/**
 * What search engines read to show an event with its date and price (schema.org). Everything in it stands on the page too, or they stop trusting it,
 * and it does not say whether tickets are left: they keep it for days.
 */
export function eventData(event: Details, store: { name: string; slug: string }): string {
  const { timezone, name, city, address, coordinates } = event.venue;
  const url = `${WEB_URL}/${store.slug}/events/${event.id}`;
  const prices = byPrice(event);
  const [cheapest, dearest] = [prices[0], prices.at(-1)];
  const at = (iso: string | null) => (iso ? withOffset(iso, timezone) : undefined);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.name,
    description: event.description ?? undefined,
    url,
    image: event.poster ? [event.poster.sizes.at(-1)?.url, event.poster.shareUrl] : undefined,
    startDate: at(event.startsAt),
    endDate: at(event.endsAt),
    doorTime: at(event.doorsAt),
    eventStatus: `https://schema.org/${event.cancelled ? 'EventCancelled' : 'EventScheduled'}`,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    inLanguage: event.languages.length > 0 ? event.languages : undefined,
    typicalAgeRange: event.minAge === null ? undefined : `${event.minAge}-`,
    location: { '@type': 'Place', name, geo: coordinates ? { '@type': 'GeoCoordinates', ...coordinates } : undefined, address: { '@type': 'PostalAddress', streetAddress: address ?? undefined, addressLocality: city ?? undefined, addressCountry: 'IN' } },
    // We are not told whether a name is one person or a band, and a group may have one member
    performer: orNothing(event.performers.map((one) => ({ '@type': 'PerformingGroup', name: one.name }))),
    sponsor: orNothing(event.sponsors.map((one) => ({ '@type': 'Organization', name: one.name, url: one.link ?? undefined }))),
    organizer: { '@type': 'Organization', name: store.name, url: `${WEB_URL}/${store.slug}` },
    offers:
      event.status === 'on_sale' && cheapest && dearest
        ? { '@type': 'AggregateOffer', url, priceCurrency: cheapest.currency, lowPrice: inUnits(cheapest), highPrice: inUnits(dearest), validFrom: at(event.salesOpenAt) }
        : undefined,
  };
  // An organizer's words could otherwise end the script and begin one of their own
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}

const orNothing = <T>(list: T[]) => (list.length > 0 ? list : undefined);

/** 2027-01-10T19:30:00+05:30: the time on the clock of the venue. */
const withOffset = (iso: string, timeZone: string) => parseAbsolute(iso, timeZone).toString().replace(/\[.*/, '');

/** 899.5, and never in words. */
function inUnits({ priceMinor, currency }: { priceMinor: number; currency: string }): number {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return priceMinor / 10 ** digits;
}
