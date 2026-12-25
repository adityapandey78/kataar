// Shared k6 setup: signs up a fresh organizer through the real API (the emailed code is read from Mailpit),
// creates an organization and an API key, builds the venue and puts an event on sale.
import { fail, sleep } from 'k6';
import http from 'k6/http';

export const API = __ENV.API_URL || 'http://host.docker.internal:4100';
const MAILPIT = __ENV.MAILPIT_URL || 'http://host.docker.internal:8030';
const WEB_ORIGIN = __ENV.WEB_URL || 'http://localhost:3100';

const expectStatus = (res, status, step) => {
  if (res.status !== status) {
    fail(`${step} answered ${res.status}: ${res.body}`);
  }
  return res;
};

/** Headers for calls with a JSON body. Body-less calls (publish, confirm, release) must not claim a JSON body. */
export const authHeaders = (apiKey) => {
  return { headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' } };
};

export const authOnly = (apiKey) => {
  return { headers: { authorization: `Bearer ${apiKey}` } };
};

/** The API answers before the mail is sent, so this looks a few times. */
const mailedCode = (email) => {
  for (let attempt = 0; attempt < 20; attempt++) {
    const search = expectStatus(
      http.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`),
      200,
      'mail search',
    );
    const id = search.json('messages.0.ID');
    if (id) {
      return expectStatus(http.get(`${MAILPIT}/api/v1/message/${id}`), 200, 'mail read')
        .json('Text')
        .match(/\b\d{8}\b/)[0];
    }
    sleep(0.25);
  }
  return fail('No sign-in code arrived');
};

/** Returns an API key for a brand-new organization. */
export const createOrganizer = () => {
  const email = `load-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  const browser = { headers: { 'content-type': 'application/json', origin: WEB_ORIGIN } };

  const auth = (path, body) => http.post(`${API}/v1/auth/${path}`, JSON.stringify(body), browser);
  expectStatus(
    auth('email-otp/send-verification-otp', { email, type: 'sign-in' }),
    200,
    'sign-in code',
  );
  expectStatus(auth('sign-in/email-otp', { email, otp: mailedCode(email) }), 200, 'sign-in');

  const org = http.post(
    `${API}/v1/auth/organization/create`,
    JSON.stringify({ name: 'Load Test Org', slug: `load-${Date.now()}` }),
    browser,
  );
  expectStatus(org, 200, 'organization');
  const key = http.post(`${API}/v1/api-keys`, JSON.stringify({ name: 'k6' }), browser);
  return expectStatus(key, 201, 'api key').json('key');
};

const PRICE_MINOR = 250000;
export const EARLY_PRICE_MINOR = PRICE_MINOR / 2;

/** Every section has a price of its own. With `batch` all have one, and so many tickets are cheaper. */
const pricesOf = (sections, batch) => {
  const type = { priceMinor: PRICE_MINOR, currency: 'INR' };
  if (batch === 0) {
    return sections.map((section) => ({ ...type, name: section.name, sectionIds: [section.id] }));
  }
  const batches = [
    { name: 'Early bird', priceMinor: EARLY_PRICE_MINOR, quantity: batch },
    { name: 'Regular', priceMinor: PRICE_MINOR },
  ];
  return [{ ...type, name: 'Stadium', sectionIds: sections.map(({ id }) => id), batches }];
};

/** Creates the venue and a priced event, publishes it, and returns the event id, its section ids and every reserved seat id. */
export const eventOnSale = (apiKey, venue, { batch = 0 } = {}) => {
  const auth = authHeaders(apiKey);
  const createdVenue = expectStatus(
    http.post(`${API}/v1/venues`, JSON.stringify(venue), auth),
    201,
    'venue',
  ).json();
  const event = expectStatus(
    http.post(
      `${API}/v1/events`,
      JSON.stringify({
        venueId: createdVenue.id,
        name: 'Load test on-sale',
        startsAt: '2030-01-15T14:30:00.000Z',
        ticketTypes: pricesOf(createdVenue.sections, batch),
      }),
      auth,
    ),
    201,
    'event',
  ).json();
  expectStatus(
    http.post(`${API}/v1/events/${event.id}/publish`, null, authOnly(apiKey)),
    200,
    'publish',
  );

  const seatIds = createdVenue.sections
    .filter((section) => section.kind === 'reserved')
    .flatMap((section) =>
      expectStatus(
        http.get(`${API}/v1/events/${event.id}/seats?sectionId=${section.id}`, auth),
        200,
        'seats',
      )
        .json('seats')
        .map((seat) => seat.seatId),
    );
  return {
    eventId: event.id,
    sectionIds: createdVenue.sections.map((section) => section.id),
    seatIds,
  };
};

/** A reserved-seating venue: `sections` blocks of `rows` rows with `seatsPerRow` seats. */
export const seatedVenue = (name, sections, rows, seatsPerRow) => {
  const rowLabels = Array.from({ length: rows }, (_, i) => `R${i + 1}`);
  return {
    name,
    timezone: 'Asia/Kolkata',
    sections: Array.from({ length: sections }, (_, s) => ({
      name: `Block ${s + 1}`,
      kind: 'reserved',
      rows: rowLabels.map((label) => ({ label, seats: seatsPerRow })),
    })),
  };
};
