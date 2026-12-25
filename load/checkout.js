// Checkout throughput: steps the rate of complete checkouts up and records each call's latency at each step.
// One checkout is what a real buyer costs Kataar: hold 2 general admission places, open the payment (Kataar calls the
// provider), the buyer pays at the provider, and the provider's signed webhook settles it (booking + ledger entry).
// The provider is the local fake (`node apps/api/test/fakes/payment-providers.ts`), so this measures Kataar, not Razorpay.
// The highest step with every call's p99 under 100 ms (Razorpay's stated latency, PLAN.md section 2.1) is the result.
// API_URLS=url1,url2 spreads buyers over several API processes, each virtual user sticking to one.
import { check } from 'k6';
import http from 'k6/http';
import { API, authHeaders, createOrganizer, eventOnSale } from './lib/organizer.js';

const RATES = (__ENV.RATES || '100,250,500,750,1000').split(',').map(Number);
const STEP_SECONDS = Number(__ENV.STEP_SECONDS || 20);
const APIS = (__ENV.API_URLS || API).split(',');
const FAKE = __ENV.FAKE_PROVIDER_URL || 'http://host.docker.internal:4600';
const CALLS = ['hold', 'checkout', 'webhook'];

const scenarios = {};
const thresholds = {};
RATES.forEach((rate, index) => {
  const name = `checkouts_${rate}_per_s`;
  scenarios[name] = {
    executor: 'constant-arrival-rate',
    rate,
    timeUnit: '1s',
    duration: `${STEP_SECONDS}s`,
    startTime: `${index * (STEP_SECONDS + 5)}s`,
    preAllocatedVUs: Math.ceil(rate / 4),
    maxVUs: Math.max(200, rate * 2),
  };
  for (const call of CALLS) {
    thresholds[`http_req_duration{name:${call},scenario:${name}}`] = ['p(99)<100'];
  }
  thresholds[`http_req_failed{scenario:${name}}`] = ['rate==0'];
  thresholds[`dropped_iterations{scenario:${name}}`] = ['count==0'];
  thresholds[`checks{scenario:${name}}`] = ['rate==1'];
});

export const options = {
  setupTimeout: '120s',
  scenarios,
  thresholds,
  summaryTrendStats: ['avg', 'p(50)', 'p(95)', 'p(99)', 'max'],
};

export const setup = () => {
  const apiKey = createOrganizer();
  // One general admission floor big enough for every step: places never run out mid-test.
  const capacity = 2 * RATES.reduce((sum, rate) => sum + rate * STEP_SECONDS, 0) + 10_000;
  const { eventId, sectionIds } = eventOnSale(apiKey, {
    name: 'Checkout Arena',
    timezone: 'Asia/Kolkata',
    sections: [{ name: 'Floor', kind: 'general_admission', capacity }],
  });
  return { apiKey, eventId, sectionId: sectionIds[0] };
};

export default (data) => {
  const api = APIS[__VU % APIS.length];
  const auth = authHeaders(data.apiKey);

  const hold = http.post(
    `${api}/v1/events/${data.eventId}/holds`,
    JSON.stringify({ generalAdmission: [{ sectionId: data.sectionId, quantity: 2 }] }),
    {
      ...auth,
      tags: { name: 'hold' },
    },
  );
  if (!check(hold, { 'hold placed': (res) => res.status === 201 })) {
    return;
  }

  const checkout = http.post(
    `${api}/v1/holds/${hold.json('id')}/checkout`,
    JSON.stringify({ provider: 'razorpay' }),
    {
      ...auth,
      tags: { name: 'checkout' },
    },
  );
  if (!check(checkout, { 'payment opened': (res) => res.status === 201 })) {
    return;
  }

  // The buyer pays on Razorpay's page; the fake answers with the webhook Razorpay would send.
  const delivery = http
    .post(`${FAKE}/test/razorpay/orders/${checkout.json('clientParams.orderId')}/pay`, null, {
      tags: { name: 'buyer_pays' },
    })
    .json();
  const webhook = http.post(`${api}/v1/webhooks/razorpay`, delivery.body, {
    headers: delivery.headers,
    tags: { name: 'webhook' },
  });
  check(webhook, { 'webhook settled': (res) => res.status === 200 });
};
