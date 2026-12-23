import { describe, expect, it } from 'vitest';
import { countNew, ordersPath, readFilters, toQuery } from '@/modules/orders/helpers/order-filters';

const read = (query: string) => readFilters(new URLSearchParams(query));

describe('order filters', () => {
  it('survive a trip through the address', () => {
    const filters = { eventId: 'e1', status: 'refused' as const, q: 'asha+1@x.test' };
    expect(read(ordersPath(filters).split('?')[1]!)).toEqual(filters);
    expect(ordersPath({ eventId: null, status: null, q: null })).toBe('/dashboard/orders');
  });

  it('leave out what the API would refuse', () => {
    expect(read('status=stolen&q=a&eventId=')).toEqual({ eventId: null, status: null, q: null });
  });

  it('ask for refused refunds in their own way', () => {
    expect(toQuery(read('status=refused'))).toMatchObject({ status: null, refundRefused: 'true' });
    expect(toQuery(read('status=sold'))).toMatchObject({ status: 'sold', refundRefused: null });
  });

  it('count what is new', () => {
    expect(countNew([{ id: '3' }, { id: '2' }], [{ id: '2' }, { id: '1' }])).toBe(1);
  });
});
