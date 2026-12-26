import { expect, it } from 'vitest';
import { myTicketsQuery } from '@/common/services/my-tickets';
import { wishedEventsQuery } from '@/common/services/wishes';
import { ticketCodesQuery, storeTicketsQuery } from '@/modules/tickets/services/tickets-api';

it.each([
  ['their tickets everywhere', myTicketsQuery],
  ['their tickets in one store', (email: string) => storeTicketsQuery(email, 'indie-nights')],
  ['the codes of a ticket', (email: string) => ticketCodesQuery(email, 'indie-nights', 't1')],
  ['what they keep for later', wishedEventsQuery],
])(
  'keeps %s under the person they belong to, so that nobody else is shown them, and a change forgets them',
  (_what, question) => {
    expect(question('asha@example.test').key[0]).toEqual({ person: 'asha@example.test' });
    expect(question('asha@example.test').key).not.toEqual(question('ravi@example.test').key);
  },
);
