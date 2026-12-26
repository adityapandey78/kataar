import { parseAbsolute } from '@internationalized/date';
import { currentBatch, EVENT_STATUS, isBatchOpen } from '@kataar/shared';
import { WEB_URL } from '@/common/constants/web-url';
import { eventDatesText } from '@/common/helpers/event-days';
import { formatFrom } from '@/common/helpers/format';
import type { EventDetails } from '@/common/types/event';
import type { Section, EventVideo } from '@/modules/event/types/helpers';

export const summarizeEvent = (event: EventDetails): string => {
  const { timezone, name, city } = event.venue;
  const [cheapest] = sortByPrice(findSectionsOnSale(event));
  const parts = [
    eventDatesText(event, timezone, event.now),
    city ? `${name}, ${city}` : name,
    event.cancelled && 'Cancelled',
    event.status === EVENT_STATUS.ON_SALE && cheapest && formatFrom(cheapest),
  ];
  return parts.filter(Boolean).join('. ');
};

const sortByPrice = (sections: Section[]) =>
  sections.toSorted((a, b) => a.priceMinor - b.priceMinor);

const findCurrentBatch = ({ batches, now }: EventDetails, { ticketTypeId }: Section) =>
  currentBatch(
    batches.filter((batch) => batch.ticketTypeId === ticketTypeId),
    new Date(now),
  );

const findSectionsOnSale = (event: EventDetails): Section[] => {
  const open = event.sections.filter((section) => {
    const batch = findCurrentBatch(event, section);
    return !batch || isBatchOpen(batch, new Date(event.now));
  });
  return open.length > 0 ? open : event.sections;
};

/**
 * What search engines read to show an event with its date and price (schema.org). Everything in it stands on the page too, or they stop trusting it,
 * and it does not say whether tickets are left: they keep it for days.
 */
export const buildStructuredData = (
  event: EventDetails,
  store: { name: string; slug: string },
): string => {
  const { timezone, name, city, address, coordinates } = event.venue;
  const url = `${WEB_URL}/${store.slug}/events/${event.id}`;
  const localTime = (iso: string | null) => toLocalTime(iso, timezone);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.name,
    description: event.description ?? undefined,
    url,
    image: event.poster ? [event.poster.sizes.at(-1)?.url, event.poster.shareUrl] : undefined,
    startDate: localTime(event.startsAt),
    endDate: localTime(event.endsAt),
    doorTime: localTime(event.doorsAt),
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
    performer: undefinedIfEmpty(
      event.performers.map(({ name: performer }) => ({
        '@type': 'PerformingGroup',
        name: performer,
      })),
    ),
    sponsor: undefinedIfEmpty(
      event.sponsors.map((sponsor) => ({
        '@type': 'Organization',
        name: sponsor.name,
        url: sponsor.link ?? undefined,
      })),
    ),
    organizer: { '@type': 'Organization', name: store.name, url: `${WEB_URL}/${store.slug}` },
    subjectOf: describeVideos(event),
    offers: event.status === EVENT_STATUS.ON_SALE ? describeOffers(event, url) : undefined,
  };
  // An organizer's words could otherwise end the script and begin one of their own
  return JSON.stringify(data).replaceAll('<', '\\u003c');
};

const toLocalTime = (iso: string | null, timezone: string) =>
  iso ? formatWithOffset(iso, timezone) : undefined;

const describeOffers = (event: EventDetails, url: string) => {
  const prices = sortByPrice(event.sections);
  const [cheapest, dearest] = [prices[0], prices.at(-1)];
  if (!cheapest || !dearest) {
    return undefined;
  }
  if (event.batches.length === 0) {
    return {
      '@type': 'AggregateOffer',
      url,
      priceCurrency: cheapest.currency,
      lowPrice: toMajorUnits(cheapest),
      highPrice: toMajorUnits(dearest),
      validFrom: toLocalTime(event.salesOpenAt, event.venue.timezone),
    };
  }
  // One for each ticket, at the price of the batch that sells now or opens next: a price from another day would be a wrong one
  const sectionByTicket = new Map(event.sections.map((section) => [section.ticketTypeId, section]));
  return [...sectionByTicket.values()].map((section) => describeBatchOffer(event, section, url));
};

const describeBatchOffer = (
  event: EventDetails,
  section: EventDetails['sections'][number],
  url: string,
) => {
  const { timezone } = event.venue;
  const batch = findCurrentBatch(event, section);
  const openings = [event.salesOpenAt, batch?.opensAt]
    .flatMap((time) => time ?? [])
    .toSorted((a, b) => Date.parse(a) - Date.parse(b));
  return {
    '@type': 'Offer',
    name: [section.ticketType, batch?.name].filter(Boolean).join(', '),
    url,
    priceCurrency: section.currency,
    price: toMajorUnits(section),
    validFrom: toLocalTime(openings.at(-1) ?? null, timezone),
    validThrough: toLocalTime(batch?.endsAt ?? null, timezone),
  };
};

const describeVideos = ({ name, video, greetings }: EventDetails) => {
  const videos = [
    ...(video ? [describeVideo(video, name)] : []),
    ...(greetings ?? []).map((greeting) =>
      describeVideo(greeting.video, `${greeting.performer} greets the guests of ${name}`),
    ),
  ];
  return undefinedIfEmpty(videos);
};

const describeVideo = (
  { id, url, stillUrl, width, height, seconds, words }: EventVideo,
  name: string,
) => ({
  '@type': 'VideoObject',
  name,
  description: words ?? name,
  thumbnailUrl: [stillUrl],
  contentUrl: url,
  uploadDate: createdAtFromId(id),
  duration: `PT${seconds}S`,
  width,
  height,
  transcript: words ?? undefined,
});

/** Our ids begin with the moment they were made (UUID version 7), and search engines leave a video out that has no date. */
const createdAtFromId = (id: string) =>
  new Date(Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16)).toISOString();
const undefinedIfEmpty = <T>(list: T[]) => (list.length > 0 ? list : undefined);

/** 2027-01-10T19:30:00+05:30: the time on the clock of the venue. */
const formatWithOffset = (iso: string, timeZone: string) =>
  parseAbsolute(iso, timeZone).toString().replace(/\[.*/, '');

/** 899.5, and never in words. */
const toMajorUnits = ({
  priceMinor,
  currency,
}: {
  priceMinor: number;
  currency: string;
}): number => {
  const digits =
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  return priceMinor / 10 ** digits;
};
