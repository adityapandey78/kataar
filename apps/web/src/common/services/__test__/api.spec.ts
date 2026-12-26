import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, isRefusal, messageOf, NetworkError } from '@/common/services/api';

const respondWith = (answer: (request: Request) => Response | Promise<Response>) => {
  const respond = vi.fn<(request: Request) => Promise<Response>>(async (request) =>
    answer(request),
  );
  vi.stubGlobal('fetch', respond);
  return () => respond.mock.calls[0]![0];
};
const answering = (status: number, body: object) =>
  respondWith(() => Response.json(body, { status }));
const failureOf = (call: Promise<unknown>) => call.catch((error: unknown) => error);

const logged = vi.spyOn(console, 'error');
beforeEach(() => void logged.mockReset().mockImplementation(() => {}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('api', () => {
  it('sends the session along, and no header that Safari or Firefox would first ask the API about', async () => {
    const sent = answering(200, { id: 'v1' });
    expect(await api.get('/v1/venues/v1')).toEqual({ id: 'v1' });
    const { method, url, credentials, headers } = sent();
    expect({ method, url, credentials }).toEqual({
      method: 'GET',
      url: 'http://localhost:4100/v1/venues/v1',
      credentials: 'include',
    });
    expect([...headers.keys()]).toEqual(['accept']);
  });

  it('sends a change as JSON, also one that has nothing to say', async () => {
    for (const [body, expected] of [
      [undefined, {}],
      [{ name: 'Rang Bhavan' }, { name: 'Rang Bhavan' }],
    ] as const) {
      const sent = answering(200, {});
      await api.post('/v1/venues', body);
      expect(sent().headers.get('content-type')).toBe('application/json');
      expect(await sent().json()).toEqual(expected);
    }
  });

  it('answers null when there is nothing to read', async () => {
    respondWith(() => new Response(null, { status: 204 }));
    expect(await api.delete('/v1/venues/v1')).toBeNull();
    respondWith(() => new Response('<html>'));
    expect(await api.get('/v1/venues')).toBeNull();
  });

  it('gives up a question that hangs, but never a change, which may have happened', async () => {
    vi.useFakeTimers();
    // As the browser's own: it answers nothing until it is told to stop
    respondWith(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason as Error));
        }),
    );
    const settled = vi.fn<(failure: unknown) => void>();
    const question = failureOf(api.get('/v1/somewhere')).then(settled);
    void failureOf(api.post('/v1/store/s/holds')).then(settled);
    await vi.advanceTimersByTimeAsync(19_000);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    await question;
    expect(settled).toHaveBeenCalledExactlyOnceWith(expect.any(NetworkError));
    await vi.advanceTimersByTimeAsync(600_000);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('says plainly that something broke on our side, and passes on what the API explains', async () => {
    answering(500, { statusCode: 500, message: 'Internal server error' });
    expect(messageOf(await failureOf(api.get('/v1/x')))).toBe(
      'Something went wrong on our side. Wait a moment, then try again.',
    );

    answering(503, {
      statusCode: 503,
      code: 'busy.too_many',
      message: 'Kataar is very busy right now.',
    });
    expect(messageOf(await failureOf(api.get('/v1/x')))).toBe('Kataar is very busy right now.');
  });

  it('reads why a file was refused', async () => {
    answering(403, { code: 'auth.forbidden', message: 'Your role may not see this.' });
    expect(await failureOf(api.get('/v1/list.csv', { responseType: 'blob' }))).toMatchObject({
      status: 403,
      code: 'auth.forbidden',
      message: 'Your role may not see this.',
    });
  });

  it('never says that a change was not made when nobody knows', async () => {
    respondWith(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(messageOf(await failureOf(api.get('/v1/x')))).toBe(
      'We could not reach Kataar. Check your connection and try again.',
    );
    const lost = await failureOf(api.put('/v1/x'));
    expect(lost).toBeInstanceOf(NetworkError);
    expect(messageOf(lost)).toMatch(/we cannot tell whether this was saved/);

    answering(500, { statusCode: 500, message: 'Internal server error' });
    expect(messageOf(await failureOf(api.put('/v1/x')))).toMatch(
      /we cannot tell whether this was saved/,
    );
  });

  it('puts every failure into the console with what was asked, and never with what was sent', async () => {
    answering(409, { code: 'venue.name_taken', message: 'You have a venue with this name.' });
    const refused = await failureOf(api.post('/v1/venues', { password: 'house-lights-on' }));
    expect(logged).toHaveBeenCalledExactlyOnceWith(refused);
    expect(refused).toMatchObject({ request: 'POST /v1/venues', status: 409 });
    expect(JSON.stringify(refused)).not.toContain('house-lights-on');

    respondWith(() => Promise.reject(new TypeError('Failed to fetch')));
    const lost = await failureOf(api.get('/v1/venues'));
    expect(logged).toHaveBeenLastCalledWith(lost);
    expect(lost).toMatchObject({ request: expect.stringMatching(/^GET \/v1\/venues: ./) });
  });

  it('leaves what somebody searched for out of the console', async () => {
    answering(500, {});
    expect(await failureOf(api.get('/v1/orders?q=asha@rang-bhavan.test'))).toMatchObject({
      request: 'GET /v1/orders',
    });
    respondWith(() => Promise.reject(new TypeError('Failed to fetch')));
    const lost = await failureOf(api.get('/v1/orders?q=asha@rang-bhavan.test'));
    expect(lost).toMatchObject({ request: expect.stringMatching(/^GET \/v1\/orders: ./) });
    expect(JSON.stringify(lost)).not.toContain('asha');
  });

  it('keeps the console quiet when nobody is signed in, or nothing is there', async () => {
    for (const status of [401, 404]) {
      answering(status, {});
      expect(await failureOf(api.get('/v1/account'))).toBeInstanceOf(ApiError);
    }
    expect(logged).not.toHaveBeenCalled();
    answering(404, {});
    await failureOf(api.delete('/v1/venues/v1'));
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it('takes a refusal for an answer, but not an outage or too many requests, which are worth another try', () => {
    const refused = [400, 403, 404, 409, 429, 500, 503].filter((status) =>
      isRefusal(new ApiError(status, null, '')),
    );
    expect(refused).toEqual([400, 403, 404, 409]);
    expect(isRefusal(new TypeError('Failed to fetch'))).toBe(false);
  });
});
