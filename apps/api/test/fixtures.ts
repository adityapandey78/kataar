import type { Organizer } from '@test/support.js';

/** A small theatre: 2 reserved rows of 5 seats (Stalls) plus a 300-person standing floor. */
export const smallTheatre = {
  name: 'Rang Bhavan',
  timezone: 'Asia/Kolkata',
  sections: [
    {
      name: 'Stalls',
      kind: 'reserved',
      rows: [
        { label: 'A', seats: 5 },
        { label: 'B', seats: 5 },
      ],
    },
    { name: 'Floor', kind: 'general_admission', capacity: 300 },
  ],
};

/** The same theatre with a venue map. */
export const placedTheatre = {
  ...smallTheatre,
  stage: { label: 'Stage', shape: 'rectangle', x: 0, y: -14, width: 16, depth: 5 },
  sections: [
    { ...smallTheatre.sections[0], placement: { x: 0, y: 2, rotation: 0, curveRadius: 20 } },
    { ...smallTheatre.sections[1], placement: { x: 0, y: -10, rotation: 0, width: 16, depth: 9 } },
  ],
};

/** A standing-only club, for general admission tests. */
export const standingClub = (capacity: number) => ({
  name: 'Basement Club',
  timezone: 'Asia/Kolkata',
  sections: [{ name: 'Floor', kind: 'general_admission', capacity }],
});

export interface VenueResponse {
  id: string;
  capacity: number;
  sections: { id: string; name: string; kind: string; capacity: number }[];
}

export interface EventResponse {
  id: string;
  status: string;
  ticketTypes: { id: string; name: string; priceMinor: number; sectionIds: string[] }[];
}

export const eventFor = (venue: VenueResponse, overrides: Record<string, unknown> = {}) => {
  const [stalls, floor] = venue.sections;
  return {
    venueId: venue.id,
    name: 'Opening Night',
    startsAt: '2030-01-15T14:30:00.000Z',
    ticketTypes: [
      { name: 'Stalls', priceMinor: 250_000, currency: 'INR', sectionIds: [stalls?.id] },
      { name: 'Floor', priceMinor: 99_900, currency: 'INR', sectionIds: [floor?.id] },
    ],
    ...overrides,
  };
};

export interface PublishedEvent {
  venue: VenueResponse;
  event: EventResponse;
}

/** Creates a venue and an event priced from `eventFor`, and puts it on sale. `floorBatches` sell before the price of the floor counts. */
export const publishedEvent = async (
  api: Organizer['api'],
  venueBody: object = smallTheatre,
  eventOverrides: Record<string, unknown> = {},
  floorPriceMinor = 99_900,
  floorBatches: object[] = [],
): Promise<PublishedEvent> => {
  const venue = await api('POST', '/v1/venues', venueBody);
  if (venue.statusCode !== 201) {
    throw new Error(`Venue failed: ${venue.body}`);
  }
  const venueJson = venue.json<VenueResponse>();
  const ticketTypes = venueJson.sections.map((section) => ({
    name: section.name,
    priceMinor: section.kind === 'reserved' ? 250_000 : floorPriceMinor,
    currency: 'INR',
    sectionIds: [section.id],
    ...(section.kind !== 'reserved' &&
      floorBatches.length > 0 && {
        batches: [...floorBatches, { name: 'Regular', priceMinor: floorPriceMinor }],
      }),
  }));
  const event = await api('POST', '/v1/events', {
    ...eventFor(venueJson),
    ticketTypes,
    ...eventOverrides,
  });
  if (event.statusCode !== 201) {
    throw new Error(`Event failed: ${event.body}`);
  }
  const eventJson = event.json<EventResponse>();
  const published = await api('POST', `/v1/events/${eventJson.id}/publish`);
  if (published.statusCode !== 200) {
    throw new Error(`Publish failed: ${published.body}`);
  }
  return { venue: venueJson, event: published.json<EventResponse>() };
};
