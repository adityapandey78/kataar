import { HTTP_METHOD } from '@kataar/shared';
import { clockOffset } from '@/common/hooks/use-server-time';
import { api } from '@/common/services/api';
import type { MyTickets } from '@/common/types/services';

/** In every store, not only one. With how far this device's clock is off, taken the moment the answer arrives. */
export const myTicketsQuestion = (email: string) => ({
  key: [{ person: email }, 'tickets'],
  ask: async () => {
    const mine = await api<MyTickets>(HTTP_METHOD.GET, '/v1/account/tickets');
    return { mine, offset: clockOffset(mine.now) };
  },
});
