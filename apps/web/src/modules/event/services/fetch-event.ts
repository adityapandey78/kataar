import { fetchPublic } from '@/common/services/fetch-public';
import type { EventDetails, SeriesDates } from '@/common/types/event';

/** For pages rendered on the server; the browser uses event-api.ts. */
export const fetchEvent = (slug: string, eventId: string) =>
  fetchPublic(
    `/v1/store/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`,
  ) as Promise<EventDetails>;

export const fetchSeries = (slug: string, seriesId: string) =>
  fetchPublic(
    `/v1/store/${encodeURIComponent(slug)}/series/${encodeURIComponent(seriesId)}`,
  ) as Promise<SeriesDates>;
