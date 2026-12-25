import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

const lastRequestOf = async (id: string) =>
  (
    await ownerQuery<{ last_request: Date | null }>(
      'select last_request from apikey where id = $1',
      [id],
    )
  )[0]?.last_request;

describe('API key verification', () => {
  let testApp: TestApp;
  let organizer: Organizer;

  beforeAll(async () => {
    testApp = await createTestApp();
    organizer = await createOrganizer(testApp, 'keys');
  });

  afterAll(() => testApp.app.close());

  const newKey = async (): Promise<{ id: string; key: string }> => {
    return (
      await organizer.owner.request('POST', '/v1/api-keys', { body: { name: 'verify' } })
    ).json();
  };

  const callWith = (key: string) =>
    testApp.http.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${key}` },
    });

  it('does not write to the key row on every request (one busy key must not serialize all its traffic)', async () => {
    const { id, key } = await newKey();
    expect((await callWith(key)).statusCode).toBe(200);
    const afterFirst = await lastRequestOf(id);

    for (let i = 0; i < 5; i++) {
      expect((await callWith(key)).statusCode).toBe(200);
    }

    expect(afterFirst).toBeInstanceOf(Date);
    expect(await lastRequestOf(id)).toEqual(afterFirst);
  });

  it.each([
    ['an expired key', "update apikey set expires_at = now() - interval '1 minute' where id = $1"],
    ['a disabled key', 'update apikey set enabled = false where id = $1'],
  ])('rejects %s', async (_case, statement) => {
    const { id, key } = await newKey();
    await ownerQuery(statement, [id]);

    expect((await callWith(key)).statusCode).toBe(401);
  });
});
