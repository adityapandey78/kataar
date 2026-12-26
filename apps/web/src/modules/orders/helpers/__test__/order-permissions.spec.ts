import { describe, expect, it } from 'vitest';
import type { OrderDetails } from '@/common/types/services';
import { getOrderPermissions } from '@/modules/orders/helpers/order-permissions';

const order = (part: Partial<OrderDetails>) =>
  ({
    status: 'sold',
    checkoutId: 'c1',
    boxOffice: null,
    refundRefused: false,
    ...part,
  }) as OrderDetails;
const allowed = (part: Partial<OrderDetails>, ...permissions: string[]) =>
  Object.entries(getOrderPermissions(order(part), (asked) => permissions.includes(asked)))
    .filter(([, isAllowed]) => isAllowed)
    .map(([name]) => name);

const REFUND = 'order.refund';
const OPERATE = 'sale.operate';
const BOX_OFFICE = { paidBy: 'upi' } as OrderDetails['boxOffice'];

describe('what may be done with an order', () => {
  it.each([
    ['refunds what was paid through Kataar', {}, [REFUND], ['canRefund']],
    ['cancels what was paid elsewhere', { checkoutId: null }, [REFUND], ['canCancel']],
    [
      'leaves the box office to those who sell',
      { checkoutId: null, boxOffice: BOX_OFFICE },
      [OPERATE],
      ['canCancel'],
    ],
    ['but not to those who refund', { checkoutId: null, boxOffice: BOX_OFFICE }, [REFUND], []],
    [
      'tries a refused refund again',
      { status: 'refunding', refundRefused: true },
      [REFUND],
      ['canRetry'],
    ],
    ['does nothing twice', { status: 'refunded' }, [REFUND, OPERATE], []],
    ['needs the permission', { refundRefused: true }, [], []],
  ] as [string, Partial<OrderDetails>, string[], string[]][])(
    '%s',
    (_, part, permissions, expected) => {
      expect(allowed(part, ...permissions)).toEqual(expected);
    },
  );
});
