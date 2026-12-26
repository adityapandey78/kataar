import { describe, expect, it } from 'vitest';
import {
  assertBatchOpenToBuyers,
  findBestBatch,
  findChangeableParts,
  changesToCheck,
  countOpenTickets,
} from '@/modules/inventory/domain/batches.js';
import type { Batch } from '@/modules/inventory/types/domain.js';
import { errorCode } from '@test/unit/domain-error.js';

const at = (hour: number) => new Date(Date.UTC(2027, 0, 1, hour));
const batch = (id: string, change: Partial<Batch> = {}): Batch => ({
  id,
  name: id,
  priceMinor: 100,
  opensAt: null,
  endsAt: null,
  fullAt: null,
  quantity: null,
  soldOut: false,
  hasLapsed: false,
  isHeld: false,
  ...change,
});
const [early, last] = [batch('Early bird', { quantity: 50 }), batch('Regular')];

describe('how many tickets of a type are on sale', () => {
  const FREE: Record<string, number> = { 'Early bird': 7, Second: 20 };
  const open = (batches: Batch[], hour = 1) =>
    countOpenTickets(batches, ({ id }) => FREE[id]!, at(hour));

  it.each<[string, Batch[], number]>([
    ['any, without batches', [], Infinity],
    ['any, when what follows is open too', [early, last], Infinity],
    [
      'those of the open one, when the next one waits',
      [early, batch('Regular', { opensAt: at(5) })],
      7,
    ],
    [
      'those of all that are open',
      [early, batch('Second', { quantity: 20 }), batch('Regular', { opensAt: at(5) })],
      27,
    ],
    [
      'none between two',
      [batch('Early bird', { quantity: 50, soldOut: true }), batch('Regular', { opensAt: at(5) })],
      0,
    ],
    [
      'none of one that has ended',
      [batch('Early bird', { quantity: 50, endsAt: at(1) }), batch('Regular', { opensAt: at(5) })],
      0,
    ],
  ])('is %s', (_what, batches, tickets) => {
    expect(open(batches)).toBe(tickets);
  });
});

describe('a batch that opens later', () => {
  const later = batch('Regular', { opensAt: at(5) });
  const over = (because: 'too_few' | 'sold_out', left: number) => [
    { id: 'e', name: 'Early bird', because, left },
  ];

  it('waits, and somebody who wants too many of the open one hears that instead', () => {
    expect(errorCode(() => assertBatchOpenToBuyers(later, over('sold_out', 0), at(4)))).toBe(
      'hold.between_batches',
    );
    expect(errorCode(() => assertBatchOpenToBuyers(later, over('too_few', 3), at(4)))).toBe(
      'hold.too_few_in_batch',
    );
    expect(errorCode(() => assertBatchOpenToBuyers(later, [], at(5)))).toBe('no-error');
  });
});

describe('what a type costs at best, before anything is locked', () => {
  const [second, regular] = [
    batch('Second', { quantity: 20, endsAt: at(6) }),
    batch('Regular', { priceMinor: 300 }),
  ];
  const best = (batches: Batch[], hour: number, isLastTry = false) => {
    const { batch: found, skippedBatches } = findBestBatch(batches, { now: at(hour), isLastTry });
    return [found.id, skippedBatches.map(({ id, because }) => `${id} ${because}`)];
  };

  it('is the first batch that is not over, and those before it say why they are', () => {
    expect(best([early, second, regular], 1)).toEqual(['Early bird', []]);
    expect(best([{ ...early, soldOut: true }, second, regular], 1)).toEqual([
      'Second',
      ['Early bird sold_out'],
    ]);
    expect(best([{ ...early, soldOut: true }, second, regular], 6)).toEqual([
      'Regular',
      ['Early bird sold_out', 'Second ended'],
    ]);
  });

  it('is a full one while tickets in holds that ran out can still be given back', () => {
    const lapsed = { ...early, soldOut: true, hasLapsed: true };
    expect(best([lapsed, regular], 1)).toEqual(['Early bird', []]);
    expect(best([lapsed, regular], 1, true)).toEqual(['Regular', ['Early bird sold_out']]);
  });
});

