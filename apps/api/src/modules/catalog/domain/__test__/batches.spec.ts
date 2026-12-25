import { describe, expect, it } from 'vitest';
import type { BatchChange, TicketBatch } from '@kataar/shared';
import {
  assertBatchesFit,
  assertBatchesFitNewSalesEnd,
  assertPlacesLeftForLastBatch,
  validateBatches,
} from '@/modules/catalog/domain/batches.js';
import { errorCode } from '@test/unit/domain-error.js';

const day = (n: number) => new Date(Date.UTC(2027, 0, n));
const sales = { opensAt: day(1), endsAt: day(20) };
const batch = (
  name: string,
  priceMinor: number,
  change: Partial<TicketBatch> = {},
): TicketBatch => ({ name, priceMinor, opensAt: null, endsAt: null, quantity: null, ...change });
const early = (change: Partial<TicketBatch> = {}) =>
  batch('Early bird', 1_999, { endsAt: day(5), ...change });
const rest = (change: Partial<TicketBatch> = {}) => batch('Regular', 2_799, change);
const check = (batches: TicketBatch[], priceMinor = 2_799) =>
  errorCode(() => validateBatches({ name: 'Floor', priceMinor }, batches, sales));

describe('a list of batches', () => {
  it.each<[string, TicketBatch[]]>([
    ['nothing', []],
    ['one that opens later than the event', [rest({ opensAt: day(3) })]],
    ['one after the other', [early(), rest()]],
    ['a pause between two', [early(), rest({ opensAt: day(8) })]],
    [
      'one that may open before the end of the one ahead of it',
      [early(), rest({ opensAt: day(4) })],
    ],
    ['the same price twice', [early({ priceMinor: 2_799 }), rest()]],
    [
      'one that is over when its tickets are gone',
      [early({ endsAt: null, quantity: 100 }), rest()],
    ],
    ['a free one first', [early({ priceMinor: 0 }), rest()]],
  ])('can have %s', (_what, batches) => {
    expect(check(batches)).toBe('no-error');
  });

  it.each<[string, TicketBatch[], string]>([
    ['a price that falls', [early({ priceMinor: 2_800 }), rest()], 'batch.price_falls'],
    ['a price below zero', [early({ priceMinor: -1 }), rest()], 'batch.invalid_price'],
    ['a fraction of a paisa', [early({ priceMinor: 10.5 }), rest()], 'batch.invalid_price'],
    ['the same name twice', [early(), rest({ name: 'early BIRD' })], 'batch.duplicate_name'],
    ['one that never ends before another', [early({ endsAt: null }), rest()], 'batch.never_over'],
    ['an end of the last one', [early(), rest({ endsAt: day(9) })], 'batch.last_ends'],
    ['a number for the last one', [early(), rest({ quantity: 100 })], 'batch.last_has_number'],
    [
      'another price than its type at the end',
      [early(), rest({ priceMinor: 3_000 })],
      'batch.last_price',
    ],
    [
      'one that opens before the one ahead of it',
      [early({ opensAt: day(3) }), rest({ opensAt: day(2) })],
      'batch.out_of_order',
    ],
    [
      'one that ends when it opens',
      [early({ opensAt: day(5) }), rest()],
      'batch.over_before_it_opens',
    ],
    [
      'one that ends before the one ahead of it opens',
      [early({ opensAt: day(4) }), batch('Second', 2_000, { endsAt: day(3) }), rest()],
      'batch.over_before_it_opens',
    ],
    [
      'one that ends with the one ahead of it',
      [early(), batch('Second', 2_000, { endsAt: day(5) }), rest()],
      'batch.over_before_it_opens',
    ],
    [
      'one that is over when sales open',
      [early({ endsAt: day(1) }), rest()],
      'batch.ends_before_sales',
    ],
    [
      'one that opens when sales have ended',
      [early(), rest({ opensAt: day(20) })],
      'batch.after_sales',
    ],
    ['one that goes on after sales', [early({ endsAt: day(21) }), rest()], 'batch.after_sales'],
  ])('cannot have %s', (_what, batches, code) => {
    expect(check(batches)).toBe(code);
  });
});

