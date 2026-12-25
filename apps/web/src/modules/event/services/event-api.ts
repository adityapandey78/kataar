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
import type { Report } from '@/modules/event/helpers/report';
import { findSeat } from '@/modules/event/helpers/selection';

const eventPath = (storeSlug: string, eventId: string) =>
  `/v1/store/${storeSlug}/events/${eventId}`;

interface SectionSeats {
  firstIndex: number;
  seatIds: string[];
}
interface HoldRequest {
  seatIds: string[];
  generalAdmission: { sectionId: string; quantity: number }[];
  /** What their page says that all of it costs. Nothing is held when it is more by now. */
  expectedTotalMinor: number;
  /** They had been on Explore before. Only counted. */
  fromExplore?: boolean;
}

/** An API from before there were batches says nothing of them. It is still there while a new version goes out. */
export const getEvent = async (storeSlug: string, eventId: string) =>
  ({
    batches: [],
    ...(await api<object>(HTTP_METHOD.GET, eventPath(storeSlug, eventId))),
  }) as unknown as EventDetails;

export const getSeries = (storeSlug: string, seriesId: string) =>
  api<SeriesDates>(HTTP_METHOD.GET, `/v1/store/${storeSlug}/series/${seriesId}`);

export const reportEvent = (storeSlug: string, eventId: string, report: Report) =>
  api(HTTP_METHOD.POST, `${eventPath(storeSlug, eventId)}/reports`, report);

export const seatMapQuestion = (storeSlug: string, eventId: string) => ({
  key: ['seat-map', storeSlug, eventId],
  ask: () => api<SeatMap>(HTTP_METHOD.GET, `${eventPath(storeSlug, eventId)}/seatmap`),
});

export const getSectionSeats = (storeSlug: string, eventId: string, sectionId: string) =>
  api<SectionSeats>(
    HTTP_METHOD.GET,
    `${eventPath(storeSlug, eventId)}/sections/${sectionId}/seats`,
  );

/** The ids of seats by their index on the map. */
export const seatIdsAt = async (
  storeSlug: string,
  eventId: string,
  seatMap: SeatMap | null,
  indexes: Iterable<number>,
): Promise<string[]> => {
  const wanted = [...indexes];
  const sectionIds = new Set(
    wanted.flatMap((index) => (seatMap && findSeat(seatMap, index))?.sectionId ?? []),
  );
  const sections = await Promise.all(
    [...sectionIds].map((id) => getSectionSeats(storeSlug, eventId, id)),
  );
  return wanted.flatMap((index) =>
    sections
      .map(({ firstIndex, seatIds }) => seatIds[index - firstIndex])
      .filter((id) => id !== undefined),
  );
};

const checked = (check: string | undefined): Record<string, string> =>
  check ? { [CHECK_HEADER]: check } : {};

/** `admission` for an event with a waiting room, `check` when the API asked for one. */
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
    { ...(admission && { [ADMISSION_HEADER]: admission }), ...checked(check) },
  );

/** What the gate asks to see before it gives this buyer a place. */
export const getRoomPass = (storeSlug: string, eventId: string, check?: string) =>
  api<RoomPass>(
    HTTP_METHOD.POST,
    `${eventPath(storeSlug, eventId)}/room-pass`,
    undefined,
    checked(check),
  );
