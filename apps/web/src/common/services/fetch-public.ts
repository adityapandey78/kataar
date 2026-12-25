import { notFound } from 'next/navigation';
import { cache } from 'react';
import { HTTP_METHOD } from '@kataar/shared';
import { api, ApiError } from '@/common/services/api';

/** Public data for server-rendered pages, fetched once per request however many components ask. */
export const fetchPublic = cache(async (path: string): Promise<unknown> => {
  try {
    return await api(HTTP_METHOD.GET, path);
  } catch (error) {
    // 400 is a malformed id in the address bar.
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
      notFound();
    }
    throw error;
  }
});
