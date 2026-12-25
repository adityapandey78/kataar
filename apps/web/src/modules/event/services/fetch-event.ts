import { fetchPublic } from '@/common/services/fetch-public';
import type { EventDetails, SeriesDates } from '@/common/types/event';

/** For pages rendered on the server; the browser uses event-api.ts, and like there an older API may say nothing of batches. */
export const fetchEvent = async (slug: string, eventId: string) =>
  ({
    batches: [],
    ...((await fetchPublic(
      `/v1/store/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`,
    )) as object),
  }) as unknown as EventDetails;

export const fetchSeries = (slug: string, seriesId: string) =>
  fetchPublic(
    `/v1/store/${encodeURIComponent(slug)}/series/${encodeURIComponent(seriesId)}`,
  ) as Promise<SeriesDates>;
