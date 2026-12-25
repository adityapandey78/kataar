import { expect, it } from 'vitest';
import { HOLD_SECONDS } from '@/modules/landing/constants/example-house';
import { openSale, seatsThat, sell } from '@/modules/landing/helpers/sale';
import type { Sale, SaleAction } from '@/modules/landing/types/helpers';

const after = (sale: Sale, ...actions: SaleAction[]) => actions.reduce(sell, sale);
const free = seatsThat(openSale(), 'free')[0]!;
const seconds = (count: number): SaleAction[] =>
  Array.from({ length: count }, () => ({ type: 'second' }));

it('keeps held seats from everyone else until the time runs out, then the next buyer gets them', () => {
  const held = after(openSale(), { type: 'toggle', seat: free }, { type: 'hold' });
  const crowded = after(
    held,
    ...Array.from({ length: 200 }, (): SaleAction => ({ type: 'rival', random: 0 })),
  );
  expect(seatsThat(crowded, 'yours')).toEqual([free]);
  expect(seatsThat(crowded, 'free')).toEqual([]);

  const lapsed = after(held, ...seconds(HOLD_SECONDS));
  expect(lapsed).toMatchObject({ stage: 'choosing', news: 'lapsed', returned: [free] });
  expect(sell(lapsed, { type: 'rival', random: 0.99 }).seats[free]).toBe('taken');
});

it('can lose a seat that was picked but not held', () => {
  const picked = sell(openSale(), { type: 'toggle', seat: free });
  expect(sell(picked, { type: 'rival', random: 0.999 })).toMatchObject({ news: 'beaten' });
});

it('leaves paid seats alone when the clock ticks on', () => {
  const paid = after(
    openSale(),
    { type: 'toggle', seat: free },
    { type: 'hold' },
    { type: 'pay' },
    ...seconds(60),
  );
  expect(paid.stage).toBe('paid');
  expect(seatsThat(paid, 'yours')).toEqual([free]);
});
