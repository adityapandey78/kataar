import { HTTP_METHOD } from '@kataar/shared';
import { clockOffset } from '@/common/hooks/use-server-time';
import { api } from '@/common/services/api';
import type { MyTickets } from '@/common/types/services';

/** The clock offset is taken the moment the answer arrives. */
export const myTicketsQuery = (email: string) => ({
  key: [{ person: email }, 'tickets'],
  fetch: async () => {
    const mine = await api<MyTickets>(HTTP_METHOD.GET, '/v1/account/tickets');
    return { mine, offset: clockOffset(mine.now) };
  },
});
