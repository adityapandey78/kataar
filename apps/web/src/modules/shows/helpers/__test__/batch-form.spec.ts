import { describe, expect, it } from 'vitest';
import type { BatchChange } from '@kataar/shared';
import {
  batchErrors,
  batchesInWords,
  batchesToSend,
  edited,
  firstRows,
  lessInWords,
  rowsFrom,
  sameBatches,
  under,
  withRow,
} from '@/modules/shows/helpers/batch-form';
import type { AroundBatches, BatchRow } from '@/modules/shows/types/helpers';

const timezone = 'Asia/Kolkata';
const at = (day: string, time: string) => Date.parse(`2027-01-${day}T${time}:00+05:30`);
const around: AroundBatches = {
  lastPriceMinor: 279_900,
  places: 1_000,
  timezone,
  salesOpen: at('03', '10:00'),
  salesEnd: at('10', '19:00'),
  now: at('01', '10:00'),
};

const [first, last] = firstRows() as [BatchRow, BatchRow];
const early: BatchRow = { ...first, price: '1,999', quantity: '500' };
const second: BatchRow = {
  ...first,
  key: 2,
  name: 'Second release',
  price: '2499',
  quantity: '',
  opensLater: true,
  opensDate: '2027-01-05',
  opensTime: '10:00',
  ends: true,
  endsDate: '2027-01-07',
  endsTime: '09:00',
};
const rows = [early, second, last];
const wrong = (changed: Partial<BatchRow>, of = 0, given: Partial<AroundBatches> = {}) =>
  batchErrors(
    rows.map((row, index) => (index === of ? { ...row, ...changed } : row)),
    { ...around, ...given },
  );

describe('whether a colleague has changed the batches', () => {
  const batch = {
    name: 'Early bird',
    priceMinor: 199_900,
    opensAt: null,
    endsAt: '2027-01-03T04:30:00.000Z',
    quantity: 500,
  };

  it('is seen in anything that an organizer sets, however a moment is written', () => {
    expect(sameBatches([batch], [{ ...batch, endsAt: '2027-01-03T10:00:00+05:30' }])).toBe(true);
    // What has been sold in the meantime is no change
    expect(sameBatches([batch], [Object.assign({ sold: 3, mayChange: 'times' }, batch)])).toBe(
      true,
    );
    for (const changed of [
      { name: 'Early' },
      { priceMinor: 1 },
      { opensAt: batch.endsAt },
      { endsAt: null },
      { quantity: null },
    ]) {
      expect(sameBatches([batch], [{ ...batch, ...changed }])).toBe(false);
    }
    expect(sameBatches([batch], [batch, batch])).toBe(false);
  });
});

describe('a form that stands open while tickets sell', () => {
  const list = (...changes: BatchChange[]) =>
    ['Early bird', 'Second release', 'Regular'].map((name, index) => ({
      name,
      priceMinor: index,
      opensAt: null,
      endsAt: null,
      quantity: null,
      mayChange: changes[index]!,
    }));
  const less = (...changes: BatchChange[]) =>
    lessInWords(list('nothing', 'all', 'all'), list(...changes));
  const again = 'Press Cancel to see the batches as they are now, then change them again.';

  it('cannot be saved once less can change than when it was opened, and says of which batch', () => {
    expect(less('nothing', 'nothing', 'all')).toBe(
      `Second release has opened or ended meanwhile. ${again}`,
    );
    expect(less('nothing', 'nothing', 'nothing')).toBe(
      `Second release and Regular have opened or ended meanwhile. ${again}`,
    );
    expect(less('nothing', 'quantity_and_end', 'all')).toBe(
      `Second release is on sale by now, so only its number of tickets and its end can change. ${again}`,
    );
    expect(less('nothing', 'times', 'all')).toBe(
      `Only the times of Second release can change by now. ${again}`,
    );
    expect(less('nothing', 'times', 'nothing')).toBe(
      `Regular has opened or ended meanwhile. Only the times of Second release can change by now. ${again}`,
    );
  });

  it('can be saved as long as nothing is lost, and what a colleague has changed is another matter', () => {
    expect(less('nothing', 'all', 'all')).toBeNull();
    expect(less('times', 'all', 'all')).toBeNull();
    expect(
      lessInWords(list('nothing', 'all', 'all'), list('nothing', 'nothing', 'all').slice(1)),
    ).toBeNull();
  });
});

