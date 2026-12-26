import { notFound } from 'next/navigation';
import { cache } from 'react';
import { isNotFound } from '@/common/services/api';
import { getForVisitor } from '@/common/services/visitor';

/** Fetched once per request however many components ask. */
export const fetchPublic = cache(async (path: string): Promise<unknown> => {
  try {
    return await getForVisitor(path);
  } catch (error) {
    if (isNotFound(error)) {
      notFound();
    }
    throw error;
  }
});
