import { describe, expect, it } from 'vitest';
import { REPORT_ANSWERS } from '@/common/constants/trust.js';
import { type Told, trustMail } from '@/worker/domain/trust-mail.js';

const event: NonNullable<Told['event']> = {
  id: 'e1',
  name: 'Opening Night',
  type: 'stand-up',
  startsAt: new Date('2030-01-15T14:30:00.000Z'),
  timezone: 'Asia/Kolkata',
  venue: 'Rang Bhavan',
  onSale: true,
  takenOffBecause: null,
  stoppedBecause: null,
  cancelled: false,
};
const told: Told = {
  web: 'https://kataar.test',
  store: { name: 'Rang Concerts', slug: 'rang' },
  seller: { legalName: 'Rang Concerts LLP', phone: '+91 98765 43210', email: 'office@rang.test' },
  check: { state: 'waiting', reason: null },
  event,
  videos: { ofEvent: false, greetings: [] },
  holder: { tickets: 2, totalMinor: 299_900, currency: 'INR' },
  waiter: { places: 2, stopCode: 'c0de' },
  report: { id: 'r1', reason: 'not_real', details: 'The venue does not know it.', email: 'asha@example.test', answer: null, answerText: null },
};
const why = 'The venue does not know about it.';
const stopped: Told = { ...told, event: { ...event, onSale: false, stoppedBecause: why } };

describe('a mail about Explore', () => {
  it('asks an organizer for what is missing before they can be checked', () => {
    expect(trustMail('store.checking', told)?.text).toContain('We may call +91 98765 43210');
    expect(trustMail('store.checking', { ...told, seller: null })?.text).toContain('https://kataar.test/dashboard/settings');
  });

  it('gives the reason in the words of whoever decided', () => {
    expect(trustMail('store.not_yet', { ...told, check: { state: 'not_yet', reason: why } })?.text).toContain(why);
    expect(trustMail('event.taken_off', { ...told, event: { ...event, takenOffBecause: why } })?.text).toContain(why);
    expect(trustMail('event.stopped', stopped)?.text).toContain(why);
  });

  it('says that tickets are on sale only while they are', () => {
    const off = (onSale: boolean) => trustMail('event.taken_off', { ...told, event: { ...event, onSale, takenOffBecause: why } })?.text;
    expect(off(true)).toContain('still on sale');
    expect(off(false)).not.toContain('on sale');
  });

  it('asks us to look again at a store that we said yes to, and at no other', () => {
    expect(trustMail('kataar.store_changed', { ...told, check: { state: 'approved', reason: null } })?.text).toContain('pnpm operator not-yet rang');
    expect(trustMail('kataar.store_changed', told)).toBeNull();
  });

  it.each([
    ['store.checking', { ...told, check: { state: 'approved', reason: null } }],
    ['store.approved', told],
    ['store.not_yet', told],
    ['event.taken_off', told],
    ['event.back_on', { ...told, event: { ...event, takenOffBecause: why } }],
    ['event.stopped', told],
    ['event.open_again', stopped],
    ['holder.stopped', told],
    ['holder.goes_ahead', stopped],
    ['waiter.places_back', { ...told, holder: null, waiter: null }],
    ['waiter.places_back', { ...stopped, holder: null }],
    ['waiter.places_back', told],
    ['kataar.store_waiting', { ...told, check: { state: 'approved', reason: null } }],
    ['kataar.report', { ...told, report: { ...told.report!, answer: 'corrected' } }],
  ] as [Parameters<typeof trustMail>[0], Told][])('is not sent when it does not hold any more: %s', (kind, now) => {
    expect(trustMail(kind, now)).toBeNull();
  });
});

describe('a mail to whoever has tickets', () => {
  it('says what happens to their tickets and money, and nothing of what we suspect', () => {
    const text = trustMail('holder.stopped', stopped)?.text;
    expect(text).toContain('Your 2 tickets stay in My tickets');
    expect(text).toContain('₹2,999');
    expect(text).not.toContain(why);
  });

  it('speaks of no money for free tickets', () => {
    expect(trustMail('holder.stopped', { ...stopped, holder: { tickets: 1, totalMinor: 0, currency: 'INR' } })?.text).not.toMatch(/₹|paid/);
  });

  it('is not sent for an event that is cancelled, and neither is what we tell its organizer about its sales', () => {
    const off = { ...stopped, event: { ...stopped.event!, cancelled: true } };
    expect([trustMail('holder.stopped', off), trustMail('event.stopped', off)]).toEqual([null, null]);
    expect(trustMail('kataar.report', off)).not.toBeNull();
  });

  it('is not sent to somebody who has none left', () => {
    expect(trustMail('holder.stopped', { ...stopped, holder: null })).toBeNull();
  });
});

describe('a mail to whoever waits for tickets', () => {
  it('says how many there are, that they are not held, and how to stop', () => {
    const letter = trustMail('waiter.places_back', { ...told, holder: null });
    expect(letter?.subject).toBe('Tickets are back: Opening Night');
    expect(letter?.text).toContain('2 places are free right now: https://kataar.test/rang/events/e1');
    expect(letter?.text).toContain('We cannot hold them for you');
    // After the #, where no server on the way writes it down
    expect(letter?.text).toContain('https://kataar.test/tickets/stop#c0de');
  });

  it('counts one as one', () => {
    expect(trustMail('waiter.places_back', { ...told, holder: null, waiter: { places: 1, stopCode: 'c0de' } })?.text).toContain('One place is free right now');
  });
});

describe('a mail about a report', () => {
  it.each(REPORT_ANSWERS)('answers whoever sent it, also with what we add: %s', (answer) => {
    const letter = trustMail('report.answered', { ...told, report: { ...told.report!, answer, answerText: 'We asked the venue.' } });
    expect(letter).toMatchObject({ subject: 'Your report about Opening Night', text: expect.stringContaining('We asked the venue.') });
  });

  it('tells us what to type next', () => {
    expect(trustMail('kataar.report', told)?.text).toContain('pnpm operator stop e1');
  });

  it('names the videos of the event, each with the way to take it down', () => {
    expect(trustMail('kataar.report', told)?.text).not.toContain('It shows');
    const text = trustMail('kataar.report', { ...told, videos: { ofEvent: true, greetings: [{ id: 'g1', performer: 'Asha' }] } })?.text;
    expect(text).toContain('It shows a video:\npnpm operator take-video e1');
    expect(text).toContain('It shows a greeting from Asha:\npnpm operator take-greeting e1 g1');
  });
});