describe('what of a batch can still change', () => {
  const list = [
    batch('Early bird', { endsAt: at(10) }),
    batch('Second', { opensAt: at(12), endsAt: at(14) }),
    batch('Regular'),
  ].map((one) => ({ ...one, isTaken: false, hasBuyers: false }));
  const changed = (index: number, change: Partial<(typeof list)[number]>, of = list) =>
    of.with(index, { ...of[index]!, ...change });
  const taken = (index: number) => changed(index, { isTaken: true });

  it.each([
    [9, ['quantity_and_end', 'all', 'all']],
    [10, ['nothing', 'all', 'all']],
    [12, ['nothing', 'quantity_and_end', 'all']],
    [14, ['nothing', 'nothing', 'nothing']],
  ])('at %i:00: %s', (hour, changes) => {
    expect(findChangeableParts(list, null, at(hour))).toEqual(changes);
  });

  it('is all of it before sales open, and only its times once the door has sold tickets of it or of one behind it', () => {
    expect(findChangeableParts(list, at(10), at(9))).toEqual(['all', 'all', 'all']);
    expect(findChangeableParts(taken(1), at(10), at(9))).toEqual(['times', 'times', 'all']);
    expect(findChangeableParts(taken(2), null, at(9))).toEqual([
      'quantity_and_end',
      'times',
      'times',
    ]);
    expect(findChangeableParts(taken(2), null, at(11))).toEqual(['nothing', 'times', 'times']);
    expect(findChangeableParts([], null, at(9))).toEqual([]);
  });

  it('goes by the clock and not by the door, which can empty one before it opens', () => {
    const emptied = changed(1, { soldOut: true, isTaken: true });
    // The one behind it is on sale until a ticket comes back
    expect(findChangeableParts(emptied, null, at(11))).toEqual(['nothing', 'times', 'nothing']);
    expect(
      findChangeableParts(changed(0, { soldOut: true, isTaken: true }), at(10), at(9)),
    ).toEqual(['times', 'all', 'all']);
  });

  it('is the number and the end while buyers can have it or already do, and nothing once it is over', () => {
    const early = changed(0, { endsAt: null, quantity: 5 });
    const bought = { isTaken: true, hasBuyers: true };
    expect(findChangeableParts(early, null, at(13))).toEqual(['quantity_and_end', 'all', 'all']);
    expect(findChangeableParts(changed(1, bought, early), null, at(13))).toEqual([
      'quantity_and_end',
      'quantity_and_end',
      'all',
    ]);
    expect(findChangeableParts(early, null, at(14))).toEqual([
      'quantity_and_end',
      'nothing',
      'all',
    ]);
    expect(
      findChangeableParts(changed(0, { ...bought, soldOut: true }, early), null, at(13)),
    ).toEqual(['nothing', 'quantity_and_end', 'all']);
  });

  it('is nothing for the last batch once it is on sale or bought, because it has no number and no end', () => {
    expect(findChangeableParts(list, null, at(14))).toEqual(['nothing', 'nothing', 'nothing']);
    const lastIsBought = changed(
      2,
      { isTaken: true, hasBuyers: true },
      changed(0, { endsAt: null, quantity: 5 }),
    );
    expect(findChangeableParts(lastIsBought, null, at(13))).toEqual([
      'quantity_and_end',
      'times',
      'nothing',
    ]);
  });
});

describe('what of changed batches has to be looked at', () => {
  const ended = {
    name: 'Early bird',
    priceMinor: 100,
    opensAt: null,
    endsAt: at(4),
    quantity: null,
  };

  it('is not an end that nobody has changed, and nothing is asked of batches that are gone', () => {
    const saved = [
      { ...ended, mayChange: 'quantity_and_end' as const },
      { ...ended, mayChange: 'all' as const },
    ];
    expect(changesToCheck(saved, [ended])).toEqual(['nothing', 'all']);
    expect(changesToCheck(saved, [{ ...ended, endsAt: at(5) }])).toEqual([
      'quantity_and_end',
      'all',
    ]);
  });
});
