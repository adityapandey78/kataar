import { CHECK_HEADER } from '@kataar/shared';
import type * as shared from '@kataar/shared';
import { api } from '@/common/services/api';

export type Wishes = shared.Json<shared.Wishes>;
export type WishedEvents = shared.Json<shared.WishedEvents>;
/** Events they have saved, and sold out ones they wait for. */
export type WishList = keyof Wishes;

export const fetchWishes = () => api<Wishes>('GET', '/v1/account/wishes');
export const fetchWishedEvents = () => api<WishedEvents>('GET', '/v1/account/wishes/events');

/** Twice is the same as once. `check` when the API asked for one. */
export const setWish = (list: WishList, eventId: string, on: boolean, check?: string) => api<void>(on ? 'PUT' : 'DELETE', `/v1/account/${list}/${eventId}`, undefined, check ? { [CHECK_HEADER]: check } : {});
