// Throughput: on a 50,000-seat stadium, steps the hold rate up and records hold latency at each step.
// Each iteration holds 2 random seats, then releases them so the stadium never runs out.
// k6 copies setup data into every virtual user, so buyers pick from a random 5,000-seat sample, not all 50,000 ids.
// The highest step whose hold p99 stays under 50 ms is the single-primary baseline (PLAN.md section 2.1).
// API_URLS=url1,url2 spreads buyers over several API processes, each virtual user sticking to one like behind a load balancer.
// BATCH=500 sells everything as one ticket whose first 500 are a cheaper batch, so that every hold is counted there too.
import http from 'k6/http';
import {
  API,
  authHeaders,
  authOnly,
  createOrganizer,
  eventOnSale,
  seatedVenue,
} from './lib/organizer.js';

const RATES = (__ENV.RATES || '250,500,1000,1500,2000').split(',').map(Number);
const STEP_SECONDS = Number(__ENV.STEP_SECONDS || 20);
const APIS = (__ENV.API_URLS || API).split(',');

const scenarios = {};
const thresholds = {};
RATES.forEach((rate, index) => {
  const name = `holds_${rate}_per_s`;
  scenarios[name] = {
    executor: 'constant-arrival-rate',
    rate,
    timeUnit: '1s',
    duration: `${STEP_SECONDS}s`,
    startTime: `${index * (STEP_SECONDS + 5)}s`,
    preAllocatedVUs: Math.ceil(rate / 5),
    maxVUs: Math.max(200, rate),
  };
  thresholds[`http_req_duration{name:hold,scenario:${name}}`] = ['p(99)<50'];
  thresholds[`http_req_failed{scenario:${name}}`] = ['rate==0'];
  thresholds[`dropped_iterations{scenario:${name}}`] = ['count==0'];
});

export const options = {
  setupTimeout: '300s',
  scenarios,
  thresholds,
  summaryTrendStats: ['avg', 'p(50)', 'p(95)', 'p(99)', 'max'],
};

export const setup = () => {
  const apiKey = createOrganizer();
  const { eventId, seatIds } = eventOnSale(apiKey, seatedVenue('Throughput Stadium', 10, 50, 100), {
    batch: Number(__ENV.BATCH || 0),
  });
  const sample = seatIds.toSorted(() => Math.random() - 0.5).slice(0, 5000);
  return { apiKey, eventId, seatIds: sample };
};

export default (data) => {
  const api = APIS[__VU % APIS.length];
  const auth = authHeaders(data.apiKey);
  const pick = () => data.seatIds[Math.floor(Math.random() * data.seatIds.length)];
  const hold = http.post(
    `${api}/v1/events/${data.eventId}/holds`,
    JSON.stringify({ seatIds: [pick(), pick()] }),
    {
      ...auth,
      tags: { name: 'hold' },
      responseCallback: http.expectedStatuses(201, 409, 422),
    },
  );
  if (hold.status === 201) {
    http.del(`${api}/v1/holds/${hold.json('id')}`, null, {
      ...authOnly(data.apiKey),
      tags: { name: 'release' },
    });
  }
};
