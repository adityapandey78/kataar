import { api, apiUrl } from '@/common/services/api';
import type { SeatMap } from '@/common/types/event';

const eventPath = (storeSlug: string, eventId: string) => `/v1/store/${storeSlug}/events/${eventId}`;

interface SectionSeats {
  firstIndex: number;
  seatIds: string[];
}
interface HoldRequest {
  seatIds: string[];
  generalAdmission: { sectionId: string; quantity: number }[];
}

export const getSeatMap = (storeSlug: string, eventId: string) => api<SeatMap>('GET', `${eventPath(storeSlug, eventId)}/seatmap`);

export const getSectionSeats = (storeSlug: string, eventId: string, sectionId: string) => api<SectionSeats>('GET', `${eventPath(storeSlug, eventId)}/sections/${sectionId}/seats`);

export const placeHold = (storeSlug: string, eventId: string, request: HoldRequest) => api<{ id: string }>('POST', `${eventPath(storeSlug, eventId)}/holds`, request);

export const liveUrl = (storeSlug: string, eventId: string) => `${apiUrl}${eventPath(storeSlug, eventId)}/live`;
