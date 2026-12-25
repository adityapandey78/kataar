import { HTTP_METHOD, type Json, type StoreHome } from '@kataar/shared';
import { clockOffset } from '@/common/hooks/use-server-time';
import { api, ApiError, isUnanswered } from '@/common/services/api';
import type { Ticket, TicketCodes } from '@/modules/tickets/types/tickets';

/** One person's tickets in this store. */
export const walletQuestion = (email: string, storeSlug: string) => ({
  key: [{ person: email }, 'wallet', storeSlug],
  ask: async () =>
    (await api<{ tickets: Ticket[] }>(HTTP_METHOD.GET, `/v1/store/${storeSlug}/tickets`)).tickets,
});

const NO_SIGNAL =
  'Your ticket is still valid, only its code did not load. Go where your phone has signal. This page tries again every minute.';

/** With how far this device's clock is off, taken the moment the answer arrives. */
export const ticketCodesQuestion = (email: string, storeSlug: string, ticketId: string) => ({
  key: [{ person: email }, 'codes', storeSlug, ticketId],
  ask: () =>
    api<TicketCodes>(HTTP_METHOD.GET, `/v1/store/${storeSlug}/tickets/${ticketId}/codes`).then(
      ({ codes, now }) => ({ codes, offset: clockOffset(now) }),
      (failure: unknown) => {
        throw isUnanswered(failure) ? new ApiError(0, null, NO_SIGNAL) : failure;
      },
    ),
});

export const storeHomeQuestion = (storeSlug: string) => ({
  key: ['store', storeSlug],
  ask: () => api<Json<StoreHome>>(HTTP_METHOD.GET, `/v1/store/${storeSlug}`),
});
/** `code` is from the mail, so nobody has to be signed in. */
export const stopWaiting = (code: string) =>
  api<void>(HTTP_METHOD.POST, '/v1/account/waits/stop', { code });
/** All tickets of one order, after its event was moved. Safe to send twice. */
export const giveBack = (storeSlug: string, bookingId: string) =>
  api(HTTP_METHOD.POST, `/v1/store/${storeSlug}/bookings/${bookingId}/return`);
