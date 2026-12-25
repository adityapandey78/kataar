import { CHECK_HEADER } from '@kataar/shared';
import type * as shared from '@kataar/shared';
import { api, apiUrl, request } from '@/common/services/api';

export type Wishes = shared.Json<shared.Wishes>;
export type WishedEvents = shared.Json<shared.WishedEvents>;
/** Events they have saved, and sold out ones they wait for. */
export type WishList = keyof Wishes;

export const fetchWishes = () => api<Wishes>('GET', '/v1/account/wishes');
export const wishedEventsQuestion = (email: string) => ({
  key: [{ person: email }, 'wished'],
  ask: () => api<WishedEvents>('GET', '/v1/account/wishes/events'),
});

/** Twice is the same as once. `check` when the API asked for one. The page says yes before the API does, so it is sent to its end even when somebody leaves right away. */
export const setWish = (list: WishList, eventId: string, on: boolean, check?: string) =>
  request<void>(`${apiUrl}/v1/account/${list}/${eventId}`, {
    method: on ? 'PUT' : 'DELETE',
    credentials: 'include',
    keepalive: true,
    headers: check ? { [CHECK_HEADER]: check } : {},
  });
