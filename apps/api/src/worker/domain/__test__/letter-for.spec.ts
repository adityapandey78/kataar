import { describe, expect, it } from 'vitest';
import { REPORT_ANSWERS } from '@/common/constants/trust.js';
import { letterFor } from '@/worker/domain/letter-for.js';
import type { MailContext } from '@/worker/types/domain.js';

const event: NonNullable<MailContext['event']> = {
  id: 'e1',
  name: 'Opening Night',
  type: 'stand-up',
  startsAt: new Date('2030-01-15T14:30:00.000Z'),
  endsAt: null,
  doorsAt: null,
  timezone: 'Asia/Kolkata',
  venue: 'Rang Bhavan',
  onSale: true,
  takenOffBecause: null,
  stoppedBecause: null,
  cancelled: false,
};
const told: MailContext = {
  web: 'https://kataar.test',
  store: { name: 'Rang Concerts', slug: 'rang' },
  seller: { legalName: 'Rang Concerts LLP', phone: '+91 98765 43210', email: 'office@rang.test' },
  check: { state: 'waiting', reason: null },
  event,
  videos: { ofEvent: false, greetings: [] },
  holder: { tickets: 2, totalMinor: 299_900, currency: 'INR' },
  hasAccount: true,
  hasPass: false,
  waiter: { places: 2, stopCode: 'c0de' },
  move: null,
  report: {
    id: 'r1',
    reason: 'not_real',
    details: 'The venue does not know it.',
    email: 'asha@example.test',
    answer: null,
    answerText: null,
  },
};
const why = 'The venue does not know about it.';
const stopped: MailContext = { ...told, event: { ...event, onSale: false, stoppedBecause: why } };

describe('a mail about Explore', () => {
  it('asks an organizer for what is missing before they can be checked', () => {
    expect(letterFor('store.checking', told)?.text).toContain('We may call +91 98765 43210');
    expect(letterFor('store.checking', { ...told, seller: null })?.text).toContain(
      'https://kataar.test/dashboard/settings',
    );
  });

  it('gives the reason in the words of whoever decided', () => {
    expect(
      letterFor('store.not_yet', { ...told, check: { state: 'not_yet', reason: why } })?.text,
    ).toContain(why);
    expect(
      letterFor('event.taken_off', { ...told, event: { ...event, takenOffBecause: why } })?.text,
    ).toContain(why);
    expect(letterFor('event.stopped', stopped)?.text).toContain(why);
  });

  it('says that tickets are on sale only while they are', () => {
    const off = (onSale: boolean) =>
      letterFor('event.taken_off', { ...told, event: { ...event, onSale, takenOffBecause: why } })
        ?.text;
    expect(off(true)).toContain('still on sale');
    expect(off(false)).not.toContain('on sale');
  });

  it('asks us to look again at a store that we said yes to, and at no other', () => {
    expect(
      letterFor('kataar.store_changed', { ...told, check: { state: 'approved', reason: null } })
        ?.text,
    ).toContain('pnpm operator not-yet rang');
    expect(letterFor('kataar.store_changed', told)).toBeNull();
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
  ] as [Parameters<typeof letterFor>[0], MailContext][])(
    'is not sent when it does not hold any more: %s',
    (kind, now) => {
      expect(letterFor(kind, now)).toBeNull();
    },
  );
});

describe('a mail to whoever has tickets', () => {
  it('says what happens to their tickets and money, and nothing of what we suspect', () => {
    const text = letterFor('holder.stopped', stopped)?.text;
    expect(text).toContain('Your 2 tickets stay in My tickets');
    expect(text).toContain('₹2,999');
    expect(text).not.toContain(why);
  });

  it('speaks of no money for free tickets', () => {
    expect(
      letterFor('holder.stopped', {
        ...stopped,
        holder: { tickets: 1, totalMinor: 0, currency: 'INR' },
      })?.text,
    ).not.toMatch(/₹|paid/);
  });

  it('is not sent for an event that is cancelled, and neither is what we tell its organizer about its sales', () => {
    const off = { ...stopped, event: { ...stopped.event!, cancelled: true } };
    expect([letterFor('holder.stopped', off), letterFor('event.stopped', off)]).toEqual([
      null,
      null,
    ]);
    expect(letterFor('kataar.report', off)).not.toBeNull();
  });

  it('is not sent to somebody who has none left', () => {
    expect(letterFor('holder.stopped', { ...stopped, holder: null })).toBeNull();
  });
});

