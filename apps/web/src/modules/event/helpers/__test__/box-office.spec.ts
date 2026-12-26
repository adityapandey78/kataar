import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '@/common/services/api';
import type { EventDetails, EventSection } from '@/common/types/event';
import { withCurrentBatches, toBatchLists } from '@/modules/event/helpers/batches';
import {
  toBoxOfficePrices,
  createInitialSelection,
  netTakings,
  mayBeSold,
  soldMessages,
  formatPayment,
  appendDigit,
} from '@/modules/event/helpers/box-office';
import { sellAtDoor } from '@/modules/event/services/box-office-api';
import type { HeldTickets } from '@/modules/event/types/helpers';

const section = (id: string, kind: EventSection['kind']) =>
  ({
    id,
    kind,
    name: id,
    ticketType: id,
    priceMinor: 50_000,
    currency: 'INR',
    capacity: 100,
  }) as EventSection;
const held: HeldTickets = {
  id: '0197-abc7f3a91c2',
  expiresAt: '2027-01-15T14:00:00.000Z',
  totalMinor: 100_000,
  currency: 'INR',
  lines: [
    { section: 'Floor', seat: null },
    { section: 'Floor', seat: null },
  ],
};

describe('the number keys at the box office', () => {
  const type = (keys: string, most: number) =>
    [...keys].reduce((before, key) => appendDigit(before, key, most), '');
  it.each([
    ['4', 10, '4'],
    ['10', 10, '10'],
    // Eleven cannot be sold at once, so it is a new number
    ['11', 10, '1'],
    ['25', 10, '5'],
    ['12', 20, '12'],
    // Neither can nine, so nothing changes
    ['39', 4, '3'],
    ['20', 10, '0'],
  ])('make of %s, with %i at most, %s', (keys, most, number) => {
    expect(type(keys, most)).toBe(number);
  });
});

describe('the price at the door', () => {
  it("is the organizer's, without the booking fee that buyers pay in the store", () => {
    const { sections } = toBoxOfficePrices({
      sections: [
        { ...section('Floor', 'general_admission'), priceMinor: 51_770, bookingFeeMinor: 1_770 },
      ],
      batches: [] as EventDetails['batches'],
    } as EventDetails);
    expect(sections).toMatchObject([{ priceMinor: 50_000, bookingFeeMinor: 0 }]);
  });

  describe('of tickets in batches', () => {
    const now = Date.parse('2027-01-01T10:00:00.000Z');
    const batch = (
      id: string,
      priceMinor: number,
      more: Partial<EventDetails['batches'][number]> = {},
    ) => ({
      id,
      name: id,
      ticketTypeId: 't',
      opensAt: null,
      endsAt: null,
      quantity: null,
      soldOut: false,
      priceMinor: priceMinor + 100,
      bookingFeeMinor: 100,
      ...more,
    });
    const event = {
      salesOpenAt: '2027-01-05T10:00:00.000Z',
      venue: { timezone: 'Asia/Kolkata' },
      sections: [
        { ...section('Floor', 'general_admission'), ticketTypeId: 't', bookingFeeMinor: 100 },
      ],
      batches: [
        batch('Early bird', 50_000, { quantity: 10 }),
        batch('Second', 70_000, {
          opensAt: '2027-01-08T10:00:00.000Z',
          endsAt: '2027-01-09T10:00:00.000Z',
        }),
        batch('Regular', 90_000, { opensAt: '2027-01-10T10:00:00.000Z' }),
      ],
    } as unknown as EventDetails;
    const atDoor = (at: number, full: string[]) => {
      const door = withCurrentBatches(toBoxOfficePrices(event), at, full);
      return {
        price: door.sections[0]!.priceMinor,
        batch: toBatchLists(door, at)[0]!.lines.find(({ phase }) => phase === 'open')?.name,
      };
    };

    it('is that of the first batch that is not over, also before it opens', () => {
      expect(atDoor(now, [])).toEqual({ price: 50_000, batch: 'Early bird' });
      expect(atDoor(now, ['Early bird'])).toEqual({ price: 70_000, batch: 'Second' });
      expect(atDoor(Date.parse('2027-01-09T10:00:00.000Z'), ['Early bird'])).toEqual({
        price: 90_000,
        batch: 'Regular',
      });
    });
  });
});

