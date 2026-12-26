import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPublic } from '@/common/services/fetch-public';

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(request.headers) }));

const askFor = async (visitor: Record<string, string>) => {
  request.headers = new Headers(visitor);
  const respond = vi.fn<(asked: Request) => Promise<Response>>(() =>
    Promise.resolve(Response.json({})),
  );
  vi.stubGlobal('fetch', respond);
  await fetchPublic('/v1/store/rang-bhavan');
  return respond.mock.calls[0]![0].headers;
};

afterEach(() => vi.unstubAllGlobals());

describe('what the website asks for a visitor', () => {
  it('says for whom, with every proxy on the way, and nothing else about them', async () => {
    const asked = await askFor({
      'x-forwarded-for': '203.0.113.7, 10.0.0.1',
      cookie: 'session=secret',
    });
    expect(asked.get('x-forwarded-for')).toBe('203.0.113.7, 10.0.0.1');
    expect(asked.get('cookie')).toBeNull();
  });

  it('says nothing when nobody told it', async () => {
    expect((await askFor({})).has('x-forwarded-for')).toBe(false);
  });
});
