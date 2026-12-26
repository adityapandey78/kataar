import { describe, expect, it } from 'vitest';
import {
  cancelQuestion,
  refundProgressText,
  cancelPassFirstText,
  retryRefundsLabel,
} from '@/modules/shows/helpers/cancel-text';
import type { Cancellation } from '@/modules/shows/types/services';

const show = {
  name: 'Sunrise Trek',
  startsAt: '2027-01-16T00:30:00.000Z',
  seriesId: null,
  isPass: false,
  venue: { name: 'Fort', timezone: 'Asia/Kolkata' },
};
const date = { ...show, seriesId: 's1' };
const about = (more: Partial<Cancellation> = {}): Cancellation => ({
  cancelledAt: null,
  people: 42,
  passHolders: 0,
  passFirst: null,
  refunds: { total: 40, refunded: 0, underway: 0, refused: 0 },
  outside: { count: 0, totalMinor: 0, currency: null, orders: [] },
  ...more,
});

describe('the question before an event is cancelled', () => {
  it('says whom it reaches, and for a date that the others go on', () => {
    expect(cancelQuestion(date, about())).toEqual({
      title: 'Cancel Sat 16 Jan, 6:00 am?',
      body: '42 people get an email now and all their money back. The other dates stay as they are. This cannot be undone.',
    });
    expect(cancelQuestion(show, about({ people: 1 }))).toEqual({
      title: 'Cancel Sunrise Trek?',
      body: '1 person gets an email now and all their money back. This cannot be undone.',
    });
  });

  it('promises no money that nobody has paid', () => {
    const free = { total: 0, refunded: 0, underway: 0, refused: 0 };
    expect(cancelQuestion(show, about({ refunds: free })).body).toBe(
      '42 people get an email now. This cannot be undone.',
    );
    expect(cancelQuestion(show, about({ people: 0, refunds: free })).body).toBe(
      'Nobody whom we can write to has a ticket. This cannot be undone.',
    );
  });

  it('says what it leaves to the organizer: box office sales and passes', () => {
    const { body } = cancelQuestion(
      date,
      about({
        passHolders: 3,
        outside: { count: 2, totalMinor: 180_000, currency: 'INR', orders: [] },
      }),
    );
    // Whoever left an address at the box office gets the email, and no money from us
    expect(body).toContain(
      '42 people get an email now. Whoever paid through Kataar gets all of it back.',
    );
    expect(body).toContain(
      '₹1,800 of 2 orders was not paid through Kataar, so you give that back yourself.',
    );
    expect(body).toContain(
      '3 people with a pass for all dates keep it and get nothing back for this date. We tell them by email too.',
    );
    expect(cancelQuestion(date, about({ passHolders: 1 })).body).toContain(
      '1 person with a pass for all dates keeps it and gets nothing back for this date. We tell them by email too.',
    );
  });

  it('treats the pass of a series as an event of its own', () => {
    expect(cancelQuestion({ ...date, isPass: true }, about())).toMatchObject({
      title: 'Cancel Sunrise Trek?',
      body: expect.not.stringContaining('other dates'),
    });
  });
});

describe('the last date, while its pass still stands', () => {
  it('says why the pass goes first, and that somebody has to come back', () => {
    expect(cancelPassFirstText(3)).toBe(
      'This is the last date that is not cancelled, and 3 people have a pass for all dates. Cancel the pass first, so that they get their money back too. Then come back and cancel this date.',
    );
    expect(cancelPassFirstText(1)).toContain('and 1 person has a pass for all dates.');
    expect(cancelPassFirstText(0)).toBe(
      'This is the last date that is not cancelled, and there is still a pass for all dates. Cancel the pass first. Then come back and cancel this date.',
    );
  });
});

describe('how far the refunds are', () => {
  it.each([
    [
      { total: 0, refunded: 0, underway: 0, refused: 0 },
      'Nobody had paid through Kataar, so there is no money to send back.',
    ],
    [
      { total: 60, refunded: 12, underway: 48, refused: 0 },
      '12 of 60 orders are refunded. 48 are underway. It goes on without you, so you can close this page.',
    ],
    [
      { total: 60, refunded: 56, underway: 0, refused: 4 },
      '56 of 60 orders are refunded. 4 were refused by the payment company, and need you.',
    ],
    [
      { total: 60, refunded: 60, underway: 0, refused: 0 },
      'All 60 orders are refunded. Banks usually take 5 to 7 working days to show it.',
    ],
    [
      { total: 1, refunded: 1, underway: 0, refused: 0 },
      'The order is refunded. Banks usually take 5 to 7 working days to show it.',
    ],
  ])('%o: %s', (refunds, words) => {
    expect(refundProgressText(refunds)).toBe(words);
  });

  it('tries all refused ones again with one button', () => {
    expect([1, 12, 1_200].map(retryRefundsLabel)).toEqual([
      'Try the refused one again',
      'Try the 12 refused ones again',
      'Try the 1,200 refused ones again',
    ]);
  });
});
