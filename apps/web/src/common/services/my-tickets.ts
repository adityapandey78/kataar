import { HTTP_METHOD } from '@kataar/shared';
import type * as shared from '@kataar/shared';
import { clockOffset } from '@/common/hooks/use-server-time';
import { api } from '@/common/services/api';

export type MyTickets = shared.Json<shared.MyTickets>;
export type MyTicket = MyTickets['tickets'][number];
export type MyHold = MyTickets['holds'][number];
export type MyRefund = MyTickets['refunds'][number];

/** In every store, not only one. With how far this device's clock is off, taken the moment the answer arrives. */
export const myTicketsQuestion = (email: string) => ({
  key: [{ person: email }, 'tickets'],
  ask: async () => {
    const mine = await api<MyTickets>(HTTP_METHOD.GET, '/v1/account/tickets');
    return { mine, offset: clockOffset(mine.now) };
  },
});
