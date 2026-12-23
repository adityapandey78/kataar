import { ADMISSION_HEADER, type HoldView, type Json, type RoomPass } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { EventDetails, SeatMap } from '@/common/types/event';

const eventPath = (storeSlug: string, eventId: string) => `/v1/store/${storeSlug}/events/${eventId}`;

interface SectionSeats {
  firstIndex: number;
  seatIds: string[];
}
interface HoldRequest {
  seatIds: string[];
  generalAdmission: { sectionId: string; quantity: number }[];
}

export const getEvent = (storeSlug: string, eventId: string) => api<EventDetails>('GET', eventPath(storeSlug, eventId));

export const getSeatMap = (storeSlug: string, eventId: string) => api<SeatMap>('GET', `${eventPath(storeSlug, eventId)}/seatmap`);

export const getSectionSeats = (storeSlug: string, eventId: string, sectionId: string) => api<SectionSeats>('GET', `${eventPath(storeSlug, eventId)}/sections/${sectionId}/seats`);

/** `admission` for an event with a waiting room. */
export const placeHold = (storeSlug: string, eventId: string, request: HoldRequest, admission: string | null) =>
  api<Pick<Json<HoldView>, 'id' | 'expiresAt'>>('POST', `${eventPath(storeSlug, eventId)}/holds`, request, admission ? { [ADMISSION_HEADER]: admission } : {});

/** What the gate asks to see before it gives this buyer a place. */
export const getRoomPass = (storeSlug: string, eventId: string) => api<RoomPass>('POST', `${eventPath(storeSlug, eventId)}/room-pass`);
