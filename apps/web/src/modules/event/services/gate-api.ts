import type { Json, RoomAdmission, RoomPlace, RoomView } from '@kataar/shared';
import { request } from '@/common/services/api';

/** The service that holds the waiting rooms. It knows a buyer by the notes they carry, never by a cookie. */
const roomUrl = (eventId: string) => `${document.documentElement.dataset.gateUrl}/rooms/${eventId}`;

export const getRoom = (eventId: string) =>
  request<Json<RoomView>>(roomUrl(eventId), { method: 'GET' });
/** The same place again for someone who has one. */
export const takePlace = (eventId: string, pass: string) =>
  request<RoomPlace>(`${roomUrl(eventId)}/places`, { method: 'POST' }, { pass });
/** The same turn again for someone who is inside. */
export const enterRoom = (eventId: string, place: string) =>
  request<Json<RoomAdmission>>(`${roomUrl(eventId)}/admissions`, { method: 'POST' }, { place });
