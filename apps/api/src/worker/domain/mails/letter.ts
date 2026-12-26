import { formatMoney } from '@/worker/domain/words.js';
import type { MailContext, Letter } from '@/worker/types/domain.js';

export const ANSWER_US = 'Questions? Answer this email. A person reads it.';

export const letter = (subject: string, paragraphs: string[]): Letter => ({
  subject,
  text: paragraphs.join('\n\n'),
});

export const eventPageOf = ({ web, store, event }: MailContext): string =>
  event ? `${web}/${store.slug}/events/${event.id}` : '';

export const dayOf = ({ startsAt, timezone }: { startsAt: Date; timezone: string }) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: timezone }).format(startsAt);

export const amountPaid = ({ totalMinor, currency }: { totalMinor: number; currency: string }) =>
  formatMoney(totalMinor, currency);

export const contactOrganizerLine = ({ store, seller }: MailContext) =>
  `Ask ${store.name}${seller ? `: ${seller.email}` : ''}.`;
