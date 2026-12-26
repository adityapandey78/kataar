import { describe, expect, it } from 'vitest';
import {
  parseRefundRef,
  decideRefundChange,
  toRefundRef,
} from '@/modules/checkout/domain/refund-attempts.js';

const id = '01890a5d-ac96-774b-bcce-b302099a8057';

describe('refund references', () => {
  it('names the first attempt by the refund alone, and later ones by their number', () => {
    expect(toRefundRef(id, 1)).toBe(id);
    expect(toRefundRef(id, 2)).toBe(`${id}:2`);
  });

  it.each([1, 2, 17])('reads attempt %i back', (attempt) => {
    expect(parseRefundRef(toRefundRef(id, attempt))).toEqual({ refundId: id, attempt });
  });

  it.each([null, '', 'order_1', `${id}:`, `${id}:0`, `${id}:1x`, `${id}:2:3`])(
    'does not take %s for one of ours',
    (ref) => {
      expect(parseRefundRef(ref)).toBeNull();
    },
  );
});

describe('refundChange', () => {
  const underWay = { status: 'pending', attempt: 2, paidAttempt: null } as const;
  const refused = { status: 'failed', attempt: 2, paidAttempt: null } as const;
  const paid = { status: 'succeeded', attempt: 2, paidAttempt: 2 } as const;
  const returned = { status: 'failed', attempt: 2, paidAttempt: 2 } as const;
  const sentAgain = { status: 'pending', attempt: 3, paidAttempt: 2 } as const;

  it.each([
    ['takes a refusal of the attempt under way', underWay, 'failed', 2, 'refused'],
    ['ignores a refusal of an earlier attempt', underWay, 'failed', 1, null],
    ['ignores a refusal it knows', refused, 'failed', 2, null],
    ['believes money that arrived', underWay, 'succeeded', 2, 'paid'],
    ['believes money an earlier attempt sent after all', underWay, 'succeeded', 1, 'paid'],
    ['believes money sent after a refusal', refused, 'succeeded', 2, 'paid'],
    ['counts money once', paid, 'succeeded', 2, null],
    ['notices money the bank sent back', paid, 'failed', 2, 'returned'],
    [
      'is not fooled by the refusal of an attempt that never paid',
      { ...paid, paidAttempt: 1 },
      'failed',
      2,
      null,
    ],
    ['does not take old news of a returned refund for new money', returned, 'succeeded', 2, null],
    ['nor once it is sent again', sentAgain, 'succeeded', 2, null],
    ['believes the money when it is sent again', sentAgain, 'succeeded', 3, 'paid'],
  ] as const)('%s', (_name, refund, outcome, attempt, change) => {
    expect(decideRefundChange(refund, { outcome, attempt })).toBe(change);
  });
});
