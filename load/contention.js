// Contention: 20,000 buyers (1,000 at a time) each grab one random seat of a 500-seat arena and confirm it.
// Pass = exactly 500 bookings, every seat sold once, and the API never answers anything but 201/200/409.
// Latency here is mostly queueing (a closed loop of 1,000 buyers); throughput.js measures latency properly.
import { check, sleep } from 'k6';
import http from 'k6/http';
import { Counter } from 'k6/metrics';
import { API, authHeaders, authOnly, createOrganizer, eventOnSale, seatedVenue } from './lib/organizer.js';

const bookingsConfirmed = new Counter('bookings_confirmed');
const unexpectedAnswers = new Counter('unexpected_answers');
/** Requests that never reached the API (connection reset or timeout): a limit of the machine, recorded separately. */
const networkErrors = new Counter('network_errors');

export const options = {
  setupTimeout: '120s',
  scenarios: {
    buyers: { executor: 'shared-iterations', vus: 1000, iterations: 20000, maxDuration: '5m' },
  },
  thresholds: {
    bookings_confirmed: ['count==500'],
    unexpected_answers: ['count==0'],
  },
};

export function setup() {
  const apiKey = createOrganizer();
  return { apiKey, ...eventOnSale(apiKey, seatedVenue('Contention Arena', 1, 20, 25)) };
}

export default function (data) {
  // Buyers arrive over 5 s instead of opening 1,000 connections in the same instant.
  if (__ITER === 0) sleep(Math.random() * 5);
  const auth = authHeaders(data.apiKey);
  const seat = data.seatIds[Math.floor(Math.random() * data.seatIds.length)];
  const hold = http.post(`${API}/v1/events/${data.eventId}/holds`, JSON.stringify({ seatIds: [seat] }), {
    ...auth,
    tags: { name: 'hold' },
    responseCallback: http.expectedStatuses(201, 409),
  });
  if (hold.status === 409) return;
  if (hold.status === 0) return networkErrors.add(1);
  if (hold.status !== 201) return unexpectedAnswers.add(1);

  const confirm = http.post(`${API}/v1/holds/${hold.json('id')}/confirm`, null, { ...authOnly(data.apiKey), tags: { name: 'confirm' } });
  if (confirm.status === 200) bookingsConfirmed.add(1);
  else if (confirm.status === 0) networkErrors.add(1);
  else unexpectedAnswers.add(1);
}

export function teardown(data) {
  const availability = http.get(`${API}/v1/events/${data.eventId}/availability`, authHeaders(data.apiKey));
  check(availability, { 'no seat left unsold': (res) => res.json('sections.0.available') === 0 });
}
