import { describe, expect, it } from 'vitest';
import type { EventDetails } from '@/common/types/event';
import {
  withCurrentBatches,
  getShownBatchIds,
  toBatchLists,
  priceIncreaseNotice,
  findNextPriceChange,
  describeNextTickets,
  formatOpening,
  findEndedBatches,
} from '@/modules/event/helpers/batches';

/** On the clock of Pune, on Friday 8 January 2027. */
const at = (time: string) => `2027-01-08T${time}:00.000+05:30`;
const now = (time: string) => Date.parse(at(time));

type Batch = EventDetails['batches'][number];
const batch = (name: string, priceMinor: number, more: Partial<Batch> = {}): Batch => ({
  id: name,
  ticketTypeId: 'floor',
  name,
  priceMinor,
  bookingFeeMinor: 0,
  opensAt: null,
  endsAt: null,
  quantity: null,
  soldOut: false,
  ...more,
});
const section = {
  id: 's',
  name: 'Floor',
  kind: 'general_admission' as const,
  capacity: 1_000,
  gateId: null,
  ticketTypeId: 'floor',
  ticketType: 'Floor',
  priceMinor: 199_900,
  bookingFeeMinor: 0,
  currency: 'INR',
};
const event = {
  salesOpenAt: null,
  nextTicketsAt: null,
  venue: { timezone: 'Asia/Kolkata' },
  sections: [section],
  batches: [
    batch('Early bird', 199_900, { quantity: 500, endsAt: at('09:00') }),
    batch('Second release', 249_900, { quantity: 500, opensAt: at('10:00') }),
    batch('Regular', 279_900),
  ],
} as unknown as EventDetails;

describe('the prices of a page that stands open', () => {
  const pricedAt = (time: string, full: string[] | null = null) => {
    const { sections, nextTicketsAt } = withCurrentBatches(event, now(time), full);
    return [sections[0]!.priceMinor, nextTicketsAt];
  };

  it('follow the clock, and the count of tickets', () => {
    expect(pricedAt('08:59')).toEqual([199_900, null]);
    expect(pricedAt('09:00')).toEqual([249_900, at('10:00')]);
    expect(pricedAt('10:00')).toEqual([249_900, null]);
    expect(pricedAt('08:00', ['Early bird'])).toEqual([249_900, at('10:00')]);
    expect(pricedAt('10:00', ['Early bird', 'Second release'])).toEqual([279_900, null]);
  });

  it('believe the event as well while the live connection is down, or what was asked for since would be overruled', () => {
    const asked = {
      ...event,
      batches: [{ ...event.batches[0]!, soldOut: true }, ...event.batches.slice(1)],
    };
    const price = (full: string[], isLive: boolean) =>
      withCurrentBatches(asked, now('08:00'), full, isLive).sections[0]!.priceMinor;
    expect(price([], false)).toBe(249_900);
    // Tickets may have come back since, and the connection is the first to say so
    expect(price([], true)).toBe(199_900);
    expect(
      withCurrentBatches(event, now('08:00'), ['Early bird'], false).sections[0]!.priceMinor,
    ).toBe(249_900);
  });

  it('wait for nothing while another ticket is on sale, or before sales open', () => {
    const other = {
      ...event,
      sections: [section, { ...section, id: 'b', ticketTypeId: 'balcony', priceMinor: 500_000 }],
    };
    expect(withCurrentBatches(other, now('09:30'), null)).toMatchObject({
      nextTicketsAt: null,
      sections: [{ priceMinor: 249_900 }, { priceMinor: 500_000 }],
    });
    expect(
      withCurrentBatches({ ...event, salesOpenAt: at('09:45') }, now('09:30'), null).nextTicketsAt,
    ).toBeNull();
  });

  it('change next when a batch ends or opens', () => {
    expect(findNextPriceChange(event, now('08:00'))).toBe(now('09:00'));
    expect(findNextPriceChange(event, now('09:00'))).toBe(now('10:00'));
    expect(findNextPriceChange(event, now('10:00'))).toBeNull();
    expect(
      findNextPriceChange({ ...event, batches: [], salesOpenAt: at('12:00') }, now('10:00')),
    ).toBeNull();
  });
});

