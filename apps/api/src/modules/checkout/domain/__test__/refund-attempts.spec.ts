import { describe, expect, it } from 'vitest';
import { REFUND_STATUSES } from '@kataar/shared';
import { readRefundRef, refundRef, settles } from '@/modules/checkout/domain/refund-attempts.js';

const id = '01890a5d-ac96-774b-bcce-b302099a8057';

describe('refund references', () => {
  it('names the first attempt by the refund alone, and later ones by their number', () => {
    expect(refundRef(id, 1)).toBe(id);
    expect(refundRef(id, 2)).toBe(`${id}:2`);
  });

  it.each([1, 2, 17])('reads attempt %i back', (attempt) => {
    expect(readRefundRef(refundRef(id, attempt))).toEqual({ refundId: id, attempt });
  });

  it.each([null, '', 'order_1', `${id}:`, `${id}:0`, `${id}:1x`, `${id}:2:3`])('does not take %s for one of ours', (ref) => {
    expect(readRefundRef(ref)).toBeNull();
  });
});

/** The statuses in which a refund on its second attempt believes this report. */
const settling = (outcome: 'succeeded' | 'failed', attempt: number) => REFUND_STATUSES.filter((status) => settles({ status, attempt: 2 }, { outcome, attempt }));

describe('settles', () => {
  it('takes a refusal only from the attempt that is under way', () => {
    expect(settling('failed', 2)).toEqual(['pending']);
    expect(settling('failed', 1)).toEqual([]);
  });

  it('believes money that arrived, whichever attempt sent it, once', () => {
    expect(settling('succeeded', 1)).toEqual(['pending', 'failed']);
    expect(settling('succeeded', 2)).toEqual(['pending', 'failed']);
  });
});
