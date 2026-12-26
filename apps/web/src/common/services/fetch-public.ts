import { notFound } from 'next/navigation';
import { cache } from 'react';
import { api, isNotFound } from '@/common/services/api';

/** Fetched once per request however many components ask. */
export const fetchPublic = cache(async (path: string): Promise<unknown> => {
  try {
    return await api.get(path);
  } catch (error) {
    if (isNotFound(error)) {
      notFound();
    }
    throw error;
  }
});
