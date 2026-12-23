import type { EventSetup, Json, VenueList } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { EventBody } from '@/modules/shows/helpers/event-form';
import type { VenueBody } from '@/modules/shows/helpers/venue-form';

export type Venue = Json<VenueList>['venues'][number];
export type Setup = Json<EventSetup>;

const pathOf = (eventId: string) => `/v1/events/${encodeURIComponent(eventId)}`;

/** With a `version`, only while the event is still as it was then. */
export const publishShow = (eventId: string, version?: string) => api('POST', `${pathOf(eventId)}/publish`, { version });
export const createShow = (body: EventBody) => api<Setup>('POST', '/v1/events', body);
/** Drafts only. What is left out goes back to its default, so the body is always whole. */
export const changeShow = ({ id, version }: Pick<Setup, 'id' | 'version'>, body: EventBody) => api<Setup>('PUT', pathOf(id), { ...body, version });
export const fetchSetup = (eventId: string) => api<Setup>('GET', pathOf(eventId));

export const fetchVenues = () => api<Json<VenueList>>('GET', '/v1/venues').then(({ venues }) => venues);
export const createVenue = (body: VenueBody) => api<Venue>('POST', '/v1/venues', body);
