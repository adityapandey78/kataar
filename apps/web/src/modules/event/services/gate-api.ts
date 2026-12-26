import type { Json, RoomAdmission, RoomPlace, RoomView } from '@kataar/shared';
import { createClient } from '@/common/services/api';

/** The service that holds the waiting rooms. It knows a buyer by the notes they carry, never by a cookie. */
const gate = createClient();
const roomUrl = (eventId: string) => `${document.documentElement.dataset.gateUrl}/rooms/${eventId}`;

export const getRoom = (eventId: string) => gate.get<Json<RoomView>>(roomUrl(eventId));

export const takePlace = (eventId: string, pass: string) =>
  gate.post<RoomPlace>(`${roomUrl(eventId)}/places`, { pass });

export const enterRoom = (eventId: string, place: string) =>
  gate.post<Json<RoomAdmission>>(`${roomUrl(eventId)}/admissions`, { place });
