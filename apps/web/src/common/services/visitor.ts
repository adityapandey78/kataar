import { headers } from 'next/headers';
import { IS_DEMO } from '@/common/constants/demo';
import { api } from '@/common/services/api';

const FORWARDED_FOR = 'x-forwarded-for';

/**
 * What the website asks while it draws a page. It says for whom, because the API counts requests by address, and everybody would share the
 * website's. Lint refuses `api` itself in `app/`.
 */
export const getForVisitor = async <Answer>(path: string): Promise<Answer> => {
  const visitor = (await headers()).get(FORWARDED_FOR);
  return api.get<Answer>(path, {
    headers: visitor ? { [FORWARDED_FOR]: visitor } : {},
    env: IS_DEMO ? { fetch: askDemo } : undefined,
  });
};

/** The demo answers in the same process, so nothing goes over the network. */
const askDemo: typeof fetch = async (input, init) => {
  // Not `IS_DEMO`: only this way the bundler knows that no other build needs the package
  if (process.env.DEMO === '1') {
    const { answer } = await import('@kataar/demo');
    return answer(new Request(input, init));
  }
  return fetch(input, init);
};
