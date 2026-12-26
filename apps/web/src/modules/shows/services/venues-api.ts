import { HTTP_METHOD, type Json, MAP_ERROR, type VenueList } from '@kataar/shared';
import { api, ApiError, nullIfNotFound } from '@/common/services/api';
import { toPlaceBody } from '@/modules/shows/helpers/place-form';
import type { toMapBody } from '@/modules/shows/helpers/venue-map';
import type { PlaceForm, VenueBody } from '@/modules/shows/types/helpers';
import type { VenueWithMap } from '@/modules/shows/types/services';

const venuePath = (venueId: string) => `/v1/venues/${encodeURIComponent(venueId)}`;

export const fetchVenues = () =>
  api<Json<VenueList>>(HTTP_METHOD.GET, '/v1/venues').then(({ venues }) => venues);
export const venuesQuery = { key: ['venues'], fetch: fetchVenues };

export const fetchVenue = (venueId: string) =>
  api<VenueWithMap>(HTTP_METHOD.GET, venuePath(venueId));
export const venueQuery = (venueId: string) => ({
  key: ['venues', venueId],
  fetch: () => nullIfNotFound(fetchVenue(venueId)),
});

export const createVenue = (body: VenueBody) =>
  api<VenueWithMap>(HTTP_METHOD.POST, '/v1/venues', body);

/** Replaces the address and all gates. */
export const savePlace = (venueId: string, form: PlaceForm) =>
  api<VenueWithMap>(HTTP_METHOD.PUT, `${venuePath(venueId)}/place`, toPlaceBody(form));

/** Without sections it takes the map away. */
export const saveMap = (venueId: string, body: ReturnType<typeof toMapBody>) =>
  api<VenueWithMap>(HTTP_METHOD.PUT, `${venuePath(venueId)}/map`, body);

/** Only while there is none, or the newer map of somebody else would be lost. */
export const putMapBack = async (
  venueId: string,
  body: ReturnType<typeof toMapBody>,
): Promise<void> => {
  const { sections } = await fetchVenue(venueId);
  // ponytail: one that is saved between this look and the next line is overruled, until the API takes the version it should replace, as for events
  if (sections.some(({ placement }) => placement)) {
    throw new ApiError(409, MAP_ERROR.DRAWN_MEANWHILE, 'Somebody has drawn a new map meanwhile.');
  }
  await saveMap(venueId, body);
};
