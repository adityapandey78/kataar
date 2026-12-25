import { describe, expect, it } from 'vitest';
import { placesLeft } from '@/modules/event/helpers/places-left';

const rows = [{ label: 'A', firstIndex: 0, seats: 8 }];
const availability = { seats: Uint8Array.of(0b11100000), places: { floor: 40 }, fullBatches: [] };
const stalls = { id: 'stalls', kind: 'reserved' as const };
const floor = { id: 'floor', kind: 'general_admission' as const };

describe('places left in a section', () => {
  it('counts free seats once both the map and the live numbers are here', () => {
    expect(placesLeft(stalls, { availability, rows, mapFailed: false, live: true })).toEqual({
      left: 3,
      coming: false,
    });
    expect(
      placesLeft(floor, { availability, rows: undefined, mapFailed: false, live: true }),
    ).toEqual({ left: 40, coming: false });
  });

  it('is on its way while something is still loading', () => {
    expect(
      placesLeft(floor, { availability: null, rows: undefined, mapFailed: false, live: null }),
    ).toEqual({ left: null, coming: true });
    expect(
      placesLeft(stalls, { availability, rows: undefined, mapFailed: false, live: true }),
    ).toEqual({ left: null, coming: true });
  });

  it('stops promising a number that does not come for now', () => {
    expect(
      placesLeft(floor, { availability: null, rows: undefined, mapFailed: false, live: false }),
    ).toEqual({ left: null, coming: false });
    expect(
      placesLeft(stalls, { availability, rows: undefined, mapFailed: true, live: true }),
    ).toEqual({ left: null, coming: false });
  });
});