describe('a mail to whoever waits for tickets', () => {
  it('says how many there are, that they are not held, and how to stop', () => {
    const letter = letterFor('waiter.places_back', { ...told, holder: null });
    expect(letter?.subject).toBe('Tickets are back: Opening Night');
    expect(letter?.text).toContain(
      '2 places are free right now: https://kataar.test/rang/events/e1',
    );
    expect(letter?.text).toContain('We cannot hold them for you');
    // After the #, where no server on the way writes it down
    expect(letter?.text).toContain('https://kataar.test/tickets/stop#c0de');
  });

  it('counts one as one', () => {
    expect(
      letterFor('waiter.places_back', {
        ...told,
        holder: null,
        waiter: { places: 1, stopCode: 'c0de' },
      })?.text,
    ).toContain('One place is free right now');
  });
});

describe('a mail about a report', () => {
  it.each(REPORT_ANSWERS)('answers whoever sent it, also with what we add: %s', (answer) => {
    const letter = letterFor('report.answered', {
      ...told,
      report: { ...told.report!, answer, answerText: 'We asked the venue.' },
    });
    expect(letter).toMatchObject({
      subject: 'Your report about Opening Night',
      text: expect.stringContaining('We asked the venue.'),
    });
  });

  it('tells us what to type next', () => {
    expect(letterFor('kataar.report', told)?.text).toContain('pnpm operator stop e1');
  });

  it('names the videos of the event, each with the way to take it down', () => {
    expect(letterFor('kataar.report', told)?.text).not.toContain('It shows');
    const text = letterFor('kataar.report', {
      ...told,
      videos: { ofEvent: true, greetings: [{ id: 'g1', performer: 'Asha' }] },
    })?.text;
    expect(text).toContain('It shows a video:\npnpm operator take-video e1');
    expect(text).toContain('It shows a greeting from Asha:\npnpm operator take-greeting e1 g1');
  });
});

