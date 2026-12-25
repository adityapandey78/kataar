import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  currentOpening as openingWith,
  openingForAdmission,
  salesWindowsOf,
} from '@/modules/inventory/domain/sales-windows.js';
import type { CountedBatch } from '@/modules/inventory/types/domain.js';

const at = (hour: number) => new Date(Date.UTC(2027, 0, 1, hour));
const orNull = (hour: number | null) => (hour === null ? null : at(hour));
const batch = (
  opens: number | null,
  ends: number | null,
  full: number | null = null,
  isHeld = false,
): CountedBatch => ({ opensAt: orNull(opens), endsAt: orNull(ends), fullAt: orNull(full), isHeld });
const HOLD_MS = 8 * 60_000;
const openingAt = (salesOpenAt: Date | null, types: CountedBatch[][], now: Date) =>
  openingWith(salesOpenAt, types, now, HOLD_MS);

describe('when an event sells something', () => {
  it('is all the time without batches', () => {
    expect(openingAt(at(1), [[]], at(5))).toEqual({ at: at(1), isFirst: true });
    expect(openingAt(null, [[]], at(5))).toEqual({ at: null, isFirst: true });
  });

  it('opens again after a time in which nothing was on sale', () => {
    const types = [[batch(null, 4), batch(8, null)]];
    expect(openingAt(at(1), types, at(3))).toEqual({ at: at(1), isFirst: true });
    expect(openingAt(at(1), types, at(4))).toEqual({ at: at(8), isFirst: false });
    expect(openingAt(at(1), types, at(9))).toEqual({ at: at(8), isFirst: false });
  });

  it('does not open again while another ticket type goes on', () => {
    expect(openingAt(at(1), [[batch(null, 4), batch(8, null)], []], at(9))).toEqual({
      at: at(1),
      isFirst: true,
    });
    expect(
      openingAt(
        at(1),
        [
          [batch(null, 4), batch(8, null)],
          [batch(3, 8), batch(12, null)],
        ],
        at(13),
      ),
    ).toEqual({ at: at(1), isFirst: true });
  });

  it('does not open again for a batch that follows at once', () => {
    expect(openingAt(at(1), [[batch(null, 4), batch(2, null)]], at(9))).toEqual({
      at: at(1),
      isFirst: true,
    });
  });

  it('opens again after a batch whose tickets went before its end', () => {
    const types = [[batch(null, 6, 3), batch(8, null)]];
    expect(openingAt(at(1), types, at(4))).toEqual({ at: at(8), isFirst: false });
    expect(openingAt(at(1), [[batch(null, null, 3), batch(null, null)]], at(4))).toEqual({
      at: at(1),
      isFirst: true,
    });
  });

  it('waits for tickets of a full batch that are only held, until the next opening is one hold time away', () => {
    const types = [[batch(null, null, 3, true), batch(8, null)]];
    const before = (minutes: number) => new Date(at(8).getTime() - minutes * 60_000);
    expect(openingAt(at(1), types, at(4))).toEqual({ at: at(1), isFirst: true });
    expect(openingAt(at(1), types, before(8.01))).toEqual({ at: at(1), isFirst: true });
    expect(openingAt(at(1), types, before(8))).toEqual({ at: at(8), isFirst: false });
    // Also when the opening is there and somebody has still not paid
    expect(openingAt(at(1), types, at(8))).toEqual({ at: at(8), isFirst: false });
    expect(openingAt(at(1), types, at(9))).toEqual({ at: at(8), isFirst: false });
    expect(openingAt(at(1), [[batch(null, null, 3), batch(8, null)]], at(4))).toEqual({
      at: at(8),
      isFirst: false,
    });
  });

  it('does not open again after a pause that is too short for the gate to hear of', () => {
    const soldOutAhead = (seconds: number) => [
      [
        { ...batch(null, null), fullAt: new Date(at(8).getTime() - seconds * 1000) },
        batch(8, null),
      ],
    ];
    expect(openingAt(at(1), soldOutAhead(10), at(8))).toEqual({ at: at(1), isFirst: true });
    expect(openingAt(at(1), soldOutAhead(11), at(8))).toEqual({ at: at(8), isFirst: false });
  });

  it('waits for the first batch when that opens later than sales', () => {
    expect(openingAt(at(1), [[batch(3, null)]], at(2))).toEqual({ at: at(3), isFirst: true });
  });

  it('is at every moment what the batches one by one say', () => {
    const list = fc
      .array(fc.tuple(fc.option(fc.nat(20)), fc.option(fc.nat(20)), fc.option(fc.nat(20))), {
        maxLength: 4,
      })
      .map((times) => [...times.map((one) => batch(...one)), batch(null, null)]);
    fc.assert(
      fc.property(
        fc.array(fc.oneof(list, fc.constant<CountedBatch[]>([])), { minLength: 1, maxLength: 3 }),
        fc.nat(20),
        fc.nat(22),
        (types, opens, hour) => {
          const now = at(hour);
          // The plain rule: the first batch that is not over, once it and those ahead of it let it open
          const sells = types.some((batches) => {
            if (now < at(opens)) {
              return false;
            }
            const current = batches.find(({ endsAt, fullAt }) =>
              [endsAt, fullAt].every((over) => !over || over > now),
            );
            return !current || !current.opensAt || current.opensAt <= now;
          });
          const inside = salesWindowsOf(at(opens), types).some(
            ({ from, to }) => from <= now.getTime() && now.getTime() < to,
          );
          expect(inside).toBe(sells);
        },
      ),
    );
  });
});

const openingFor = (types: CountedBatch[][], hour: number) =>
  openingForAdmission({ salesOpenAt: at(1), holdTtlSeconds: 480 }, types, at(hour));

describe('the opening that a turn has to be from', () => {
  it('is that of the event without batches', () => {
    expect(openingFor([], 5)).toEqual(at(1));
  });

  it('is that of a later batch from the moment it opens, and not before', () => {
    const types = [[batch(null, 4), batch(8, null)]];
    expect(openingFor(types, 6)).toEqual(at(1));
    expect(openingFor(types, 8)).toEqual(at(8));
  });
});
