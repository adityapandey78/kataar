import { describe, expect, it } from 'vitest';
import { findShowsOnSale, showState, stateLabel } from '@/common/helpers/show-state';

const now = '2027-01-10T12:00:00.000Z';
const show = {
  status: 'on_sale' as const,
  startsAt: '2027-01-16T15:30:00.000Z',
  endsAt: null,
  salesEndAt: null,
  capacity: 60,
  held: 0,
  available: 40,
  soldLastHour: 0,
  salesOpenAt: null,
  stoppedBecause: null,
  cancelledAt: null,
  venue: { name: 'Hall', timezone: 'Asia/Kolkata' },
};
/** Since yesterday, until tomorrow. */
const running = { startsAt: '2027-01-09T12:00:00.000Z', endsAt: '2027-01-11T12:00:00.000Z' };

describe('show state', () => {
  it.each([
    [{ status: 'draft' as const, startsAt: '2027-01-01T00:00:00.000Z' }, 'Draft'],
    [{ startsAt: '2027-01-09T23:00:00.000Z' }, 'Over'],
    [{ startsAt: '2027-01-10T01:00:00.000Z' }, 'Started'],
    [{ startsAt: now }, 'Started'],
    [{ startsAt: now, status: 'closed' as const }, 'Started'],
    [{ ...running, salesEndAt: running.endsAt }, 'On sale'],
    [{ ...running, salesEndAt: running.endsAt, status: 'closed' as const }, 'Sales closed'],
    [running, 'Started'],
    [{ salesEndAt: now }, 'Sales closed'],
    [{ ...running, endsAt: '2027-01-09T23:59:00.000Z' }, 'Over'],
    [{ status: 'closed' as const, available: 0 }, 'Sales closed'],
    [{ status: 'closed' as const, stoppedBecause: 'We are asking the venue.' }, 'Sales stopped'],
    [{ status: 'closed' as const, salesOpenAt: '2027-01-12T06:30:00.000Z' }, 'Sales closed'],
    [{ salesOpenAt: '2027-01-12T06:30:00.000Z', available: 0 }, 'Opens 12 Jan, 12 noon'],
    [{ status: 'closed' as const, cancelledAt: now }, 'Cancelled'],
    [
      {
        status: 'closed' as const,
        cancelledAt: now,
        stoppedBecause: 'We are asking the venue.',
        startsAt: '2027-01-01T00:00:00.000Z',
      },
      'Cancelled',
    ],
    [{ salesOpenAt: now }, 'On sale'],
    [{ available: 0 }, 'Sold out'],
    [{ available: 0, held: 6 }, 'All taken, 6 being paid for'],
    [{ available: 6 }, '6 left'],
    [{ available: 7 }, 'On sale'],
  ])('%o is "%s"', (change, label) => {
    const changed = { ...show, ...change };
    expect(stateLabel(showState(changed, now), changed)).toBe(label);
  });

  it('lists running sales, the busiest first, and never a draft or a show that is over', () => {
    const shows = [
      { ...show, id: 'quiet' },
      { ...show, id: 'paying', held: 2 },
      { ...show, id: 'busy', soldLastHour: 9 },
      { ...show, id: 'draft', status: 'draft' as const, soldLastHour: 9 },
      { ...show, id: 'box office before the opening', salesOpenAt: '2027-01-12T06:30:00.000Z' },
      {
        ...show,
        id: 'cancelled while somebody pays',
        status: 'closed' as const,
        cancelledAt: now,
        held: 2,
      },
      { ...show, id: 'over', startsAt: '2027-01-01T00:00:00.000Z', soldLastHour: 9 },
    ];
    expect(findShowsOnSale(shows, now).map(({ id }) => id)).toEqual(['busy', 'paying']);
  });
});
