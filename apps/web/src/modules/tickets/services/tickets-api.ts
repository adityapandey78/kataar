import type { Json, StoreHome } from '@kataar/shared';
import { api } from '@/common/services/api';
import type { Ticket, TicketCodes } from '@/modules/tickets/types';

export const getTickets = (storeSlug: string) => api<{ tickets: Ticket[] }>('GET', `/v1/store/${storeSlug}/tickets`);

export const getTicketCodes = (storeSlug: string, ticketId: string) => api<TicketCodes>('GET', `/v1/store/${storeSlug}/tickets/${ticketId}/codes`);

export const getStoreHome = (storeSlug: string) => api<Json<StoreHome>>('GET', `/v1/store/${storeSlug}`);

/** `code` is from the mail, so nobody has to be signed in. */
export const stopWaiting = (code: string) => api<void>('POST', '/v1/account/waits/stop', { code });
/** All tickets of one order, after its event was moved. Safe to send twice. */
export const giveBack = (storeSlug: string, bookingId: string) => api('POST', `/v1/store/${storeSlug}/bookings/${bookingId}/return`);
