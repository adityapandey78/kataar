import type { EventSetup, Json, RoomFigures, VenueDetails, VenueList } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { EventBody } from '@/modules/shows/helpers/event-form';
import type { VenueBody } from '@/modules/shows/helpers/venue-form';
import type { toMapBody } from '@/modules/shows/helpers/venue-map';

export type Venue = Json<VenueList>['venues'][number];
export type VenueWithMap = Json<VenueDetails>;
export type Setup = Json<EventSetup>;

const pathOf = (eventId: string) => `/v1/events/${encodeURIComponent(eventId)}`;

/** With a `version`, only while the event is still as it was then. */
export const publishShow = (eventId: string, version?: string) => api('POST', `${pathOf(eventId)}/publish`, { version });
export const createShow = (body: EventBody) => api<Setup>('POST', '/v1/events', body);
/** Drafts only. What is left out goes back to its default, so the body is always whole. */
export const changeShow = ({ id, version }: Pick<Setup, 'id' | 'version'>, body: EventBody) => api<Setup>('PUT', pathOf(id), { ...body, version });
/** Holds that were placed before can still be paid for. */
export const closeSales = (eventId: string) => api('POST', `${pathOf(eventId)}/close`);
export const reopenSales = (eventId: string) => api('POST', `${pathOf(eventId)}/reopen`);
/** Also for an event on sale. Empty words take it away. */
export const changeDescription = (eventId: string, words: string) => api('PUT', `${pathOf(eventId)}/description`, { description: words.trim() || null });
/** Until sales have opened. Without a time: now. */
export const changeOpening = (eventId: string, opening: { salesOpenAt: string | null; waitingRoom: boolean }) => api('PUT', `${pathOf(eventId)}/opening`, opening);
export const fetchRoom = (eventId: string) => api<RoomFigures>('GET', `${pathOf(eventId)}/room`);
export const fetchSetup = (eventId: string) => api<Setup>('GET', pathOf(eventId));

export const fetchVenues = () => api<Json<VenueList>>('GET', '/v1/venues').then(({ venues }) => venues);
export const fetchVenue = (venueId: string) => api<VenueWithMap>('GET', `/v1/venues/${encodeURIComponent(venueId)}`);
export const createVenue = (body: VenueBody) => api<VenueWithMap>('POST', '/v1/venues', body);
/** Without sections: takes the map away. */
export const saveMap = (venueId: string, body: ReturnType<typeof toMapBody>) => api<VenueWithMap>('PUT', `/v1/venues/${encodeURIComponent(venueId)}/map`, body);