describe('the batches of a ticket in the form', () => {
  it('start with an early one and the rest, and a new one comes between them', () => {
    expect(firstRows().map(({ name }) => name)).toEqual(['Early bird', 'Regular']);
    const three = withRow(firstRows());
    expect(three.map(({ name }) => name)).toEqual(['Early bird', '', 'Regular']);
    expect(new Set(three.map(({ key }) => key)).size).toBe(3);
  });

  it('go to the API and come back as they were typed', () => {
    expect(batchErrors(rows, around)).toEqual({});
    const sent = batchesToSend(rows, 279_900, timezone);
    expect(sent).toEqual([
      { name: 'Early bird', priceMinor: 199_900, opensAt: null, endsAt: null, quantity: 500 },
      {
        name: 'Second release',
        priceMinor: 249_900,
        opensAt: '2027-01-05T04:30:00.000Z',
        endsAt: '2027-01-07T03:30:00.000Z',
        quantity: null,
      },
      { name: 'Regular', priceMinor: 279_900, opensAt: null, endsAt: null, quantity: null },
    ]);
    expect(batchesToSend(rowsFrom(sent, timezone), 279_900, timezone)).toEqual(sent);
    expect(batchesInWords(sent, timezone)).toBe(
      'Early bird: ₹1,999, 500 tickets. Then Second release: ₹2,499, from Tue 5 Jan, 10:00 am, until Thu 7 Jan, 9:00 am. Then Regular: ₹2,799.',
    );
  });

  it.each<[string, Partial<BatchRow>, number, string]>([
    ['a name', { name: ' ' }, 0, '0.name'],
    ['a name of its own', { name: 'early BIRD' }, 1, '2.name'],
    ['a price', { price: '' }, 0, '0.price'],
    ['a price that is one', { price: 'free' }, 0, '0.price'],
    ['a price that does not fall', { price: '1000' }, 1, '2.price'],
    ['a number or an end', { quantity: '' }, 0, '0.quantity'],
    ['a whole number', { quantity: '12.5' }, 0, '0.quantity'],
    ['fewer tickets than there are places', { quantity: '1000' }, 0, '0.quantity'],
    ['a day to open', { opensDate: null }, 1, '2.opensDate'],
    ['a time to end', { endsTime: null }, 1, '2.endsTime'],
    [
      'an opening that is to come',
      { opensDate: '2027-01-01', opensTime: '09:00' },
      1,
      '2.opensTime',
    ],
    ['an end after its opening', { endsDate: '2027-01-05' }, 1, '2.endsTime'],
    [
      'an end while tickets are sold',
      { endsDate: '2027-01-10', endsTime: '20:00' },
      1,
      '2.endsTime',
    ],
  ])('need %s', (_, changed, of, field) => {
    expect(Object.keys(wrong(changed, of))).toEqual([field]);
  });

  it('count together, and leave some for the last one', () => {
    expect(wrong({ quantity: '600' }, 1)).toEqual({
      '2.quantity':
        'That is 1,100 tickets in batches, and there are 1,000 places. Leave some for the last batch.',
    });
  });

  it('end after sales have opened, and never cost more than the last one', () => {
    expect(wrong({ quantity: '', ends: true, endsDate: '2027-01-03', endsTime: '09:00' })).toEqual({
      '0.endsTime': 'It ends before sales open.',
    });
    expect(Object.keys(wrong({}, 0, { lastPriceMinor: 200_000 }))).toEqual(['1.price']);
  });

  it('are not wrong once their time has come', () => {
    const now = at('08', '10:00');
    expect(Object.keys(wrong({}, 0, { now }))).toEqual(['2.opensTime', '2.endsTime']);
    expect(wrong({}, 0, { now, changes: ['nothing', 'nothing', 'all'] })).toEqual({});
    // Nor when the event has moved to an earlier day since, and sales end before the second one was to
    const salesEnd = at('06', '19:00');
    expect(
      Object.keys(
        wrong({}, 0, { now: at('05', '09:00'), changes: ['nothing', 'all', 'all'], salesEnd }),
      ),
    ).toEqual(['2.endsTime']);
    expect(
      wrong({}, 0, { now: at('05', '11:00'), changes: ['nothing', 'nothing', 'all'], salesEnd }),
    ).toEqual({});
  });

  it('are never wrong where nobody can see it, and those that have opened hold up nothing that has no other way out', () => {
    const over = { quantity: '', ends: true, endsDate: '2027-01-02', endsTime: '10:00' };
    expect(Object.keys(wrong(over))).toEqual(['0.endsTime']);
    expect(wrong(over, 0, { changes: ['nothing', 'all', 'all'] })).toEqual({});
    const long = { quantity: '', ends: true, endsDate: '2027-01-08', endsTime: '10:00' };
    expect(Object.keys(wrong(long, 0, { changes: ['nothing', 'all', 'all'] }))).toEqual([
      '2.endsTime',
    ]);
    expect(wrong(long, 0, { changes: ['nothing', 'times', 'times'] })).toEqual({});
    expect(wrong({ ...long, quantity: '5' }, 0, { changes: ['nothing', 'all', 'all'] })).toEqual(
      {},
    );
    // Of one that keeps all but its times, only those are typed
    const emptied = {
      name: '',
      price: '',
      quantity: '',
      ends: true,
      endsDate: '2027-01-02',
      endsTime: '10:00',
    };
    expect(Object.keys(wrong(emptied, 0, { changes: ['times', 'all', 'all'] }))).toEqual([
      '0.endsTime',
    ]);
  });

  describe('while buyers can have them', () => {
    const endsAt = at('04', '10:00');
    const onSale = { ...early, ends: true, endsDate: '2027-01-04', endsTime: '10:00' };
    const now = at('03', '12:00');
    const errorsOf = (changed: Partial<BatchRow>, saved = { taken: 20, endsAt }) =>
      batchErrors([{ ...onSale, ...changed }, second, last], {
        ...around,
        now,
        changes: ['quantity_and_end', 'all', 'all'],
        onSale: new Map([[0, saved]]),
      });

    it('have at least as many tickets as are taken', () => {
      expect(errorsOf({ quantity: '20' })).toEqual({});
      expect(errorsOf({ quantity: '19' })).toEqual({
        '0.quantity': '20 are sold or being paid for, so it cannot have fewer.',
      });
      expect(errorsOf({ quantity: '' })).toEqual({ '0.quantity': 'Type how many.' });
    });

    it('end after this moment, unless they end now or keep their end', () => {
      expect(errorsOf({ endsDate: '2027-01-03', endsTime: '11:00' })).toEqual({
        '0.endsTime': 'That time has passed. Choose a later one.',
      });
      expect(errorsOf({ endsDate: '2027-01-03', endsTime: '11:00', endsNow: true })).toEqual({});
      // The event has moved to an earlier day since, and nobody has asked for another end
      expect(
        batchErrors([onSale, last], {
          ...around,
          now,
          salesEnd: at('03', '20:00'),
          changes: ['quantity_and_end', 'all'],
          onSale: new Map([[0, { taken: 0, endsAt }]]),
        }),
      ).toEqual({});
    });

    it('are never wrong in what nobody can type', () => {
      expect(errorsOf({ name: '', price: '' })).toEqual({});
    });
  });

  it('have no end to fit before once online sales are over, because a later date may open them again', () => {
    expect(
      wrong({}, 0, {
        now: at('04', '10:00'),
        salesEnd: at('04', '09:00'),
        changes: ['nothing', 'all', 'all'],
      }),
    ).toEqual({});
  });

  it('belong to one ticket each', () => {
    expect(edited({ a: rows }, 'b', () => firstRows())).toEqual({ a: rows, b: firstRows() });
    expect(edited({ a: rows, b: rows }, 'b', () => null)).toEqual({ a: rows });
    expect(
      under({ 'batch:a:0.price': 'x', 'batch:b:0.price': 'y', date: 'z' }, 'batch:a:'),
    ).toEqual({ '0.price': 'x' });
  });
});
