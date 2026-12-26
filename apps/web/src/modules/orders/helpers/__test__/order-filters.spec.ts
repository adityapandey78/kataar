import { describe, expect, it } from 'vitest';
import {
  countNewOrders,
  NO_FILTERS,
  emptyListText,
  ordersPath,
  parseOrderFilters,
  toOrderQuery,
} from '@/modules/orders/helpers/order-filters';

const ZONE = 'Asia/Kolkata';
const read = (query: string) => parseOrderFilters(new URLSearchParams(query));

describe('order filters', () => {
  it('survive a trip through the address', () => {
    const filters = {
      eventId: 'e1',
      status: 'refused' as const,
      q: 'asha+1@x.test',
      days: { from: '2027-01-10', to: '2027-01-12' },
    };
    expect(read(ordersPath(filters).split('?')[1]!)).toEqual(filters);
    expect(ordersPath(NO_FILTERS)).toBe('/dashboard/orders');
  });

  it('leave out what the API would refuse', () => {
    expect(read('status=stolen&q=a&eventId=&from=2027-01-12&to=2027-01-10')).toEqual(NO_FILTERS);
  });

  it('ask for refused refunds in their own way', () => {
    expect(toOrderQuery(read('status=refused'), ZONE)).toMatchObject({
      status: null,
      refundRefused: 'true',
    });
    expect(toOrderQuery(read('status=sold'), ZONE)).toMatchObject({
      status: 'sold',
      refundRefused: null,
    });
  });

  it('ask for days as moments, and for none without them', () => {
    expect(toOrderQuery(read('from=2027-01-10&to=2027-01-10'), ZONE)).toMatchObject({
      from: '2027-01-09T18:30:00.000Z',
      to: '2027-01-10T18:30:00.000Z',
    });
    expect(toOrderQuery(NO_FILTERS, ZONE)).not.toHaveProperty('from');
  });

  it('count what is new', () => {
    expect(countNewOrders([{ id: '3' }, { id: '2' }], [{ id: '2' }, { id: '1' }])).toBe(1);
  });

  it.each([
    ['', 'No orders yet', false],
    ['q=asha', "Nothing for 'asha'", true],
    ['q=asha&status=refused', "Nothing for 'asha'", true],
    ['status=refused', 'No refused refunds', true],
    ['status=refunding', 'No refunds on their way', true],
    ['status=sold', 'No orders like that', true],
    ['eventId=e1', 'No orders like that', true],
    ['from=2027-01-10&to=2027-01-12', 'No orders like that', true],
  ])('with "%s" and no order it says "%s"', (query, title, isFiltered) => {
    expect(emptyListText(read(query))).toMatchObject({ title, isFiltered });
  });
});
