import { describe, expect, it } from 'vitest';
import type { EventDetails, SeatMap } from '@/common/types/event';
import { EMPTY_SELECTION, setQuantity, summarize, takenInWords, ticketCount, toggleSeat, withoutTakenSeats } from '@/modules/event/helpers/selection';

const section = { capacity: 10, ticketType: 'Entry', currency: 'INR' };
const event: EventDetails = {
  id: 'e',
  name: 'Opening Night',
  startsAt: '2030-01-15T14:30:00.000Z',
  status: 'on_sale',
  category: 'music',
  description: null,
  salesOpenAt: null,
  now: '2027-01-01T00:00:00.000Z',
  waitingRoom: false,
  hasMap: true,
  maxTicketsPerHold: 3,
  venue: { name: 'Rang Bhavan', city: null, timezone: 'Asia/Kolkata' },
  sections: [
    { ...section, id: 'stalls', name: 'Stalls', kind: 'reserved', priceMinor: 250_000 },
    { ...section, id: 'floor', name: 'Floor', kind: 'general_admission', priceMinor: 99_900 },
  ],
};
const seatMap: SeatMap = {
  seatCount: 10,
  stage: null,
  sections: [{ id: 'stalls', placement: null, rows: [{ label: 'A', firstIndex: 0, seats: 5 }, { label: 'B', firstIndex: 5, seats: 5 }] }],
};

const seats = (...indexes: number[]) => ({ ...EMPTY_SELECTION, seats: new Set(indexes) });

describe('selection', () => {
  it('adds and removes a seat', () => {
    const picked = toggleSeat(EMPTY_SELECTION, 6, 3);
    expect([...picked.seats]).toEqual([6]);
    expect(ticketCount(toggleSeat(picked, 6, 3))).toBe(0);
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
    expect([...(withoutTakenSeats(picked, (index) => index !== 1)?.seats ?? [])]).toEqual([2]);
    expect(withoutTakenSeats(picked, () => true)).toBeNull();
  });

  it('names the seats that somebody else took, as the buy bar does', () => {
    const picked = seats(1, 2, 6);
    expect(takenInWords(picked, seats(1, 2), seatMap)).toBe('Seat B2 has been taken. Choose another.');
    expect(takenInWords(picked, seats(2), seatMap)).toBe('Seats A2 and B2 have been taken. Choose others.');
    expect(takenInWords(picked, seats(), seatMap)).toBe('3 of your seats have been taken. Choose others.');
  });

  it('names and prices what is picked', () => {
    const picked = setQuantity(toggleSeat(EMPTY_SELECTION, 6, 3), 'floor', 1, 3);
    expect(summarize(picked, event, seatMap)).toEqual({
      lines: [{ section: 'Stalls', seat: { row: 'B', number: 2 } }, { section: 'Floor', seat: null }],
      count: 2,
      totalMinor: 349_900,
      currency: 'INR',
    });
  });
});
