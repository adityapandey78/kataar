import { describe, expect, it } from 'vitest';
import type { EventDetails, SeatMap } from '@/common/types/event';
import {
  carryToOtherDate,
  EMPTY_SELECTION,
  fewerPlacesNotice,
  limitToAvailable,
  selectionLostNotice,
  formatReachedLimit,
  formatTicketLimits,
  setQuantity,
  summarize,
  takenPlacesNotice,
  countTickets,
  toggleSeat,
  removeTakenSeats,
} from '@/modules/event/helpers/selection';

const section = {
  gateId: null,
  capacity: 10,
  ticketTypeId: 'entry',
  ticketType: 'Entry',
  bookingFeeMinor: 0,
  currency: 'INR',
};
const event: EventDetails = {
  id: 'e',
  seriesId: null,
  isPass: false,
  endIsGuess: false,
  level: null,
  included: [],
  notIncluded: [],
  bring: [],
  weather: null,
  openingHours: null,
  setting: null,
  forChildren: null,
  name: 'Opening Night',
  poster: null,
  startsAt: '2030-01-15T14:30:00.000Z',
  endsAt: null,
  doorsAt: null,
  status: 'on_sale',
  stopped: false,
  cancelled: false,
  category: 'music',
  type: null,
  video: null,
  greetings: [],
  description: null,
  minAge: null,
  languages: [],
  terms: null,
  performers: [],
  sponsors: [],
  seller: null,
  salesOpenAt: null,
  nextTicketsAt: null,
  batches: [],
  now: '2027-01-01T00:00:00.000Z',
  waitingRoom: false,
  hasMap: true,
  maxTicketsPerHold: 3,
  maxTicketsPerPerson: null,
  venue: {
    name: 'Rang Bhavan',
    city: null,
    timezone: 'Asia/Kolkata',
    address: null,
    coordinates: null,
    gates: [],
  },
  sections: [
    { ...section, id: 'stalls', name: 'Stalls', kind: 'reserved', priceMinor: 250_000 },
    { ...section, id: 'floor', name: 'Floor', kind: 'general_admission', priceMinor: 99_900 },
  ],
};
const seatMap: SeatMap = {
  seatCount: 10,
  stage: null,
  sections: [
    {
      id: 'stalls',
      placement: null,
      rows: [
        { label: 'A', firstIndex: 0, seats: 5 },
        { label: 'B', firstIndex: 5, seats: 5 },
      ],
    },
  ],
};

const seats = (...indexes: number[]) => ({ ...EMPTY_SELECTION, seats: new Set(indexes) });

