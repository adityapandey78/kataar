import { notFound } from 'next/navigation';
import { cache } from 'react';
import { HTTP_METHOD } from '@kataar/shared';
import { api, isNotFound } from '@/common/services/api';

/** Fetched once per request however many components ask. */
export const fetchPublic = cache(async (path: string): Promise<unknown> => {
  try {
    return await api(HTTP_METHOD.GET, path);
  } catch (error) {
    if (isNotFound(error)) {
      notFound();
    }
    throw error;
  }
});
