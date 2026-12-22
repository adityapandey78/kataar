import { fetchPublic } from '@/common/services/fetch-public';
import type { EventDetails } from '@/common/types/event';

/** For pages rendered on the server; the browser uses event-api.ts. */
export const fetchEvent = (slug: string, eventId: string) =>
  fetchPublic(`/v1/store/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`) as Promise<EventDetails>;