describe('selection', () => {
  it('adds and removes a seat', () => {
    const picked = toggleSeat(EMPTY_SELECTION, 6, 3);
    expect([...picked.seats]).toEqual([6]);
    expect(countTickets(toggleSeat(picked, 6, 3))).toBe(0);
  });

  it('never goes over the event limit, counting seats and standing places together', () => {
    const twoStanding = setQuantity(EMPTY_SELECTION, 'floor', 2, 3);
    const full = toggleSeat(twoStanding, 0, 3);
    expect(toggleSeat(full, 1, 3)).toBe(full);
    expect(setQuantity(full, 'floor', 9, 3).quantities.floor).toBe(2);
    expect(setQuantity(full, 'floor', -1, 3).quantities.floor).toBe(0);
  });

  it('drops seats someone else took', () => {
    const picked = toggleSeat(toggleSeat(EMPTY_SELECTION, 1, 3), 2, 3);
    expect([...(removeTakenSeats(picked, (index) => index !== 1)?.seats ?? [])]).toEqual([2]);
    expect(removeTakenSeats(picked, () => true)).toBeNull();
  });

  it('names the seats that somebody else took, as the buy bar does', () => {
    const picked = seats(1, 2, 6);
    expect(takenPlacesNotice(picked, seats(1, 2), seatMap)).toMatchObject({
      title: 'Seat B2 has been taken',
      text: expect.stringMatching(/^Your other 2 places are still picked\. Choose another one\./),
    });
    expect(takenPlacesNotice(picked, seats(2), seatMap)).toMatchObject({
      title: 'Seats A2 and B2 are taken',
      text: expect.stringMatching(/^Your other place is still picked\. Choose others\./),
    });
    expect(takenPlacesNotice(picked, seats(), seatMap)).toMatchObject({
      title: '3 of your seats are taken',
      text: expect.stringMatching(/^Nothing is picked now\. Choose others\./),
    });
  });

  it('counts standing places that are gone as well, once somebody is back from signing in', () => {
    const before = { seats: new Set([1, 6]), quantities: { floor: 3 } };
    expect(
      takenPlacesNotice(before, { seats: new Set([1]), quantities: { floor: 1 } }, seatMap),
    ).toMatchObject({
      title: '3 of your 5 places are taken',
      text: expect.stringMatching(/^Your other 2 places are still picked\. Choose others\./),
    });
    expect(
      takenPlacesNotice(
        { seats: new Set(), quantities: { floor: 2 } },
        { seats: new Set(), quantities: { floor: 1 } },
        seatMap,
      ),
    ).toMatchObject({
      title: '1 of your 2 places is taken',
      text: expect.stringMatching(/Choose another one\./),
    });
  });

  it('says that nobody keeps what was picked when it can no longer be held', () => {
    expect(selectionLostNotice(1).text).toBe(
      'The place you picked was not held, so others can take it.',
    );
    expect(selectionLostNotice(3).text).toBe(
      'The 3 places you picked were not held, so others can take them.',
    );
  });

  it('says how to change seats at the limit', () => {
    expect(formatReachedLimit(1, false)).toBe(
      'That is the limit of 1 ticket. Remove it to change seats.',
    );
    expect(formatReachedLimit(4, false)).toBe(
      'That is the limit of 4 tickets. Remove one to change seats.',
    );
    expect(formatReachedLimit(4, true)).toBe(
      'That is the limit of 4 tickets. Remove one to change seats. Standing places count too.',
    );
  });

  it.each([
    [10, null, 'Up to 10 tickets each time.'],
    [1, null, 'Up to 1 ticket each time.'],
    [4, 10, 'Up to 4 tickets each time, and no more than 10 per person.'],
    [4, 4, 'Up to 4 tickets per person.'],
    [1, 1, 'Up to 1 ticket per person.'],
  ])(
    'says how many of them one order and one person can have: %s and %s',
    (maxTicketsPerHold, maxTicketsPerPerson, words) => {
      expect(formatTicketLimits({ maxTicketsPerHold, maxTicketsPerPerson })).toBe(words);
    },
  );

  it('names and prices what is picked', () => {
    const picked = setQuantity(toggleSeat(EMPTY_SELECTION, 6, 3), 'floor', 1, 3);
    expect(summarize(picked, event, seatMap)).toEqual({
      lines: [
        { section: 'Stalls', seat: { row: 'B', number: 2 } },
        { section: 'Floor', seat: null },
      ],
      count: 2,
      totalMinor: 349_900,
      currency: 'INR',
    });
  });
});

describe('what was picked for one date, on another', () => {
  const isFree = (index: number) => index !== 4;
  const left = { floor: 2 };
  const picked = { seats: new Set([3, 4]), quantities: { floor: 3 } };

  it('stays, up to what that one has left', () => {
    expect(limitToAvailable(picked, { isFree, left })).toEqual({
      seats: new Set([3]),
      quantities: { floor: 2 },
    });
    expect(
      limitToAvailable({ seats: new Set([3]), quantities: { floor: 2 } }, { isFree, left }),
    ).toBeNull();
    // Another venue has other sections
    expect(
      limitToAvailable({ seats: new Set(), quantities: { balcony: 1 } }, { isFree, left }),
    ).toEqual({
      seats: new Set(),
      quantities: { balcony: 0 },
    });
  });

  it('goes along to the same sections, and not to another venue whose seats have the same numbers', () => {
    const at = (...ids: string[]) => ({
      sections: ids.map((id) => ({ id }) as EventDetails['sections'][number]),
    });
    expect(carryToOtherDate(picked, at('stalls', 'floor'), at('floor', 'stalls'))).toBe(picked);
    expect(carryToOtherDate(picked, at('stalls', 'floor'), at('stalls', 'balcony'))).toBe(
      EMPTY_SELECTION,
    );
    expect(carryToOtherDate(picked, at('stalls'), at('stalls', 'floor'))).toBe(EMPTY_SELECTION);
  });

  it('says how much of it is still picked', () => {
    expect(fewerPlacesNotice(5, 3, 'Sat 9 Jan')).toMatchObject({
      title: 'Sat 9 Jan has fewer places left',
      text: '3 of your 5 places are still picked. Choose others, or another date.',
    });
    expect(fewerPlacesNotice(2, 1, 'Sat 9 Jan').text).toBe(
      '1 of your 2 places is still picked. Choose others, or another date.',
    );
    expect(fewerPlacesNotice(2, 0, 'Sat 9 Jan').text).toBe(
      'What you picked is not free on this date, so nothing is picked now. Choose others, or another date.',
    );
  });
});
