import { describe, expect, it } from 'vitest';
import { withCurrentPrice, currentBatch, isBatchOpen } from '../batches.ts';
import { toBuyerPrice } from '../booking-fee.ts';

const at = (hour: string) => new Date(`2027-01-15T${hour}:00Z`);

describe('which batch sells', () => {
  const early = {
    name: 'Early bird',
    opensAt: null,
    endsAt: '2027-01-15T10:00:00Z',
    soldOut: false,
  };
  const second = {
    name: 'Second release',
    opensAt: at('12:00'),
    endsAt: at('14:00'),
    soldOut: false,
  };
  const rest = { name: 'Regular', opensAt: null, endsAt: null, soldOut: false };
  const all = [early, second, rest];

  it.each([
    ['09:59', 'Early bird', true],
    ['10:00', 'Second release', false],
    ['11:59', 'Second release', false],
    ['12:00', 'Second release', true],
    ['14:00', 'Regular', true],
  ])('at %s it is %s, open: %s', (time, name, isOpen) => {
    const batch = currentBatch(all, at(time));
    expect(batch?.name).toBe(name);
    expect(isBatchOpen(batch!, at(time))).toBe(isOpen);
  });

  it('is the next one as soon as its tickets are gone, also before that opens', () => {
    const [gone, soldOut] = [
      { ...early, soldOut: true },
      { ...second, soldOut: true },
    ];
    expect(currentBatch([gone, second, rest], at('09:00'))).toBe(second);
    expect(isBatchOpen(second, at('09:00'))).toBe(false);
    expect(currentBatch([gone, soldOut, rest], at('09:00'))).toBe(rest);
  });

  it('is none for a ticket type without batches', () => {
    expect(currentBatch([], at('10:00'))).toBeUndefined();
  });

  it('gives a section its price, and one without batches keeps its own', () => {
    const floor = { name: 'Floor', priceMinor: 300 };
    const priced = all.map((batch, index) => ({ ...batch, priceMinor: 100 * (index + 1) }));
    expect(
      ['09:59', '10:00', '14:00'].map(
        (time) => withCurrentPrice(floor, priced, at(time)).priceMinor,
      ),
    ).toEqual([100, 200, 300]);
    expect(withCurrentPrice(floor, [], at('09:00'))).toEqual(floor);
  });

  it('gives a buyer the booking fee of the batch with its price, and an organizer neither', () => {
    const [cheap, dear] = [toBuyerPrice(100_000), toBuyerPrice(250_000)];
    expect(
      withCurrentPrice(
        { name: 'Floor', ...dear },
        [
          { ...early, ...cheap },
          { ...rest, ...dear },
        ],
        at('09:00'),
      ),
    ).toEqual({ name: 'Floor', priceMinor: 103_540, bookingFeeMinor: 3_540 });
    expect(
      withCurrentPrice({ priceMinor: 300 }, [{ ...early, priceMinor: 100 }], at('09:00')),
    ).toEqual({
      priceMinor: 100,
    });
  });
});