describe('a mail about a new date', () => {
  const tickets = { tickets: 2, totalMinor: 299_900, currency: 'INR' };
  const move: NonNullable<MailContext['move']> = {
    startsAtBefore: new Date('2030-01-08T14:30:00.000Z'),
    returnBy: new Date('2030-01-12T06:30:00.000Z'),
    holder: tickets,
    returnable: tickets,
  };
  const moved = (change: Partial<typeof move> = {}, more: Partial<MailContext> = {}) =>
    letterFor('holder.moved', { ...told, move: { ...move, ...change }, ...more });

  it('tells the old and the new date, and how to get the money back until when', () => {
    const { subject, text } = moved()!;
    expect(subject).toBe('Opening Night has a new date');
    expect(text).toMatch(
      /It was: Tuesday,? 8 January 2030 at 8:00 pm\nIt is now: Tuesday,? 15 January 2030 at 8:00 pm\nRang Bhavan/i,
    );
    expect(text).toContain('Your 2 tickets are good for the new date');
    expect(text).toMatch(/Saturday,? 12 January 2030 at 12:00 pm/i);
    expect(text).toContain('all of your ₹2,999.00 back');
    expect(text).toContain('https://kataar.test/tickets');
    expect(text).toContain('https://kataar.test/rang/events/e1/calendar.ics');
  });

  it('speaks of a new time when the day is the same', () => {
    expect(moved({ startsAtBefore: new Date('2030-01-15T12:30:00.000Z') })?.subject).toBe(
      'Opening Night starts at a new time',
    );
  });

  it('promises no money for free tickets, and nothing any more once the time for it is over', () => {
    const free = { ...tickets, totalMinor: 0 };
    expect(moved({ holder: free, returnable: free })?.text).not.toMatch(/money|₹/);
    const late = moved({ returnable: null })?.text;
    expect(late).not.toContain('all of your');
    expect(late).toContain('Ask Rang Concerts: office@rang.test');
  });

  it('sends those who paid the organizer to the organizer, for that part alone', () => {
    const { text } = moved({ returnable: { tickets: 1, totalMinor: 103_436, currency: 'INR' } })!;
    expect(text).toContain('Your 2 tickets are good for the new date');
    expect(text).toContain('Give 1 ticket back in My tickets by');
    expect(text).toContain(
      'you get all of your ₹1,034.36 back. You paid Rang Concerts for 1 ticket more. Ask Rang Concerts: office@rang.test.',
    );
  });

  it('still tells the new date once Kataar has stopped the event, and calls nothing good', () => {
    const { event: off } = stopped;
    for (const letter of [
      moved({}, { event: off }),
      moved({ holder: null }, { event: off, hasPass: true }),
    ]) {
      const { text } = letter!;
      expect(text).toMatch(/It is now: Tuesday,? 15 January 2030/);
      expect(text).toContain('Please do not travel before we write to you');
      expect(text).not.toMatch(/ good |do not need to do anything/);
    }
  });

  it('tells those with a pass that it counts, and whom to ask', () => {
    const text = moved({ holder: null }, { hasPass: true })?.text;
    expect(text).toContain('Your pass is good for the new date too');
    expect(text).toContain('Ask Rang Concerts');
    expect(text).not.toContain('all of your');
  });

  it('is not sent to somebody who has nothing left, nor when the event is back at its old time or called off', () => {
    expect(moved({ holder: null })).toBeNull();
    expect(moved({ startsAtBefore: event.startsAt })).toBeNull();
    expect(moved({}, { event: { ...event, cancelled: true } })).toBeNull();
    expect(letterFor('holder.moved', told)).toBeNull();
  });

  it('sends whoever bought at the box office there, and to no page that they do not have', () => {
    const { text } = moved({ returnable: null }, { hasAccount: false })!;
    expect(text).toContain(
      'Your 2 tickets are good for the new date. You do not need to do anything.',
    );
    expect(text).toContain('Ask Rang Concerts: office@rang.test');
    expect(text).not.toContain('/tickets');
    for (const kind of ['holder.stopped', 'holder.goes_ahead'] as const) {
      const letter = letterFor(kind, {
        ...(kind === 'holder.stopped' ? stopped : told),
        hasAccount: false,
      });
      expect(letter?.text).toBeDefined();
      expect(letter?.text).not.toMatch(/\/tickets|not paid out/);
    }
  });
});

describe('one date of a series that is cancelled', () => {
  const off: MailContext = {
    ...told,
    event: { ...event, cancelled: true },
    holder: null,
    hasPass: true,
  };

  it('tells those with a pass which one, that the others stay, and whom to ask', () => {
    const { subject, text } = letterFor('holder.date_cancelled', off)!;
    expect(subject).toBe('Opening Night on 15 January is cancelled');
    expect(text).toMatch(/15 January 2030 at 8:00 pm\nRang Bhavan/i);
    expect(text).toContain('Your pass is good for all the other dates');
    expect(text).toContain('Ask Rang Concerts: office@rang.test');
    expect(text).not.toContain('₹');
  });

  it('is not sent to those who read it beside their money, to those without a pass, nor while it takes place', () => {
    expect(
      letterFor('holder.date_cancelled', {
        ...off,
        holder: { tickets: 2, totalMinor: 0, currency: 'INR' },
      }),
    ).toBeNull();
    expect(letterFor('holder.date_cancelled', { ...off, hasPass: false })).toBeNull();
    expect(letterFor('holder.date_cancelled', { ...off, event })).toBeNull();
  });

  it('sends nobody to a page that they do not have', () => {
    expect(letterFor('holder.date_cancelled', { ...off, hasAccount: false })?.text).not.toContain(
      '/tickets',
    );
  });
});
