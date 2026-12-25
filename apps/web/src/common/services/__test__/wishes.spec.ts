import { afterEach, expect, it, vi } from 'vitest';
import { setWish } from '@/common/services/wishes';

afterEach(() => vi.unstubAllGlobals());

it('is sent to its end when somebody leaves the page right after the press, because the page has already said yes', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 204 })),
  );
  await setWish('waits', 'e', true, 'solved');
  await setWish('saved', 'e', false);
  expect(
    vi
      .mocked(fetch)
      .mock.calls.map(([url, init]) => [
        String(url).replace(/^.*\/v1/, '/v1'),
        init?.method,
        init?.keepalive,
        init?.credentials,
      ]),
  ).toEqual([
    ['/v1/account/waits/e', 'PUT', true, 'include'],
    ['/v1/account/saved/e', 'DELETE', true, 'include'],
  ]);
});
