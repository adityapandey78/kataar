import { notFound } from 'next/navigation';
import { cache } from 'react';
import { api, ApiError } from './api';
import type { EventDetails, Store } from './types';

/** Public data for server-rendered pages, fetched once per request however many components ask. */
const fetchPublic = cache(async (path: string): Promise<unknown> => {
  try {
    return await api('GET', path);
  } catch (error) {
    // 400 is a malformed id in the address bar.
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
});

export const fetchStore = (slug: string) => fetchPublic(`/v1/store/${encodeURIComponent(slug)}`) as Promise<Store>;

export const fetchEvent = (slug: string, eventId: string) =>
  fetchPublic(`/v1/store/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`) as Promise<EventDetails>;
