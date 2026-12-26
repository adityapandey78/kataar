import { CHECK_HEADER } from '@kataar/shared';
import type { WishList } from '@/common/constants/progress';
import { api } from '@/common/services/api';
import type { WishedEvents, Wishes } from '@/common/types/services';

export const fetchWishes = () => api.get<Wishes>('/v1/account/wishes');
export const wishedEventsQuery = (email: string) => ({
  key: [{ person: email }, 'wished'],
  fetch: () => api.get<WishedEvents>('/v1/account/wishes/events'),
});

/** Twice is the same as once. */
export const setWish = (list: WishList, eventId: string, on: boolean, check?: string) => {
  const path = `/v1/account/${list}/${eventId}`;
  const config = {
    headers: check ? { [CHECK_HEADER]: check } : {},
    // Sent to its end even when somebody leaves right away
    fetchOptions: { keepalive: true },
  };
  return on ? api.put<void>(path, {}, config) : api.delete<void>(path, config);
};
