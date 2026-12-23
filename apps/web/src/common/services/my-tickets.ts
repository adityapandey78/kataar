import type * as shared from '@kataar/shared';
import { api } from '@/common/services/api';

export type MyTickets = shared.Json<shared.MyTickets>;
export type MyTicket = MyTickets['tickets'][number];
export type MyHold = MyTickets['holds'][number];
export type MyRefund = MyTickets['refunds'][number];

/** In every store, not only one. */
export const fetchMyTickets = () => api<MyTickets>('GET', '/v1/account/tickets');
