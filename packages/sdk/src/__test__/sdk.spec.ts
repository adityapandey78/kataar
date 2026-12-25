import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generate } from '../../scripts/generate.ts';
import { Kataar, KataarError, pages, readWebhook } from '../index.ts';

const file = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** An API that gives these answers in turn. */
const withAnswers = (...answers: (Response | Error)[]) => {
  const fetch = vi.fn<typeof globalThis.fetch>(() => {
    const next = answers.shift()!;
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  const kataar = new Kataar({ apiKey: 'key', baseUrl: 'https://api.example.com', fetch });
  const sent = (call: number) => {
    const [url, init] = fetch.mock.calls[call]!;
    return { url: String(url), ...init, headers: init!.headers as Record<string, string> };
  };
  return { kataar, fetch, sent };
};
const json = (body: object, status = 200, headers = {}) => Response.json(body, { status, headers });

it('is made from the current description of the API', () => {
  expect(file('../generated.ts')).toBe(
    generate(JSON.parse(file('../../openapi.json')) as Parameters<typeof generate>[0]),
  );
});

it('writes a named list of words as those words, and not as an object that takes anything', () => {
  const made = generate({
    paths: {},
    components: {
      schemas: {
        Kind: { type: 'string', enum: ['trek', 'play'] },
        Show: { type: 'object', properties: { kind: { $ref: '#/components/schemas/Kind' } } },
      },
    },
  });
  expect(made).toContain("export type Kind = 'trek' | 'play';");
  expect(made).toContain('export interface Show {\n  kind?: Kind;\n}');
});

const at = (baseUrl: string) => () => new Kataar({ apiKey: 'key', baseUrl });

describe('a request', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('carries the key, the query and the body', async () => {
    const { kataar, sent } = withAnswers(
      json({ orders: [], nextCursor: null }),
      json({ id: 'h1' }, 201),
      new Response(null, { status: 204 }),
    );
    await kataar.orders.list({ status: 'sold', q: 'a&b' });
    expect(sent(0)).toMatchObject({
      url: 'https://api.example.com/v1/orders?status=sold&q=a%26b',
      method: 'GET',
      headers: { authorization: 'Bearer key' },
    });
    expect(sent(0).headers).not.toHaveProperty('idempotency-key');
    await kataar.holds.place('../e1', { seatIds: ['s1'] }, { idempotencyKey: 'mine' });
    expect(sent(1)).toMatchObject({
      url: 'https://api.example.com/v1/events/..%2Fe1/holds',
      method: 'POST',
      body: '{"seatIds":["s1"]}',
      headers: { 'idempotency-key': 'mine' },
    });
    expect(await kataar.holds.release('h1')).toBeUndefined();
  });

  it('is sent again with the same idempotency key when there was no answer, or one that says to come back', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { kataar, sent, fetch } = withAnswers(
      new TypeError('fetch failed'),
      json({ message: 'slow down' }, 429, { 'retry-after': '7' }),
      json({ id: 'b1' }),
    );
    const booking = kataar.holds.confirm('h1');
    await vi.advanceTimersByTimeAsync(500);
    expect(fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(6_900);
    expect(fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(200);
    expect(await booking).toEqual({ id: 'b1' });
    expect(new Set([0, 1, 2].map((call) => sent(call).headers['idempotency-key'])).size).toBe(1);
  });

  it('never leaves the API or its own route', () => {
    for (const baseUrl of ['http://api.example.com', 'https://example.com/kataar', 'example.com']) {
      expect(at(baseUrl)).toThrow(TypeError);
    }
    expect(at('http://localhost:4100')).not.toThrow();
    const { kataar, fetch } = withAnswers();
    for (const id of ['', '.', '..']) {
      expect(() => kataar.holds.confirm(id)).toThrow('is not an id');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('waits for its own first try, and for a lost race', async () => {
    vi.useFakeTimers();
    const { kataar, fetch } = withAnswers(
      new TypeError('reset'),
      json({ code: 'idempotency.in_progress' }, 409),
      json({ id: 'b1' }),
      json({ code: 'busy.retry' }, 409),
      json({ id: 'b2' }),
    );
    const ownTry = kataar.holds.confirm('h1');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await ownTry).toEqual({ id: 'b1' });
    const race = kataar.holds.confirm('h2');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await race).toEqual({ id: 'b2' });
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it.each([
    ['answers that say to come back', () => json({}, 503), 503],
    ['no answer at all', () => new TypeError('fetch failed'), 0],
  ])(
    'gives up after three tries with %s, also when a setting is left undefined',
    async (_, answer, status) => {
      vi.useFakeTimers();
      const { fetch } = withAnswers(answer(), answer(), answer(), answer());
      const kataar = new Kataar({
        apiKey: 'key',
        baseUrl: 'https://api.example.com',
        fetch,
        maxRetries: undefined as unknown as number,
      });
      const refusal = kataar.orders.get('o1').catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(await refusal).toMatchObject({ name: 'KataarError', status });
      expect(fetch).toHaveBeenCalledTimes(3);
    },
  );

  it('that is refused throws what the API said, at once', async () => {
    const { kataar, fetch } = withAnswers(
      json(
        { statusCode: 409, code: 'hold.sold_out', message: 'Sold out', details: { left: 1 } },
        409,
      ),
      new Response('<html>', { status: 404 }),
    );
    await expect(kataar.holds.place('e1', {})).rejects.toMatchObject({
      name: 'KataarError',
      status: 409,
      code: 'hold.sold_out',
      message: 'Sold out',
      details: { left: 1 },
    });
    await expect(kataar.orders.get('o1')).rejects.toMatchObject({
      status: 404,
      code: null,
      message: 'Kataar answered 404',
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('can be stopped, also while it waits to try again', async () => {
    const { kataar, fetch } = withAnswers(json({}, 503), json({}));
    const stop = new AbortController();
    const asked = kataar.orders.get('o1', { signal: stop.signal });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    stop.abort(new Error('enough'));
    await expect(asked).rejects.toThrow('enough');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new KataarError('x', { status: 0 })).toBeInstanceOf(Error);
  });
});

it('reads a list to its end', async () => {
  const { kataar, sent } = withAnswers(
    json({ orders: [{ id: 'a' }], nextCursor: 'a' }),
    json({ orders: [{ id: 'b' }], nextCursor: null }),
  );
  const seen: string[] = [];
  for await (const { orders } of pages((cursor) => kataar.orders.list({ cursor }))) {
    seen.push(...orders.map(({ id }) => id));
  }
  expect(seen).toEqual(['a', 'b']);
  expect(sent(1).url).toContain('cursor=a');
});

describe('a webhook', () => {
  // The example of standardwebhooks.com
  const secret = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
  const headers = {
    'webhook-id': 'msg_p5jXN8AQM9LWM0D4loKWxJek',
    'webhook-timestamp': '1614265330',
    'webhook-signature': 'v1,AAAA v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=',
  };
  const body = '{"test": 2432232314}';
  const then = new Date(1_614_265_400_000);

  it('is read when Kataar signed it', async () => {
    expect(await readWebhook(secret, headers, body, then)).toEqual({ test: 2_432_232_314 });
    expect(await readWebhook(secret, new Headers(headers), body, then)).toEqual({
      test: 2_432_232_314,
    });
  });

  it.each([
    ['another body', secret, headers, '{"test": 1}', then],
    ['another secret', 'whsec_AAAA', headers, body, then],
    ['an old one', secret, headers, body, new Date(1_614_266_000_000)],
    ['no time', secret, { ...headers, 'webhook-timestamp': 'soon' }, body, then],
    ['no signature', secret, { ...headers, 'webhook-signature': undefined }, body, then],
    [
      'a signature that is not one',
      secret,
      { ...headers, 'webhook-signature': 'v1,%%% v2,x' },
      body,
      then,
    ],
  ] as [string, ...Parameters<typeof readWebhook>][])('is refused with %s', async (_, ...given) => {
    await expect(readWebhook(...given)).rejects.toThrow(/webhook/);
  });
});
