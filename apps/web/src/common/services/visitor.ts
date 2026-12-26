import { headers } from 'next/headers';
import { api } from '@/common/services/api';

const FORWARDED_FOR = 'x-forwarded-for';

/**
 * What the website asks while it draws a page. It says for whom, because the API counts requests by address, and everybody would share the
 * website's. Lint refuses `api` itself in `app/`.
 */
export const getForVisitor = async <Answer>(path: string): Promise<Answer> => {
  const visitor = (await headers()).get(FORWARDED_FOR);
  return api.get<Answer>(path, { headers: visitor ? { [FORWARDED_FOR]: visitor } : {} });
};
