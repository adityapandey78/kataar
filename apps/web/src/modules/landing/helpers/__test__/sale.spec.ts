import { expect, it } from 'vitest';
import { HOLD_SECONDS } from '@/modules/landing/constants/example-house';
import { openSale, findSeats, updateSale } from '@/modules/landing/helpers/sale';
import type { ExampleSale, ExampleSaleAction } from '@/modules/landing/types/helpers';

const after = (sale: ExampleSale, ...actions: ExampleSaleAction[]) =>
  actions.reduce(updateSale, sale);
const free = findSeats(openSale(), 'free')[0]!;
const seconds = (count: number): ExampleSaleAction[] =>
  Array.from({ length: count }, () => ({ type: 'second' }));

it('keeps held seats from everyone else until the time runs out, then the next buyer gets them', () => {
  const held = after(openSale(), { type: 'toggle', seat: free }, { type: 'hold' });
  const crowded = after(
    held,
    ...Array.from({ length: 200 }, (): ExampleSaleAction => ({ type: 'rival', random: 0 })),
  );
  expect(findSeats(crowded, 'yours')).toEqual([free]);
  expect(findSeats(crowded, 'free')).toEqual([]);

  const lapsed = after(held, ...seconds(HOLD_SECONDS));
  expect(lapsed).toMatchObject({ stage: 'choosing', news: 'lapsed', returnedSeats: [free] });
  expect(updateSale(lapsed, { type: 'rival', random: 0.99 }).seats[free]).toBe('taken');
});

it('can lose a seat that was picked but not held', () => {
  const picked = updateSale(openSale(), { type: 'toggle', seat: free });
  expect(updateSale(picked, { type: 'rival', random: 0.999 })).toMatchObject({ news: 'beaten' });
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
  expect(findSeats(paid, 'yours')).toEqual([free]);
});
