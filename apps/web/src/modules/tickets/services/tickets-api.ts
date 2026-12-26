import { HTTP_METHOD, type Json, type StoreHome } from '@kataar/shared';
import { clockOffset } from '@/common/hooks/use-server-time';
import { api, ApiError, isOutcomeUnknown } from '@/common/services/api';
import type { Ticket, TicketCodes } from '@/modules/tickets/types/tickets';

export const storeTicketsQuery = (email: string, storeSlug: string) => ({
  key: [{ person: email }, 'wallet', storeSlug],
  fetch: async () =>
    (await api<{ tickets: Ticket[] }>(HTTP_METHOD.GET, `/v1/store/${storeSlug}/tickets`)).tickets,
});

const NO_SIGNAL =
  'Your ticket is still valid, only its code did not load. Go where your phone has signal. This page tries again every minute.';

export const ticketCodesQuery = (email: string, storeSlug: string, ticketId: string) => ({
  key: [{ person: email }, 'codes', storeSlug, ticketId],
  fetch: () =>
    api<TicketCodes>(HTTP_METHOD.GET, `/v1/store/${storeSlug}/tickets/${ticketId}/codes`).then(
      // Taken the moment the answer arrives, because `now` is older with every second
      ({ codes, now }) => ({ codes, clockOffsetMs: clockOffset(now) }),
      (failure: unknown) => {
        throw isOutcomeUnknown(failure) ? new ApiError(0, null, NO_SIGNAL) : failure;
      },
    ),
});

export const storeHomeQuery = (storeSlug: string) => ({
  key: ['store', storeSlug],
  fetch: () => api<Json<StoreHome>>(HTTP_METHOD.GET, `/v1/store/${storeSlug}`),
});

/** `code` is from the mail, so nobody has to be signed in. */
export const stopEventMails = (code: string) =>
  api<void>(HTTP_METHOD.POST, '/v1/account/waits/stop', { code });

/** Gives back all tickets of one order, after its event was moved. Safe to send twice. */
export const returnOrder = (storeSlug: string, bookingId: string) =>
  api(HTTP_METHOD.POST, `/v1/store/${storeSlug}/bookings/${bookingId}/return`);
