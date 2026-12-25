import { afterAll, beforeAll, expect, it } from 'vitest';
import { Kataar } from '@kataar/sdk';
import { publishedEvent, smallTheatre } from '@test/fixtures.js';
import { createOrganizer, createTestApp, type Organizer, type TestApp } from '@test/support.js';

let t: TestApp;
let seller: Organizer;
beforeAll(async () => {
  t = await createTestApp();
  seller = await createOrganizer(t, 'sdk');
});
afterAll(() => t.app.close());

it('sells once through the SDK, also when the first answer is lost while the sale is still running', async () => {
  const { event, venue } = await publishedEvent(seller.api, smallTheatre);
  const answers: number[] = [];
  let loseNext = false;
  const kataar = new Kataar({
    apiKey: seller.apiKey,
    baseUrl: 'https://api.test',
    maxRetries: 5,
    fetch: async (url, init) => {
      const { pathname, search } = new URL(String(url));
      const answer = t.http.inject({
        method: init!.method as 'GET',
        url: pathname + search,
        headers: init!.headers as Record<string, string>,
        payload: (init!.body as string | null) ?? undefined,
      });
      if (loseNext) {
        loseNext = false;
        void answer.then(() => undefined);
        throw new TypeError('connection reset');
      }
      const { statusCode, headers, body } = await answer;
      answers.push(statusCode);
      return new Response(statusCode === 204 ? null : body, {
        status: statusCode,
        headers: { 'content-type': String(headers['content-type']) },
      });
    },
  });

  const { id } = await kataar.holds.place(event.id, {
    generalAdmission: [{ sectionId: venue.sections[1]!.id, quantity: 2 }],
  });
  loseNext = true;
  const booking = await kataar.holds.confirm(id);
  expect(booking).toMatchObject({ holdId: id, eventId: event.id });
  expect(answers.at(-1)).toBe(200);
  expect((await kataar.orders.list({ eventId: event.id })).orders).toMatchObject([
    { id, tickets: 2, status: 'sold' },
  ]);
  await expect(kataar.holds.place(event.id, { seatIds: [] })).rejects.toMatchObject({
    name: 'KataarError',
    status: expect.any(Number),
    code: expect.any(String),
  });
});
