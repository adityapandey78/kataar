import { parseAbsolute } from '@internationalized/date';
import { currentBatch, EVENT_STATUS, isBatchOpen } from '@kataar/shared';
import { WEB_URL } from '@/common/constants/web-url';
import { eventDays } from '@/common/helpers/event-days';
import { formatFrom } from '@/common/helpers/format';
import type { EventDetails } from '@/common/types/event';
import type { Section, Shown } from '@/modules/event/types/helpers';

/** Under the name, where somebody sends the link to a friend: when, where and from what price. */
export const eventInOneLine = (event: EventDetails): string => {
  const { timezone, name, city } = event.venue;
  const [cheapest] = byPrice(sellsNow(event));
  const parts = [
    eventDays(event, timezone, event.now),
    city ? `${name}, ${city}` : name,
    event.cancelled && 'Cancelled',
    event.status === EVENT_STATUS.ON_SALE && cheapest && formatFrom(cheapest),
  ];
  return parts.filter(Boolean).join('. ');
};

const byPrice = (sections: Section[]) => sections.toSorted((a, b) => a.priceMinor - b.priceMinor);

const batchOf = ({ batches, now }: EventDetails, { ticketTypeId }: Section) =>
  currentBatch(
    batches.filter((batch) => batch.ticketTypeId === ticketTypeId),
    new Date(now),
  );

/** What somebody can buy at this moment, or everything while that is nothing. */
const sellsNow = (event: EventDetails): Section[] => {
  const open = event.sections.filter((section) => {
    const batch = batchOf(event, section);
    return !batch || isBatchOpen(batch, new Date(event.now));
  });
  return open.length > 0 ? open : event.sections;
};

/**
 * What search engines read to show an event with its date and price (schema.org). Everything in it stands on the page too, or they stop trusting it,
 * and it does not say whether tickets are left: they keep it for days.
 */
export const eventData = (event: EventDetails, store: { name: string; slug: string }): string => {
  const { timezone, name, city, address, coordinates } = event.venue;
  const url = `${WEB_URL}/${store.slug}/events/${event.id}`;
  const at = (iso: string | null) => (iso ? withOffset(iso, timezone) : undefined);

  const offers = () => {
    const prices = byPrice(event.sections);
    const [cheapest, dearest] = [prices[0], prices.at(-1)];
    if (!cheapest || !dearest) {
      return undefined;
    }
    if (event.batches.length === 0) {
      return {
        '@type': 'AggregateOffer',
        url,
        priceCurrency: cheapest.currency,
        lowPrice: inUnits(cheapest),
        highPrice: inUnits(dearest),
        validFrom: at(event.salesOpenAt),
      };
    }
    // One for each ticket, at the price of the batch that sells now or opens next: a price from another day would be a wrong one
    return [
      ...new Map(event.sections.map((section) => [section.ticketTypeId, section])).values(),
    ].map((section) => {
      const batch = batchOf(event, section);
      const opens = [event.salesOpenAt, batch?.opensAt]
        .flatMap((time) => time ?? [])
        .toSorted((a, b) => Date.parse(a) - Date.parse(b));
      return {
        '@type': 'Offer',
        name: [section.ticketType, batch?.name].filter(Boolean).join(', '),
        url,
        priceCurrency: section.currency,
        price: inUnits(section),
        validFrom: at(opens.at(-1) ?? null),
        validThrough: at(batch?.endsAt ?? null),
      };
    });
  };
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
    location: {
      '@type': 'Place',
      name,
      geo: coordinates ? { '@type': 'GeoCoordinates', ...coordinates } : undefined,
      address: {
        '@type': 'PostalAddress',
        streetAddress: address ?? undefined,
        addressLocality: city ?? undefined,
        addressCountry: 'IN',
      },
    },
    // We are not told whether a name is one person or a band, and a group may have one member
    performer: orNothing(
      event.performers.map((one) => ({ '@type': 'PerformingGroup', name: one.name })),
    ),
    sponsor: orNothing(
      event.sponsors.map((one) => ({
        '@type': 'Organization',
        name: one.name,
        url: one.link ?? undefined,
      })),
    ),
    organizer: { '@type': 'Organization', name: store.name, url: `${WEB_URL}/${store.slug}` },
    subjectOf: videosOf(event),
    offers: event.status === EVENT_STATUS.ON_SALE ? offers() : undefined,
  };
  // An organizer's words could otherwise end the script and begin one of their own
  return JSON.stringify(data).replaceAll('<', '\\u003c');
};

/** What can be played on the page. */
const videosOf = ({ name, video, greetings }: EventDetails) => {
  const all = [
    ...(video ? [aboutVideo(video, name)] : []),
    ...(greetings ?? []).map((greeting) =>
      aboutVideo(greeting.video, `${greeting.performer} greets the guests of ${name}`),
    ),
  ];
  return orNothing(all);
};

const aboutVideo = ({ id, url, stillUrl, width, height, seconds, words }: Shown, name: string) => ({
  '@type': 'VideoObject',
  name,
  description: words ?? name,
  thumbnailUrl: [stillUrl],
  contentUrl: url,
  uploadDate: madeAt(id),
  duration: `PT${seconds}S`,
  width,
  height,
  transcript: words ?? undefined,
});

/** Our ids begin with the moment they were made (UUID version 7), and search engines leave a video out that has no date. */
const madeAt = (id: string) =>
  new Date(Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16)).toISOString();
const orNothing = <T>(list: T[]) => (list.length > 0 ? list : undefined);

/** 2027-01-10T19:30:00+05:30: the time on the clock of the venue. */
const withOffset = (iso: string, timeZone: string) =>
  parseAbsolute(iso, timeZone).toString().replace(/\[.*/, '');

/** 899.5, and never in words. */
const inUnits = ({ priceMinor, currency }: { priceMinor: number; currency: string }): number => {
  const digits =
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  return priceMinor / 10 ** digits;
};
