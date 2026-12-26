import { afterEach, expect, it, vi } from 'vitest';
import { setWish } from '@/common/services/wishes';

afterEach(() => vi.unstubAllGlobals());

it('is sent to its end, also when somebody leaves the page right away', async () => {
  const respond = vi.fn<(request: Request) => Promise<Response>>(
    async () => new Response(null, { status: 204 }),
  );
  vi.stubGlobal('fetch', respond);
  await setWish('saved', 'e1', true, 'solved');
  await setWish('saved', 'e1', false);
  const sent = respond.mock.calls.map(([{ method, url, keepalive, headers }]) => ({
    method,
    url,
    keepalive,
    check: headers.get('x-kataar-check'),
  }));
  const url = 'http://localhost:4100/v1/account/saved/e1';
  expect(sent).toEqual([
    { method: 'PUT', url, keepalive: true, check: 'solved' },
    { method: 'DELETE', url, keepalive: true, check: null },
  ]);
});
