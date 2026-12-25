import { describe, expect, it } from 'vitest';
import { howSoon, sortShows } from '@/common/helpers/my-shows';
import { stillMatters } from '@/modules/tickets/helpers/refund-words';

const now = Date.parse('2027-01-10T12:00:00.000Z');
const ticket = (
  show: string,
  startsAt: string,
  status: 'valid' | 'cancelled' = 'valid',
  endsAt: string | null = null,
) => ({
  id: `${show}-${status}`,
  bookingId: show,
  status,
  ticketType: 'Gold',
  section: 'Stalls',
  seat: null,
  gate: null,
  event: {
    id: show,
    name: show,
    startsAt,
    endsAt,
    endIsGuess: false,
    doorsAt: null,
    category: 'music' as const,
    type: null,
    isPass: false,
    cancelled: false,
    bring: [],
    openingHours: null,
    venue: 'Rang Bhavan',
    city: null,
    address: null,
    coordinates: null,
    timezone: 'Asia/Kolkata',
  },
  moved: null,
  store: { name: 'Rang Bhavan', slug: 'rang-bhavan' },
});

describe('my shows', () => {
  it('puts what is next first, and what is over or cancelled away', () => {
    const { coming, gone } = sortShows(
      [
        ticket('later', '2027-02-01T12:00:00.000Z'),
        ticket('running', '2027-01-10T09:00:00.000Z'),
        ticket('running', '2027-01-10T09:00:00.000Z', 'cancelled'),
        ticket('festival', '2027-01-08T09:00:00.000Z', 'valid', '2027-01-10T02:00:00.000Z'),
        ticket('refunded', '2027-02-01T12:00:00.000Z', 'cancelled'),
        ticket('over', '2027-01-01T12:00:00.000Z'),
      ],
      now,
    );
    expect(coming.map(({ event }) => event.name)).toEqual(['running', 'festival', 'later']);
    expect(coming[0]!.tickets).toHaveLength(2);
    expect(gone.map(({ event }) => event.name)).toEqual(['refunded', 'over']);
  });

  it('lets nothing that has run for days hide what is on today', () => {
    const exhibition = ticket(
      'exhibition',
      '2027-01-01T06:00:00.000Z',
      'valid',
      '2027-02-14T12:00:00.000Z',
    );
    const party = ticket('party', '2027-01-10T17:30:00.000Z', 'valid', '2027-01-10T23:00:00.000Z');
    const order = (at: string) =>
      sortShows(
        [exhibition, party, ticket('tonight', '2027-01-11T14:00:00.000Z')],
        Date.parse(at),
      ).coming.map(({ event }) => event.name);
    expect(order('2027-01-10T12:00:00.000Z')).toEqual(['party', 'exhibition', 'tonight']);
    expect(order('2027-01-10T20:00:00.000Z')).toEqual(['party', 'exhibition', 'tonight']); // half past one in the night of the party
    expect(order('2027-01-11T06:00:00.000Z')).toEqual(['tonight', 'exhibition', 'party']);
  });

  it.each([
    ['2027-01-10T11:00:00.000Z', 'It is on'],
    ['2027-01-10T15:00:00.000Z', 'Today'],
    ['2027-01-10T19:00:00.000Z', 'Tomorrow'], // half past midnight in Mumbai
    ['2027-01-19T12:00:00.000Z', 'In 9 days'],
    ['2027-01-31T12:00:00.000Z', 'In 3 weeks'],
  ])('a show at %s is "%s"', (startsAt, words) => {
    expect(howSoon(startsAt, now, 'Asia/Kolkata')).toBe(words);
  });

  it('forgets a refund a month after it arrived, and never one that did not', () => {
    const updatedAt = '2026-11-01T00:00:00.000Z';
    expect(stillMatters({ status: 'succeeded', updatedAt }, now)).toBe(false);
    expect(stillMatters({ status: 'failed', updatedAt }, now)).toBe(true);
  });
});
