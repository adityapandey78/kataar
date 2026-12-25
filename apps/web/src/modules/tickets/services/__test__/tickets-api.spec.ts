import { expect, it } from 'vitest';
import { myTicketsQuestion } from '@/common/services/my-tickets';
import { wishedEventsQuestion } from '@/common/services/wishes';
import { ticketCodesQuestion, walletQuestion } from '@/modules/tickets/services/tickets-api';

it.each([
  ['their tickets everywhere', myTicketsQuestion],
  ['their tickets in one store', (email: string) => walletQuestion(email, 'indie-nights')],
  ['the codes of a ticket', (email: string) => ticketCodesQuestion(email, 'indie-nights', 't1')],
  ['what they keep for later', wishedEventsQuestion],
])(
  'keeps %s under the person they belong to, so that nobody else is shown them, and a change forgets them',
  (_what, question) => {
    expect(question('asha@example.test').key[0]).toEqual({ person: 'asha@example.test' });
    expect(question('asha@example.test').key).not.toEqual(question('ravi@example.test').key);
  },
);