describe('the list of batches', () => {
  const states = (time: string, change: Partial<EventDetails> = {}) =>
    toBatchLists({ ...event, ...change }, now(time))[0]!.lines.map(({ state, phase }) => [
      state,
      phase,
    ]);

  it('says of each when it sells', () => {
    expect(states('08:00')).toEqual([
      ['On sale now, 500 tickets, until Fri 8 Jan, 9:00 am', 'open'],
      ['From Fri 8 Jan, 10:00 am, 500 tickets', 'ahead'],
      ['After Second release', 'ahead'],
    ]);
    expect(states('09:30').map(([, is]) => is)).toEqual(['over', 'ahead', 'ahead']);
    expect(
      states('10:00', {
        batches: [{ ...event.batches[0]!, endsAt: null, soldOut: true }, ...event.batches.slice(1)],
      })[0],
    ).toEqual(['Sold out', 'over']);
  });

  it('is there before sales open', () => {
    expect(states('08:00', { salesOpenAt: at('08:30') })[0]).toEqual([
      'When sales open, 500 tickets, until Fri 8 Jan, 9:00 am',
      'ahead',
    ]);
  });
});

describe('what the page says', () => {
  it('names the next tickets between two batches, and the sales before the first', () => {
    expect(formatOpening(event, at('10:00'))).toBe('Next tickets Fri 8 Jan, 10:00 am');
    expect(describeNextTickets(event, at('10:00'), now('09:30'))).toBe(
      'The next 500 tickets open then. ',
    );
    const before = { ...event, salesOpenAt: at('08:30') };
    expect(formatOpening(before, at('08:30'))).toBe('Sales open Fri 8 Jan, 8:30 am');
    expect(describeNextTickets(before, at('08:30'), now('08:00'))).toBe('');
  });

  it('asks before somebody pays more than they saw', () => {
    const asked = {
      count: 4,
      previousTotalMinor: 799_600,
      seenBatchIds: getShownBatchIds(event, now('08:00')),
    };
    const change = (because: 'ended' | 'sold_out' | 'too_few', left = 0) => ({
      totalMinor: 1_119_600,
      currency: 'INR',
      over: [
        { id: 'Long ago', name: 'Long ago', because: 'ended' as const, left: 0 },
        { id: 'Early bird', name: 'Early bird', because, left },
      ],
    });
    expect(priceIncreaseNotice(change('sold_out'), asked)).toEqual({
      title: 'Early bird has just sold out',
      text: '4 tickets are ₹11,196 now, not ₹7,996. Nothing is held yet.',
    });
    expect(priceIncreaseNotice(change('ended'), asked).title).toBe('Early bird has just ended');
    expect(priceIncreaseNotice(change('too_few', 3), asked)).toEqual({
      title: 'Early bird has only 3 left for one order',
      text: '4 tickets are ₹11,196 now, not ₹7,996. Nothing is held yet. Choose 3 or fewer for the old price.',
    });
    expect(
      priceIncreaseNotice({ ...change('ended'), over: [] }, { ...asked, count: 1 }).title,
    ).toBe('The price has changed');
  });

  it('says the same when the page saw it happen', () => {
    const seen = getShownBatchIds(event, now('08:00'));
    expect(
      findEndedBatches(withCurrentBatches(event, now('08:00'), ['Early bird']), seen, now('08:00')),
    ).toEqual([{ id: 'Early bird', name: 'Early bird', because: 'sold_out', left: 0 }]);
    expect(findEndedBatches(event, seen, now('09:00'))).toMatchObject([{ because: 'ended' }]);
    expect(findEndedBatches(event, seen, now('08:30'))).toEqual([]);
  });
});
