import { api } from '@/common/services/api';
import type { ListedEvent } from '@/common/types/event';
import type { Ticket, TicketCodes } from '@/modules/tickets/types';

export const getTickets = (storeSlug: string) => api<{ tickets: Ticket[] }>('GET', `/v1/store/${storeSlug}/tickets`);

export const getTicketCodes = (storeSlug: string, ticketId: string) => api<TicketCodes>('GET', `/v1/store/${storeSlug}/tickets/${ticketId}/codes`);

export const getStoreShows = async (storeSlug: string) => (await api<{ events: ListedEvent[] }>('GET', `/v1/store/${storeSlug}`)).events;
