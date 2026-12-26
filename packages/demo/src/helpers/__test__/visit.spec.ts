import { describe, expect, it } from 'vitest';
import type { DemoOrder } from '../../types/visit.ts';
import { newVisit, readVisit, writeVisit } from '../visit.ts';

const RECORDING = '2026-12-26T12:00:00.000Z';
const START = newVisit(RECORDING);
const order = (n: number): DemoOrder => ({
  n,
  event: 597,
  seats: [10_501, 10_502, 10_503, 10_504],
  standing: [[2, 6]],
  heldAt: 1_798_286_400,
  paidAt: 1_798_286_460,
  hasCheckout: true,
});

const withOrder = (change: Partial<DemoOrder>) =>
  writeVisit({ ...START, orders: [{ ...order(1), ...change }] });

describe('what a visitor did', () => {
  it('is read again as it was written', () => {
    const visit = { ...START, orders: [order(1)], waits: [7], refunded: [4] };
    const cookie = `other=1; ${writeVisit(visit).split(';')[0]}`;
    expect(readVisit(cookie, START)).toEqual(visit);
  });

  it.each([
    ['nothing', null],
    ['no JSON', 'kataar-demo=%%%'],
    ['another shape', `kataar-demo=${btoa('{"recording":"2026-12-26T12:00:00.000Z","orders":4}')}`],
    ['nothing in it', `kataar-demo=${btoa('null')}`],
    ['a hundred million tickets', withOrder({ standing: [[0, 100_000_000]] })],
    ['a moment that no date can hold', withOrder({ heldAt: 1e15 })],
    ['an order without a time', withOrder({ heldAt: undefined })],
    ['half a ticket', withOrder({ standing: [[0, 0.5]] })],
    ['seats that are words', withOrder({ seats: ['A1' as never] })],
    ['no order where one should be', writeVisit({ ...START, orders: [null as never] })],
    ['another recording', writeVisit({ ...START, recording: 'older', saved: [9] })],
  ])('begins anew with %s', (_, cookie) => {
    expect(readVisit(cookie, START)).toEqual(START);
  });

  it('fits into a cookie, by forgetting the oldest orders', () => {
    const orders = Array.from({ length: 200 }, (_, i) => order(i + 1));
    const cookie = writeVisit({ ...START, orders });
    expect(cookie.length).toBeLessThan(4_096);
    const kept = readVisit(cookie, START).orders;
    expect(kept.length).toBeGreaterThan(5);
    expect(kept.at(-1)?.n).toBe(200);
  });
});
