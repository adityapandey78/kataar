import { describe, expect, it } from 'vitest';
import { getPlacesLeft } from '@/modules/event/helpers/places-left';

const rows = [{ label: 'A', firstIndex: 0, seats: 8 }];
const availability = { seats: Uint8Array.of(0b11100000), places: { floor: 40 }, fullBatches: [] };
const stalls = { id: 'stalls', kind: 'reserved' as const };
const floor = { id: 'floor', kind: 'general_admission' as const };

describe('places left in a section', () => {
  it('counts free seats once both the map and the live numbers are here', () => {
    expect(getPlacesLeft(stalls, { availability, rows, hasMapFailed: false, live: true })).toEqual({
      left: 3,
      isLoading: false,
    });
    expect(
      getPlacesLeft(floor, { availability, rows: undefined, hasMapFailed: false, live: true }),
    ).toEqual({ left: 40, isLoading: false });
  });

  it('is on its way while something is still loading', () => {
    expect(
      getPlacesLeft(floor, {
        availability: null,
        rows: undefined,
        hasMapFailed: false,
        live: null,
      }),
    ).toEqual({ left: null, isLoading: true });
    expect(
      getPlacesLeft(stalls, { availability, rows: undefined, hasMapFailed: false, live: true }),
    ).toEqual({ left: null, isLoading: true });
  });

  it('stops promising a number that does not come for now', () => {
    expect(
      getPlacesLeft(floor, {
        availability: null,
        rows: undefined,
        hasMapFailed: false,
        live: false,
      }),
    ).toEqual({ left: null, isLoading: false });
    expect(
      getPlacesLeft(stalls, { availability, rows: undefined, hasMapFailed: true, live: true }),
    ).toEqual({ left: null, isLoading: false });
  });
});
