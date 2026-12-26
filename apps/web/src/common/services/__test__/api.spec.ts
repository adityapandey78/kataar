import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, isRefusal, messageOf, NetworkError } from '@/common/services/api';

const answering = (status: number, body: object) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(body, { status })),
  );
const sent = () => vi.mocked(fetch).mock.calls[0]![1]!;

afterEach(() => vi.unstubAllGlobals());

describe('api', () => {
  it('gives up a question that hangs, but never a change, which may have happened', async () => {
    const late = vi.spyOn(AbortSignal, 'timeout');
    answering(200, {});
    await api('GET', '/v1/somewhere');
    expect(late).toHaveBeenCalledExactlyOnceWith(20_000);
    expect(sent().signal).toBeInstanceOf(AbortSignal);

    answering(200, {});
    await api('POST', '/v1/store/s/holds');
    expect(sent().signal).toBeUndefined();
  });

  it('says plainly that something broke on our side, and passes on what the API explains', async () => {
    answering(500, { statusCode: 500, message: 'Internal server error' });
    expect(messageOf(await api('GET', '/v1/x').catch((error: unknown) => error))).toBe(
      'Something went wrong on our side. Wait a moment, then try again.',
    );

    answering(503, {
      statusCode: 503,
      code: 'busy.too_many',
      message: 'Kataar is very busy right now.',
    });
    expect(messageOf(await api('GET', '/v1/x').catch((error: unknown) => error))).toBe(
      'Kataar is very busy right now.',
    );
  });

  it('never says that a change was not made when nobody knows', async () => {
    const asked = async (method: 'GET' | 'PUT') =>
      messageOf(await api(method, '/v1/x').catch((error: unknown) => error));
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    expect(await asked('GET')).toBe(
      'We could not reach Kataar. Check your connection and try again.',
    );
    expect(await asked('PUT')).toMatch(/we cannot tell whether this was saved/);
    expect(await api('PUT', '/v1/x').catch((error: unknown) => error)).toBeInstanceOf(NetworkError);

    answering(500, { statusCode: 500, message: 'Internal server error' });
    expect(await asked('PUT')).toMatch(/we cannot tell whether this was saved/);
  });

  it('takes a refusal for an answer, but not an outage or too many requests, which are worth another try', () => {
    const refused = [400, 403, 404, 409, 429, 500, 503].filter((status) =>
      isRefusal(new ApiError(status, null, '')),
    );
    expect(refused).toEqual([400, 403, 404, 409]);
    expect(isRefusal(new TypeError('Failed to fetch'))).toBe(false);
  });
});