it.each<[number | null, string]>([
  [99, 'no-error'],
  [100, 'batch.too_many'],
  [null, 'no-error'],
])('leaves something of 100 places for the last batch: %s are asked for', (quantity, code) => {
  expect(
    errorCode(() =>
      assertPlacesLeftForLastBatch(
        { name: 'Floor', sectionIds: ['a', 'b'] },
        [early({ quantity }), rest()],
        ['a', 'b', 'c'].map((id) => ({ id, capacity: 60 })),
        [{ sectionId: 'b', places: 40 }],
      ),
    ),
  ).toBe(code);
});

describe('batches of an event whose sales end earlier than they did', () => {
  const follow = (unopened: TicketBatch[], now = day(1)) =>
    errorCode(() =>
      assertBatchesFitNewSalesEnd(
        unopened.map((one) => ({ ...one, ticketType: 'Floor' })),
        { salesEndAt: day(9), isPass: false },
        now,
      ),
    );

  it('that have not opened must open and end before that, as when it was put on sale', () => {
    expect(follow([rest({ opensAt: day(8) })])).toBe('no-error');
    expect(follow([rest({ opensAt: day(9) })])).toBe('batch.cannot_follow');
    expect(follow([early({ endsAt: day(9) }), rest()])).toBe('batch.cannot_follow');
    expect(follow([early({ endsAt: null, quantity: 10 }), rest()])).toBe('no-error');
  });

  it("are in nobody's way once those sales are over", () => {
    expect(follow([rest({ opensAt: day(9) })], day(9))).toBe('no-error');
  });

  it('stay in the list when they have opened, for whoever changes those behind them', () => {
    const list = [early({ endsAt: day(21) }), rest()];
    const change = (...changes: BatchChange[]) =>
      errorCode(() => validateBatches({ name: 'Floor', priceMinor: 2_799 }, list, sales, changes));
    expect(change()).toBe('batch.after_sales');
    expect(change('times', 'times')).toBe('batch.after_sales');
    expect(change('nothing', 'all')).toBe('no-error');
  });

  it('hold up nothing behind them that has no other way out: one with a number can sell out before its end, and one whose tickets are sold cannot get a number', () => {
    const second = batch('Second', 2_000, { endsAt: day(4) });
    const behind = (first: TicketBatch, ...changes: BatchChange[]) =>
      errorCode(() =>
        validateBatches(
          { name: 'Floor', priceMinor: 2_799 },
          [first, second, rest()],
          sales,
          changes,
        ),
      );
    const never = 'batch.over_before_it_opens';
    expect(behind(early(), 'nothing', 'all', 'all')).toBe(never);
    expect(behind(early({ quantity: 10 }), 'nothing', 'all', 'all')).toBe('no-error');
    expect(behind(early(), 'nothing', 'times', 'times')).toBe('no-error');
    expect(behind(early({ quantity: 10 }), 'times', 'times', 'all')).toBe(never);
  });
});

describe('the batches of a draft, some time after they were typed', () => {
  const types = [{ name: 'Floor', priceMinor: 2_799, batches: [early(), rest()] }];
  const times = (salesOpenAt: Date | null) => ({
    startsAt: day(20),
    endsAt: null,
    doorsAt: null,
    salesOpenAt,
    salesEndAt: null,
  });
  const fit = (now: Date, salesOpenAt: Date | null = null) =>
    errorCode(() => assertBatchesFit(types, times(salesOpenAt), now));

  it('fit until the first of them is over', () => {
    expect(fit(day(4))).toBe('no-error');
    expect(fit(day(5))).toBe('batch.ends_before_sales');
    // An opening that has passed is no better than none
    expect(fit(day(6), day(2))).toBe('batch.ends_before_sales');
    expect(fit(day(2), day(6))).toBe('batch.ends_before_sales');
  });
});