describe('where a sale begins', () => {
  it('is one ticket when there is one kind of place, and none that somebody may overlook when there are more', () => {
    expect(
      createInitialSelection({
        sections: [section('Floor', 'general_admission')],
        maxTicketsPerHold: 10,
      }).quantities,
    ).toEqual({ Floor: 1 });
    expect(
      createInitialSelection({
        sections: [section('Gold', 'general_admission'), section('Silver', 'general_admission')],
        maxTicketsPerHold: 10,
      }).quantities,
    ).toEqual({});
    expect(
      createInitialSelection({ sections: [section('Stalls', 'reserved')], maxTicketsPerHold: 10 })
        .seats.size,
    ).toBe(0);
  });
});

describe('what is said of a sale', () => {
  it('names the money and the way it was paid', () => {
    expect(formatPayment(held, 'cash')).toBe('₹1,000, cash');
    expect(formatPayment(held, 'upi')).toBe('₹1,000, UPI');
    expect(formatPayment(held, 'free')).toBe('Free');
    const { success } = soldMessages(held, 'asha@example.test');
    expect(typeof success === 'function' && success('cash')).toMatchObject({
      text: 'Sold: 2 tickets, ₹1,000, cash',
      screenReaderText: expect.stringMatching(
        /Order 7F3A91C2\. The ticket goes to asha@example\.test\.$/,
      ),
    });
  });

  it('counts out of the till what was given back', () => {
    expect(
      netTakings({
        paidBy: 'cash',
        currency: 'INR',
        orders: 0,
        tickets: 0,
        soldMinor: 0,
        returnedMinor: 50_000,
      }),
    ).toBe(-50_000);
  });
});

describe('a sale whose answer is lost', () => {
  const lost = new NetworkError(true);
  const refused = (status: number, code: string | null = null) => new ApiError(status, code, 'No.');
  afterEach(() => vi.unstubAllGlobals());

  it('is asked for again, and was paid as the first try has said', async () => {
    const answers = [
      Promise.reject(new TypeError('Failed to fetch')),
      Promise.resolve(Response.json({ id: 'b', paidBy: 'cash' })),
    ];
    const asked = vi.fn<(request: Request) => Promise<Response>>(() => answers.shift()!);
    vi.stubGlobal('fetch', asked);
    const sale = { paidBy: 'upi', buyerName: '', buyerEmail: null } as const;
    await expect(sellAtDoor('h1', sale)).rejects.toBeInstanceOf(NetworkError);
    await expect(sellAtDoor('h1', sale)).resolves.toBe('cash');
    // The API alone knows: nothing is looked up, and nothing is guessed from it
    expect(asked.mock.calls.map(([{ method }]) => method)).toEqual(['POST', 'POST']);
  });

  it('may have happened until the API says no to the sale itself', () => {
    for (const failure of [lost, refused(502)]) {
      expect([mayBeSold(failure, false), mayBeSold(failure, true)]).toEqual([true, true]);
    }
    // Neither says anything about the try before it
    for (const failure of [
      refused(401),
      refused(403),
      refused(429),
      refused(409, 'busy.retry'),
      refused(503, 'service.busy'),
    ]) {
      expect([mayBeSold(failure, false), mayBeSold(failure, true)]).toEqual([false, true]);
    }
    for (const failure of [
      refused(400),
      refused(409, 'hold.not_active'),
      refused(422, 'hold.expired'),
    ]) {
      expect(mayBeSold(failure, true)).toBe(false);
    }
  });
});
