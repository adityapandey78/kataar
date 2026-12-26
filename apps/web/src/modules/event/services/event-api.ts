import {
  ADMISSION_HEADER,
  CHECK_HEADER,
  type HoldView,
  HTTP_METHOD,
  type Json,
  type RoomPass,
} from '@kataar/shared';
import { api } from '@/common/services/api';
import type { EventDetails, SeatMap, SeriesDates } from '@/common/types/event';
import { findSeat } from '@/modules/event/helpers/selection';
import type { Report } from '@/modules/event/types/helpers';
import type { HoldRequest, SectionSeats } from '@/modules/event/types/services';

const eventPath = (storeSlug: string, eventId: string) =>
  `/v1/store/${storeSlug}/events/${eventId}`;

export const getEvent = (storeSlug: string, eventId: string) =>
  api<EventDetails>(HTTP_METHOD.GET, eventPath(storeSlug, eventId));

export const getSeries = (storeSlug: string, seriesId: string) =>
  api<SeriesDates>(HTTP_METHOD.GET, `/v1/store/${storeSlug}/series/${seriesId}`);

export const reportEvent = (storeSlug: string, eventId: string, report: Report) =>
  api(HTTP_METHOD.POST, `${eventPath(storeSlug, eventId)}/reports`, report);

export const seatMapQuery = (storeSlug: string, eventId: string) => ({
  key: ['seat-map', storeSlug, eventId],
  fetch: () => api<SeatMap>(HTTP_METHOD.GET, `${eventPath(storeSlug, eventId)}/seatmap`),
});

const getSectionSeats = (storeSlug: string, eventId: string, sectionId: string) =>
  api<SectionSeats>(
    HTTP_METHOD.GET,
    `${eventPath(storeSlug, eventId)}/sections/${sectionId}/seats`,
  );

export const seatIdsAt = async (
  storeSlug: string,
  eventId: string,
  seatMap: SeatMap | null,
  indexes: Iterable<number>,
): Promise<string[]> => {
  const seatIndexes = [...indexes];
  const sectionIds = new Set(
    seatIndexes.flatMap((index) => (seatMap && findSeat(seatMap, index))?.sectionId ?? []),
  );
  const sections = await Promise.all(
    [...sectionIds].map((id) => getSectionSeats(storeSlug, eventId, id)),
  );
  return seatIndexes.flatMap((index) =>
    sections
      .map(({ firstIndex, seatIds }) => seatIds[index - firstIndex])
      .filter((id) => id !== undefined),
  );
};

const checkHeaders = (check: string | undefined): Record<string, string> =>
  check ? { [CHECK_HEADER]: check } : {};

export const placeHold = (
  storeSlug: string,
  eventId: string,
  request: HoldRequest,
  { admission, check }: { admission: string | null; check?: string },
) =>
  api<Pick<Json<HoldView>, 'id' | 'expiresAt'>>(
    HTTP_METHOD.POST,
    `${eventPath(storeSlug, eventId)}/holds`,
    request,
    { ...(admission && { [ADMISSION_HEADER]: admission }), ...checkHeaders(check) },
  );

export const getRoomPass = (storeSlug: string, eventId: string, check?: string) =>
  api<RoomPass>(
    HTTP_METHOD.POST,
    `${eventPath(storeSlug, eventId)}/room-pass`,
    undefined,
    checkHeaders(check),
  );
