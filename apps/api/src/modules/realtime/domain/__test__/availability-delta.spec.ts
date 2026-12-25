import { array, assert as fcAssert, boolean, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { applyDelta, type AvailabilityState } from '@kataar/shared';
import { deltaBetween, packSeats } from '@/modules/realtime/domain/availability-delta.js';

const state = (
  seats: string,
  places: Record<string, number> = {},
  fullBatches: string[] = [],
): AvailabilityState => ({ seats: packSeats(seats), places, fullBatches });

describe('packSeats', () => {
  it('puts seat 0 in the highest bit of the first byte, as Valkey SETBIT does', () => {
    expect([...packSeats('1000000001')]).toEqual([0b1000_0000, 0b0100_0000]);
  });
});

describe('deltaBetween', () => {
  it('names the seats that were taken and freed, and the standing sections whose count moved', () => {
    expect(deltaBetween(state('1100', { a: 5, b: 9 }), state('1010', { a: 3, b: 9 }))).toEqual({
      taken: [1],
      freed: [2],
      places: { a: 3 },
    });
  });

  it('names every batch that is full, when one more is or one has tickets again', () => {
    expect(deltaBetween(state('1', {}, ['a']), state('1', {}, ['a', 'b']))).toEqual({
      taken: [],
      freed: [],
      places: {},
      fullBatches: ['a', 'b'],
    });
    const delta = deltaBetween(state('1', {}, ['a']), state('1'))!;
    expect(delta.fullBatches).toEqual([]);
    expect(applyDelta(state('1', {}, ['a']), delta).fullBatches).toEqual([]);
  });

  it('is null when nothing changed, so viewers are sent nothing', () => {
    expect(deltaBetween(state('101', { a: 1 }, ['b']), state('101', { a: 1 }, ['b']))).toBeNull();
  });

  it('brings any earlier state exactly to the later one', () => {
    fcAssert(
      property(array(boolean()), array(boolean()), (left, right) => {
        const length = Math.min(left.length, right.length);
        const bits = (values: boolean[]) => values.slice(0, length).map(Number).join('');
        const [before, after] = [state(bits(left)), state(bits(right))];
        const delta = deltaBetween(before, after);
        expect(applyDelta(before, delta ?? { taken: [], freed: [], places: {} })).toEqual({
          ...after,
          seats: new Uint8Array(after.seats),
        });
      }),
    );
  });
});
