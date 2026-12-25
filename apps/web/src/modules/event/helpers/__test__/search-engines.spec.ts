import type { EventDetails, Json } from '@kataar/shared';
import { describe, expect, it } from 'vitest';
import { eventData, eventInOneLine } from '@/modules/event/helpers/search-engines';

const section = { gateId: null, id: 's', name: 'Floor', kind: 'general_admission' as const, capacity: 100, ticketType: 'Standard', priceMinor: 90_000, bookingFeeMinor: 0, currency: 'INR' };
const event: Json<EventDetails> = {
  id: 'e1',
  seriesId: null,
  isPass: false,
  endIsGuess: false,
  level: null, included: [], notIncluded: [], bring: [], weather: null, openingHours: null, setting: null, forChildren: null,
  name: 'Raga at Dawn',
  poster: null,
  startsAt: '2027-01-10T14:00:00.000Z',
  endsAt: '2027-01-10T17:00:00.000Z',
  doorsAt: null,
  status: 'on_sale',
  stopped: false,
  cancelled: false,
  category: 'music',
  type: 'indian-classical',
  salesOpenAt: null,
  venue: { name: 'Roof Garden', city: 'Pune', timezone: 'Asia/Kolkata', address: null, coordinates: null, gates: [] },
  video: null,
  greetings: [],
  description: 'Bring a shawl.',
  minAge: null,
  languages: [],
  terms: null,
  performers: [],
  sponsors: [],
  seller: null,
  maxTicketsPerHold: 6,
  maxTicketsPerPerson: null,
  waitingRoom: false,
  hasMap: false,
  sections: [{ ...section, priceMinor: 249_950 }, section],
  now: '2026-12-25T00:00:00.000Z',
};
const dataOf = (changed: Partial<Json<EventDetails>>) => JSON.parse(eventData({ ...event, ...changed }, { name: 'Rang Bhavan', slug: 'rang' })) as Record<string, unknown>;

describe('what others are told about an event', () => {
  it('is one line for a friend', () => {
    expect(eventInOneLine(event)).toBe('Sun 10 Jan, 7:30 pm. Roof Garden, Pune. From ₹900');
    expect(eventInOneLine({ ...event, status: 'closed', venue: { ...event.venue, city: null } })).toBe('Sun 10 Jan, 7:30 pm. Roof Garden');
  });

  it('has the time of the venue, the place and the prices for a search engine', () => {
    expect(dataOf({})).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: 'Raga at Dawn',
      description: 'Bring a shawl.',
      url: 'http://localhost:3100/rang/events/e1',
      startDate: '2027-01-10T19:30:00+05:30',
      endDate: '2027-01-10T22:30:00+05:30',
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'Place', name: 'Roof Garden', address: { '@type': 'PostalAddress', addressLocality: 'Pune', addressCountry: 'IN' } },
      organizer: { '@type': 'Organization', name: 'Rang Bhavan', url: 'http://localhost:3100/rang' },
      offers: { '@type': 'AggregateOffer', url: 'http://localhost:3100/rang/events/e1', priceCurrency: 'INR', lowPrice: 900, highPrice: 2499.5 },
    });
  });

  it('says that it is cancelled, still with its date', () => {
    const off = { status: 'closed' as const, cancelled: true };
    expect(eventInOneLine({ ...event, ...off })).toBe('Sun 10 Jan, 7:30 pm. Roof Garden, Pune. Cancelled');
    expect(dataOf(off)).toMatchObject({ eventStatus: 'https://schema.org/EventCancelled', startDate: '2027-01-10T19:30:00+05:30' });
    expect(dataOf(off)).not.toHaveProperty('offers');
  });

  it('is there also while the API is one release older and knows no greetings', () => {
    expect(dataOf({ greetings: undefined })).toEqual(dataOf({}));
  });

  it('has the poster, once there is one', () => {
    const poster = { id: 'p', width: 800, height: 1000, sizes: [{ width: 320, url: 'http://m/p/320.webp' }, { width: 800, url: 'http://m/p/1280.webp' }], shareUrl: 'http://m/p/share.jpg' };
    expect(dataOf({ poster })).toMatchObject({ image: ['http://m/p/1280.webp', 'http://m/p/share.jpg'] });
  });

  it('has the videos that are on the page, each with the day it was made', () => {
    const video = { id: '01a2ab99-28f9-7b2e-99a4-0edcb94973c4', width: 1280, height: 720, seconds: 42, url: 'http://m/v/video.mp4', stillUrl: 'http://m/v/still.webp', words: 'See you there.' };
    const about = { '@type': 'VideoObject', thumbnailUrl: ['http://m/v/still.webp'], contentUrl: 'http://m/v/video.mp4', uploadDate: '2026-12-25T05:07:51.161Z', duration: 'PT42S', width: 1280, height: 720 };
    expect(dataOf({ video, greetings: [{ id: 'g', performer: 'Asha', video: { ...video, words: null } }] })).toMatchObject({
      subjectOf: [
        { ...about, name: 'Raga at Dawn', description: 'See you there.', transcript: 'See you there.' },
        { ...about, name: 'Asha greets the guests of Raga at Dawn', description: 'Asha greets the guests of Raga at Dawn' },
      ],
    });
  });

  it('has the address, the point, the language and the age, once somebody said', () => {
    const venue = { ...event.venue, address: '12 Church Street', coordinates: { latitude: 18.52, longitude: 73.85 } };
    expect(dataOf({ venue, minAge: 18, languages: ['mr', 'en'] })).toMatchObject({
      inLanguage: ['mr', 'en'],
      typicalAgeRange: '18-',
      location: { address: { streetAddress: '12 Church Street', addressLocality: 'Pune' }, geo: { '@type': 'GeoCoordinates', latitude: 18.52, longitude: 73.85 } },
    });
  });

  it('names who is on stage and who pays for it, by the names that stand on the page', () => {
    const person = (name: string) => ({ id: name, name, role: 'Sitar', picture: null });
    expect(dataOf({ performers: [person('Arjun Rao'), person('Meera')], sponsors: [{ ...person('Chai Point & Sons'), link: 'https://chai.example' }, { ...person('Radio'), link: null }] })).toMatchObject({
      performer: [{ '@type': 'PerformingGroup', name: 'Arjun Rao' }, { '@type': 'PerformingGroup', name: 'Meera' }],
      sponsor: [{ '@type': 'Organization', name: 'Chai Point & Sons', url: 'https://chai.example' }, { '@type': 'Organization', name: 'Radio' }],
    });
  });

  it('says when the doors and the sale open', () => {
    expect(dataOf({ doorsAt: '2027-01-10T13:00:00.000Z', salesOpenAt: '2027-01-02T06:30:00.000Z' })).toMatchObject({ doorTime: '2027-01-10T18:30:00+05:30', offers: { validFrom: '2027-01-02T12:00:00+05:30' } });
  });

  it('offers nothing once sales have ended', () => {
    expect(dataOf({ status: 'closed' })).not.toHaveProperty('offers');
  });

  it('cannot be ended by what an organizer wrote', () => {
    const name = '</script><script>alert(1)</script>';
    expect(eventData({ ...event, name }, { name: 'x', slug: 'x' })).not.toContain('<');
    expect(dataOf({ name })).toMatchObject({ name });
  });
});
